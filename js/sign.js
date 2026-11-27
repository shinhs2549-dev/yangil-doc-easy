// 손글씨 서명 패드
export class SignPad {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.empty = true;
    this.drawing = false;
    this.resize();
    const pos = e => { const r = this.c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointerdown', e => {
      e.preventDefault(); canvas.setPointerCapture(e.pointerId);
      this.drawing = true; this.last = pos(e);
      this.ctx.beginPath(); this.ctx.arc(...this.last, 1.1, 0, Math.PI * 2); this.ctx.fill();
      this.empty = false;
    });
    canvas.addEventListener('pointermove', e => {
      if (!this.drawing) return;
      const p = pos(e);
      this.ctx.beginPath(); this.ctx.moveTo(...this.last); this.ctx.lineTo(...p); this.ctx.stroke();
      this.last = p;
    });
    const end = () => { this.drawing = false; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.c.width = Math.max(1, r.width * dpr);
    this.c.height = Math.max(1, r.height * dpr);
    const x = this.ctx;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.lineWidth = 2.6; x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = '#111'; x.fillStyle = '#111';
    this.empty = true;
  }
  clear() { this.ctx.save(); this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.c.width, this.c.height); this.ctx.restore(); this.empty = true; }
  isEmpty() { return this.empty; }
  // 여백을 잘라낸 PNG (최대 폭 500px)
  toDataURL() {
    const { width: w, height: h } = this.c;
    const d = this.ctx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < x0) return '';
    const padPx = 8; x0 = Math.max(0, x0 - padPx); y0 = Math.max(0, y0 - padPx); x1 = Math.min(w, x1 + padPx); y1 = Math.min(h, y1 + padPx);
    const cw = x1 - x0, ch = y1 - y0, s = Math.min(1, 500 / cw);
    const out = document.createElement('canvas');
    out.width = Math.round(cw * s); out.height = Math.round(ch * s);
    out.getContext('2d').drawImage(this.c, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return out.toDataURL('image/png');
  }
}
