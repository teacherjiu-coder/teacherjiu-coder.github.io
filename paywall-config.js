/**
 * 유료 구독(페이월) 설정 — 유료화할 때 고치는 파일은 이것 하나입니다.
 * (RevenueCat 키만 예외: 저장소 밖의 paywall-keys.local.json)
 * 남은 순서는 PAYWALL_TODO.md 참고.
 *
 * PAYWALL_ENABLED 가 false 면 앱은 예전과 똑같이 동작합니다.
 *   (iOS 전 회차 무료 · 안드로이드/웹은 코드 입력)
 * true 로 바꾸면
 *   - iOS·안드로이드 앱: 무료 회차 밖은 구독 결제로만 열립니다.
 *   - 웹(GitHub Pages): 코드(JW1116)가 더 이상 통하지 않고 무료 회차만 풀 수 있습니다.
 *     (웹에는 결제가 없어, 잠긴 회차를 누르면 앱 설치 안내가 뜹니다)
 *   이 파일은 main 에 올라가는 순간 웹에 적용됩니다.
 */
window.PAYWALL_CONFIG = {
  /** 유료화 스위치 */
  PAYWALL_ENABLED: false,

  /*
   * RevenueCat 키는 이 파일에 적지 않습니다 (이 파일은 웹에 그대로 공개됩니다).
   * 빌드하는 컴퓨터의 paywall-keys.local.json 에 넣으면 앱 번들에만 들어갑니다.
   * 양식: paywall-keys.example.json
   */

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

  /*
   * 기존 사용자 예외는 없습니다. 스위치를 켜면 예전부터 쓰던 iOS 사용자도,
   * 코드(JW1116)로 잠금 해제한 안드로이드·웹 사용자도 무료 회차 밖을 풀 수 없습니다(앱에서 구독 필요).
   */

  /**
   * 유료 전환 예정일 — 날짜를 넣으면 그날(한국 시간 0시) 전까지 앱에서 안내 팝업을 띄웁니다.
   * 예: "2027-03-01". 비워 두면 안내를 띄우지 않습니다.
   * 스위치(PAYWALL_ENABLED)가 꺼진 iOS·안드로이드 앱에서만 뜨고, 웹에서는 뜨지 않습니다.
   * 안내 문구는 무료 범위를 "상시·정기 각 1회차"로 적어 두었습니다 — FREE_ROUNDS 를 바꾸면 paywall.js 의 문구도 고치세요.
   */
  PAID_NOTICE_DATE: "",

  /** 결제 화면 하단 링크 */
  TERMS_URL: "https://teacherjiu-coder.github.io/terms.html",
  PRIVACY_URL: "https://teacherjiu-coder.github.io/privacy.html",
};
