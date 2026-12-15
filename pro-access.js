/** Pro 잠금 해제 (v1: 코드 입력 · v2: 스토어 구독 — paywall-config.js 의 PAYWALL_ENABLED 로 전환) */
const ACCESS_CODE = "JW1116";

const PRO_LS = {
  pro: "isPro",
  legacyUnlocked: "comhwal_pro_unlocked",
  legacyCoupon: "comhwal_coupon_ok",
};

/**
 * 구독 결제 방식이 켜져 있는지.
 * - 스위치(PAYWALL_ENABLED)가 켜져 있고 iOS·안드로이드 앱일 때만 true
 * - 웹은 스위치가 켜져 있어도 false (예전 코드 방식 유지)
 * - 로컬 미리보기(?paywall=preview)는 paywall.js 가 켭니다
 */
function isPaywallActive() {
  if (window.ComhwalPaywall?.isPreview?.() === true) return true;
  if (window.PAYWALL_CONFIG?.PAYWALL_ENABLED !== true) return false;
  const platform = window.Capacitor?.getPlatform?.();
  return platform === "ios" || platform === "android";
}

/** 구독 중인지 — paywall.js 가 앱 시작·복귀 때 확인해 저장해 둔 값을 읽습니다 (동기) */
function hasActiveSubscription() {
  return window.ComhwalPaywall?.isSubscribed?.() === true;
}

/** 코드 입력으로 잠금 해제된 상태인지 (예전 방식) */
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

/** 유료화 전부터 쓰던 iOS 사용자인지 — 구독 없이 전 회차 유지 (판단은 paywall.js) */
function isLegacyFreeUser() {
  return window.ComhwalPaywall?.isLegacyFreeUser?.() === true;
}

function isPro() {
  if (isPaywallActive()) {
    if (hasActiveSubscription()) return true;
    if (isLegacyFreeUser()) return true;
    return window.PAYWALL_CONFIG?.KEEP_CODE_UNLOCK === true && isCodeUnlocked();
  }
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

  // 구독 결제 방식: 무료 회차만 열고 나머지는 구독(isPro) 필요 — iOS 전체 개방 없음
  if (isPaywallActive()) {
    if (isFreeRound(type, num)) return true;
    return isPro();
  }

  if (num === 1) return true;
  // iOS 출시용: App Store 3.1.1 정책상 코드 잠금 불가 → iOS만 전체 개방
  if (window.Capacitor?.getPlatform?.() === "ios") return true;
  return isPro();
}

function validateAccessCode(value) {
  return value === ACCESS_CODE.toUpperCase();
}
