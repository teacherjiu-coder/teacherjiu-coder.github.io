/** Pro 잠금 해제 (v1: 코드 입력 · v2: 스토어 구독 — paywall-config.js 의 PAYWALL_ENABLED 로 전환) */
const ACCESS_CODE = "JW1116";

const PRO_LS = {
  pro: "isPro",
  legacyUnlocked: "comhwal_pro_unlocked",
  legacyCoupon: "comhwal_coupon_ok",
};

/**
 * 유료 방식인지 — 스위치(PAYWALL_ENABLED)가 켜지면 앱·웹 모두 true.
 * 유료 방식에서는 코드(JW1116)가 어디서도 통하지 않고, 무료 회차 밖은 구독이 있어야 열립니다.
 * (로컬 미리보기 ?paywall=preview 는 paywall.js 가 켭니다)
 */
function isPaidMode() {
  if (window.ComhwalPaywall?.isPreview?.() === true) return true;
  return window.PAYWALL_CONFIG?.PAYWALL_ENABLED === true;
}

/**
 * 앱 안에서 결제할 수 있는지 — 유료 방식이면서 iOS·안드로이드 앱일 때만 true.
 * 웹은 결제 수단이 없어 false (잠긴 회차를 누르면 앱 안내가 뜹니다).
 */
function isPaywallActive() {
  if (window.ComhwalPaywall?.isPreview?.() === true) return true;
  if (window.PAYWALL_CONFIG?.PAYWALL_ENABLED !== true) return false;
  const platform = window.Capacitor?.getPlatform?.();
  return platform === "ios" || platform === "android";
}

/** 구독 중인지 — paywall.js 가 앱 시작·복귀 때 확인해 저장해 둔 값을 읽습니다 (동기). 웹에서는 항상 false */
function hasActiveSubscription() {
  return isPaywallActive() && window.ComhwalPaywall?.isSubscribed?.() === true;
}

/** 코드 입력으로 잠금 해제된 상태인지 (예전 방식 — 유료 방식에서는 앱·웹 모두 쓰이지 않음) */
function isCodeUnlocked() {
  if (localStorage.getItem(PRO_LS.pro) === "true") return true;

  if (localStorage.getItem(PRO_LS.legacyUnlocked) === "1") {
    unlockPro();
    localStorage.removeItem(PRO_LS.legacyUnlocked);
    return true;
  }
  if (localStorage.getItem(PRO_LS.legacyCoupon) === "1") {
    unlockPro();
    localStorage.removeItem(PRO_LS.legacyCoupon);
    return true;
  }

  return false;
}

function isPro() {
  // 유료 방식에서는 구독만 인정 — 기존 사용자·코드 해제 사용자 예외 없음 (웹 포함)
  if (isPaidMode()) return hasActiveSubscription();
  return isCodeUnlocked();
}

function unlockPro() {
  localStorage.setItem(PRO_LS.pro, "true");
  if (typeof mirrorStorageKey === "function") {
    mirrorStorageKey(PRO_LS.pro, "true");
  }
}

function isFreeRound(type, num) {
  const list = window.PAYWALL_CONFIG?.FREE_ROUNDS?.[type];
  return Array.isArray(list) ? list.includes(num) : num === 1;
}

function isRoundUnlocked(type, num) {
  if (type !== "sangsi" && type !== "jeonggi") return false;

  // 유료 방식: 무료 회차만 열고 나머지는 구독(isPro) 필요 — iOS 전체 개방 없음, 웹 코드 없음
  if (isPaidMode()) {
    if (isFreeRound(type, num)) return true;
    return isPro();
  }

  if (num === 1) return true;
  // iOS 출시용: App Store 3.1.1 정책상 코드 잠금 불가 → iOS만 전체 개방
  if (window.Capacitor?.getPlatform?.() === "ios") return true;
  return isPro();
}

function validateAccessCode(value) {
  if (isPaidMode()) return false; // 유료 방식에서는 코드를 받지 않음
  return value === ACCESS_CODE.toUpperCase();
}
