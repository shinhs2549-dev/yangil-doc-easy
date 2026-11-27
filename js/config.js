// ===== Firebase 설정 =====
// Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹)에서 복사해 붙여넣으세요.
// apiKey가 비어 있으면 '체험 모드'(이 기기 브라우저에만 저장)로 동작합니다.
export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

// ===== 학교 규정 =====
export const SCHOOL = {
  name: '양일고등학교',
  principalName: '류호천', // 시연용 예시 데이터에 쓰는 교장 이름
  annualLimit: 20,          // 연간 출석인정 일수
  applyDeadlineDays: 3,     // 신청서: 시작일 (3)일 이전까지
  reportDeadlineDays: 7,    // 보고서: 종료 후 (7)일 이내
  halfDayCount: 0.5,        // 반일(4시간 미만) 1회를 며칠로 셀지
  longTripDays: 5,          // 이 일수 이상이면 주 1회 통화 동의 필수
  emailDomain: 'yangil-trip.app', // 로그인용 내부 주소 (바꾸지 마세요)
  pwSuffix: '#yangil'       // Firebase 비밀번호 최소 6자 맞추기용 (바꾸지 마세요)
};

export const DEMO = !FIREBASE_CONFIG.apiKey;
