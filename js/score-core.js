// 성적 확인용 PDF 처리
// - readPdf  : 쪽마다 학생 찾기 (NEIS 일람표 '반/번호' 행 · 학번 5자리 · N학년 N반 N번 · 명단 이름)
// - splitPages: 학생별 1쪽짜리 PDF로 나누기
// - stampMerge: 서명을 찍어 한 파일로 합치기
// - renderPage: 학생 화면에 1쪽 그리기
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';

function loadScript(src) {
  return new Promise((res, rej) => {
    if ([...document.scripts].some(s => s.src === src)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res;
    s.onerror = () => rej(new Error('PDF 도구를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.'));
    document.head.appendChild(s);
  });
}
export async function pdfjs() {
  await loadScript(PDFJS);
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  return window.pdfjsLib;
}
export async function pdflib() { await loadScript(PDFLIB); return window.PDFLib; }

export const toB64 = bytes => { let s = ''; const b = new Uint8Array(bytes); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const fromB64 = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

const ROW_RE = /^(\d{1,2})\s*\/\s*(\d{1,2})$/;
const NUM_RE = /^-?[\d,]+(\.\d+)?$/;
const toNum = s => parseFloat(String(s).replace(/,/g, ''));
const pad2 = n => String(n).padStart(2, '0');

/**
 * roster: { [sid]: { name, grade, cls, num } } — 이름으로 찾을 때 씀
 * gradeHint: 선택한 학년 (PDF에 학년이 없을 때)
 */
export async function readPdf(bytes, { roster = {}, gradeHint } = {}) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: bytes.slice(0) }).promise;
  const out = { numPages: doc.numPages, grade: gradeHint || null, subjects: null, meta: {}, pages: [] };
  const byName = {};
  for (const [sid, r] of Object.entries(roster)) (byName[r.name] ||= []).push(sid);

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = mergeWords(tc.items);
    const text = items.map(it => it.s).join(' ');
    const g = items.find(it => /^(\d)학년$/.test(it.s)) || (text.match(/([1-3])\s*학년/) && { s: text.match(/([1-3])\s*학년/)[1] + '학년' });
    if (g) out.grade = +g.s[0];
    if (i === 1) {
      const yr = text.match(/(\d{4})\s*학년도/), sem = text.match(/([12])\s*학기/), course = text.match(/교과목\s*:\s*([^\s(]+)/);
      out.meta = { year: yr ? yr[1] : '', sem: sem ? sem[1] : '', course: course ? course[1] : '' };
    }
    const p = { pageIndex: i - 1, w: vp.width, h: vp.height, sid: null, name: '', ban: null, num: null, scores: null, total: null, sig: null, how: '' };

    // ① NEIS 수행평가 일람표: '반/번호' 행
    const rowKey = items.find(it => it.fs >= 6 && ROW_RE.test(it.s));
    if (rowKey) {
      const row = items.filter(it => it.fs >= 6 && Math.abs(it.y - rowKey.y) < 1.5).sort((a, b) => a.x - b.x);
      const after = row.slice(row.indexOf(rowKey) + 1);
      const nameItem = after.find(it => !NUM_RE.test(it.s));
      const nums = after.filter(it => NUM_RE.test(it.s) && it.x > (nameItem ? nameItem.x : 0));
      const [, ban, num] = rowKey.s.match(ROW_RE);
      Object.assign(p, { ban: +ban, num: +num, name: nameItem ? nameItem.s : '', how: 'neis' });
      if (nums.length >= 2) { p.scores = nums.slice(0, -1).map(it => toNum(it.s)); p.total = toNum(nums.at(-1).s); }
      else if (nums.length === 1) { p.scores = [toNum(nums[0].s)]; p.total = toNum(nums[0].s); }
      const bigo = findBigo(items);
      if (bigo) p.sig = { cx: +(bigo.x + bigo.w / 2).toFixed(2), cy: +(rowKey.y + rowKey.fs * 0.36).toFixed(2) };
      if (!out.subjects && bigo && nameItem && p.scores) out.subjects = readSubjects(items, rowKey.y, bigo, nameItem, nums.slice(0, -1));
    }
    // ② 학번 5자리
    if (!p.ban) {
      const all = [...text.matchAll(/(?<!\d)([1-3])(0[1-9]|1[0-2])(\d{2})(?!\d)/g)].filter(m => m[3] !== '00');
      const m = all.find(m => roster[m[0]]) || all.find(m => !gradeHint || +m[1] === +gradeHint) || all[0];
      if (m) Object.assign(p, { ban: +m[2], num: +m[3], how: 'sid', grade: +m[1] });
    }
    // ③ N반 N번
    if (!p.ban) {
      const m = text.match(/(\d{1,2})\s*반\s*(\d{1,2})\s*번/);
      if (m) Object.assign(p, { ban: +m[1], num: +m[2], how: 'class' });
    }
    // ④ 명단 이름
    if (!p.ban) {
      const hit = Object.keys(byName).filter(n => n.length >= 2 && text.includes(n));
      if (hit.length === 1 && byName[hit[0]].length === 1) {
        const sid = byName[hit[0]][0];
        Object.assign(p, { ban: +sid.slice(1, 3), num: +sid.slice(3), how: 'name', grade: +sid[0] });
      }
    }
    out.pages.push(p);
  }
  // 학번으로 찾은 쪽이 많으면 그 학년을 문서 학년으로
  const gs = out.pages.filter(p => p.grade).map(p => p.grade);
  if (gs.length) out.grade = gs.sort((a, b) => gs.filter(x => x === b).length - gs.filter(x => x === a).length)[0];
  // 학번·이름 채우기
  for (const p of out.pages) {
    if (p.ban) {
      const gr = p.grade || out.grade || gradeHint;
      if (gr) p.sid = `${gr}${pad2(p.ban)}${pad2(p.num)}`;
    }
    if (p.sid && !p.name && roster[p.sid]) p.name = roster[p.sid].name;
  }
  return out;
}

// '비고' 칸 머리글 (한 덩어리 또는 '비' '고'로 나뉜 경우)
function findBigo(items) {
  const one = items.find(it => it.s.replace(/\s/g, '') === '비고');
  if (one) return one;
  const bi = items.find(b => b.s === '비' && items.some(g => g.s === '고' && Math.abs(g.y - b.y) < 1 && g.x > b.x && g.x - b.x < b.fs * 3));
  if (!bi) return null;
  const go = items.find(g => g.s === '고' && Math.abs(g.y - bi.y) < 1 && g.x > bi.x && g.x - bi.x < bi.fs * 3);
  return { s: '비고', x: bi.x, y: bi.y, w: go.x + go.w - bi.x, fs: bi.fs };
}

// 한 글자씩 나뉜 글자를 단어로 합침 (공백·줄바꿈·큰 간격에서 끊음)
function mergeWords(raw) {
  const out = [];
  let cur = null;
  for (const it of raw) {
    const fs = Math.hypot(it.transform[0], it.transform[1]), x = it.transform[4], y = it.transform[5];
    if (!it.str || !it.str.trim() || /\s$/.test(it.str) && it.str.trim() !== it.str) {
      if (it.str && it.str.trim()) { // 끝에 공백이 붙은 글자
        if (cur && Math.abs(cur.y - y) < fs * 0.5 && x - (cur.x + cur.w) < fs * 0.6) { cur.s += it.str.trim(); cur.w = x + it.width - cur.x; }
        else out.push({ s: it.str.trim(), x, y, w: it.width, fs });
      }
      cur = null; continue;
    }
    if (cur && Math.abs(cur.y - y) < fs * 0.5 && x - (cur.x + cur.w) < fs * 0.6 && x >= cur.x) {
      cur.s += it.str.trim(); cur.w = x + it.width - cur.x;
    } else {
      cur = { s: it.str.trim(), x, y, w: it.width, fs };
      out.push(cur);
    }
  }
  return out;
}

function readSubjects(items, rowY, bigo, nameItem, scoreItems) {
  // 점수 칸 위쪽 머리글을 가장 가까운 점수 칸에 붙임
  const centers = scoreItems.map(sc => sc.x + sc.w / 2);
  const left = nameItem.x + nameItem.w, top = bigo.y + 25;
  const cols = centers.map(() => []);
  items.filter(it => it.y > rowY + 4 && it.y < top)
    .forEach(it => {
      const c = it.x + it.w / 2;
      if (c <= left || c >= bigo.x) return;
      let k = 0; centers.forEach((x, i) => { if (Math.abs(x - c) < Math.abs(centers[k] - c)) k = i; });
      cols[k].push(it);
    });
  return cols.map(hs => {
    const t = hs.sort((a, b) => b.y - a.y || a.x - b.x).map(h => h.s).join(' ').replace(/\s+/g, ' ');
    const m = t.match(/만점\s*([\d.]+)/);
    return { name: t.split('(')[0].trim() || '평가', max: m ? +m[1] : null };
  });
}

// 쪽마다 1쪽짜리 PDF(base64)로
export async function splitPages(bytes, indices) {
  const PDFLib = await pdflib();
  const src = await PDFLib.PDFDocument.load(bytes);
  const out = {};
  for (const i of indices) {
    const d = await PDFLib.PDFDocument.create();
    const [pg] = await d.copyPages(src, [i]);
    d.addPage(pg);
    out[i] = toB64(await d.save());
  }
  return out;
}

/**
 * items: [{ b64, sig, signature, date }] 순서대로 한 파일로 합치고 서명 찍기
 * sig(비고 칸)가 있으면 그 자리에, 없으면 오른쪽 아래에 '확인' 칸을 그려 찍음
 */
export async function stampMerge(items) {
  const PDFLib = await pdflib();
  const out = await PDFLib.PDFDocument.create();
  const font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
  for (const it of items) {
    const src = await PDFLib.PDFDocument.load(fromB64(it.b64));
    const [pg] = await out.copyPages(src, [0]);
    out.addPage(pg);
    if (!it.signature) continue;
    const img = await out.embedPng(it.signature);
    const { width: W } = pg.getSize();
    if (it.sig) {
      const k = Math.min(44 / img.width, 12.4 / img.height);
      const w = img.width * k, h = img.height * k;
      pg.drawImage(img, { x: it.sig.cx - w / 2, y: it.sig.cy - h / 2, width: w, height: h });
    } else {
      const bw = 120, bh = 42, x = W - bw - 24, y = 18;
      pg.drawRectangle({ x, y, width: bw, height: bh, borderColor: PDFLib.rgb(0, 0, 0), borderWidth: 0.8, color: PDFLib.rgb(1, 1, 1) });
      const k = Math.min((bw - 10) / img.width, (bh - 14) / img.height);
      pg.drawImage(img, { x: x + (bw - img.width * k) / 2, y: y + 11, width: img.width * k, height: img.height * k });
      if (it.date) pg.drawText(it.date, { x: x + 4, y: y + 3, size: 7, font, color: PDFLib.rgb(0.25, 0.25, 0.25) });
    }
  }
  return out.save();
}

// 1쪽 PDF를 canvas에 그리기 (폭에 맞춤)
export async function renderPage(b64, canvas, maxWidth) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: fromB64(b64) }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(maxWidth / base.width, 2.2);
  const vp = page.getViewport({ scale: scale * dpr });
  canvas.width = vp.width; canvas.height = vp.height;
  canvas.style.width = (vp.width / dpr) + 'px'; canvas.style.height = (vp.height / dpr) + 'px';
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
}

export function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

// 평가 이름
export const EXAM_TERMS = [['1-1', '1학기 1차 지필평가'], ['1-2', '1학기 2차 지필평가'], ['2-1', '2학기 1차 지필평가'], ['2-2', '2학기 2차 지필평가']];
export const assessLabel = a => a.kind === 'exam'
  ? (EXAM_TERMS.find(t => t[0] === a.term) || [, '지필평가'])[1]
  : `${a.semester}학기 수행평가${a.title ? ' · ' + a.title : ''}`;
export const assessTitle = a => `${a.subject} ${assessLabel(a)}`;
