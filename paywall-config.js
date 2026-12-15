/**
 * 유료 구독(페이월) 설정 — 유료화할 때 고치는 파일은 이것 하나입니다.
 * 남은 순서는 PAYWALL_TODO.md 참고.
 *
 * PAYWALL_ENABLED 가 false 면 앱은 예전과 똑같이 동작합니다.
 *   (iOS 전 회차 무료 · 안드로이드/웹은 코드 입력)
 * true 로 바꾸면 iOS·안드로이드 "앱"에서만 구독 결제가 켜집니다.
 *   웹(GitHub Pages)은 true 여도 예전 방식 그대로입니다.
 */
window.PAYWALL_CONFIG = {
  /** 유료화 스위치 */
  PAYWALL_ENABLED: false,

  /** RevenueCat 공개 SDK 키 (대시보드 → Project settings → API keys) */
  REVENUECAT_API_KEY_IOS: "", // appl_ 로 시작
  REVENUECAT_API_KEY_ANDROID: "", // goog_ 로 시작

  /** RevenueCat 권한(Entitlement) 이름 */
  ENTITLEMENT_ID: "pro",

  /**
   * 스토어 상품 ID (App Store Connect / Play Console 에 만든 구독 상품 ID)
   * 안드로이드는 "구독ID" 또는 "구독ID:기본요금제ID" 둘 다 됩니다.
   * 비워 두면 RevenueCat Offering 의 패키지 종류(월간/연간)로 찾습니다.
   */
  PRODUCT_IDS: {
    monthly: "", // 월 구독
    annual: "", // 연간 구독
  },

  /**
   * 결제 화면에서 강조 표시를 붙일 상품.
   * 월간·연간 가격을 둘 다 받아오면 "58% 할인"처럼 계산한 할인율을, 못 받아오면 "BEST"를 붙입니다.
   */
  BEST_PLAN: "annual",

  /** 결제 화면을 열었을 때 처음 선택돼 있는 상품 */
  DEFAULT_PLAN: "annual",

  /** 구독 없이 풀 수 있는 회차 (유형별 회차 번호) */
  FREE_ROUNDS: {
    sangsi: [1],
    jeonggi: [1],
  },

  /** 랜덤 풀이(상시 전 회차에서 출제)를 구독 없이 허용할지 */
  FREE_RANDOM_MODE: false,

  /**
   * 기존 iOS 사용자 무료 유지 기준일 — 이 날짜(한국 시간 0시) "이전"에 처음 실행한 iOS 사용자는
   * 스위치를 켜도 구독 없이 전 회차를 계속 이용합니다. 유료화 버전 출시일을 넣으세요. 예: "2027-03-01"
   * (첫 실행 기록이 생기기 전부터 쓰던 iOS 사용자는 이 날짜와 상관없이 항상 유지됩니다)
   */
  IOS_FREE_IF_FIRST_RUN_BEFORE: "",

  /** 예전에 코드(JW1116)로 잠금 해제한 안드로이드 사용자는 구독 없이 계속 이용하게 할지 */
  KEEP_CODE_UNLOCK: true,

  /** 결제 화면 하단 링크 */
  TERMS_URL: "https://teacherjiu-coder.github.io/terms.html",
  PRIVACY_URL: "https://teacherjiu-coder.github.io/privacy.html",
};
