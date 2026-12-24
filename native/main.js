import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Preferences } from "@capacitor/preferences";
import { LocalNotifications } from "@capacitor/local-notifications";
import { StatusBar, Style } from "@capacitor/status-bar";
import { SplashScreen } from "@capacitor/splash-screen";
import { Purchases } from "@revenuecat/purchases-capacitor";

const NOTIF = {
  dailyId: 1001,
  wrongId: 1002,
  dailyEnabled: "comhwal_notif_daily_enabled",
  wrongEnabled: "comhwal_notif_wrong_enabled",
  dailyHour: "comhwal_notif_daily_hour",
  dailyMinute: "comhwal_notif_daily_minute",
  wrongHour: "comhwal_notif_wrong_hour",
  wrongMinute: "comhwal_notif_wrong_minute",
  permissionAsked: "comhwal_notif_permission_asked",
};

const readyPromise = (async () => {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await StatusBar.setStyle({ style: Style.Light });
    if (Capacitor.getPlatform() === "android") {
      await StatusBar.setBackgroundColor({ color: "#f4f6f9" });
    }
  } catch (_) {
    /* optional */
  }

  try {
    await SplashScreen.hide();
  } catch (_) {
    /* optional */
  }

  await hydratePreferences();
  registerBackButton();
  await maybeRequestNotificationPermission();
})();

async function hydratePreferences() {
  const { keys } = await Preferences.keys();
  for (const key of keys) {
    if (!shouldMirrorKey(key)) continue;
    const { value } = await Preferences.get({ key });
    if (value != null && localStorage.getItem(key) == null) {
      localStorage.setItem(key, value);
    }
  }
}

function shouldMirrorKey(key) {
  if (key === "isPro") return true;
  return key.startsWith("comhwal_");
}

async function mirrorKey(key, value) {
  if (!shouldMirrorKey(key)) return;
  await Preferences.set({ key, value: String(value) });
}

async function removeKey(key) {
  if (!shouldMirrorKey(key)) return;
  await Preferences.remove({ key });
}

async function openExternal(url) {
  if (!url) return;
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}

function registerBackButton() {
  App.addListener("backButton", () => {
    const handled = typeof window.handleAppBackButton === "function" && window.handleAppBackButton();
    if (!handled) {
      App.minimizeApp();
    }
  });
}

async function maybeRequestNotificationPermission() {
  if (localStorage.getItem(NOTIF.permissionAsked) === "1") return;
  localStorage.setItem(NOTIF.permissionAsked, "1");
  mirrorKey(NOTIF.permissionAsked, "1");
  try {
    await LocalNotifications.requestPermissions();
  } catch (_) {
    /* user denied */
  }
}

function readNotifTime(hourKey, minuteKey, defaultHour) {
  const hour = Number(localStorage.getItem(hourKey));
  const minute = Number(localStorage.getItem(minuteKey));
  return {
    hour: Number.isFinite(hour) ? hour : defaultHour,
    minute: Number.isFinite(minute) ? minute : 0,
  };
}

async function applyNotificationSchedule() {
  if (!Capacitor.isNativePlatform()) return;

  await LocalNotifications.cancel({ notifications: [{ id: NOTIF.dailyId }, { id: NOTIF.wrongId }] });

  const dailyOn = localStorage.getItem(NOTIF.dailyEnabled) === "1";
  const wrongOn = localStorage.getItem(NOTIF.wrongEnabled) === "1";

  if (!dailyOn && !wrongOn) return;

  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted") return;

  const pending = [];

  if (dailyOn) {
    const { hour, minute } = readNotifTime(NOTIF.dailyHour, NOTIF.dailyMinute, 19);
    pending.push({
      id: NOTIF.dailyId,
      title: "지우쌤 컴활 필기",
      body: "오늘도 기출 한 세트 풀어볼까요? 매일 학습 리마인더",
      schedule: { on: { hour, minute }, repeats: true, every: "day" },
      sound: "default",
      smallIcon: "ic_stat_icon_config_sample",
      iconColor: "#2563eb",
    });
  }

  if (wrongOn) {
    const { hour, minute } = readNotifTime(NOTIF.wrongHour, NOTIF.wrongMinute, 20);
    pending.push({
      id: NOTIF.wrongId,
      title: "지우쌤 컴활 필기",
      body: "오답노트에 쌓인 문제, 복습할 시간이에요",
      schedule: { on: { hour, minute }, repeats: true, every: "day" },
      sound: "default",
      smallIcon: "ic_stat_icon_config_sample",
      iconColor: "#7c3aed",
    });
  }

  if (pending.length > 0) {
    await LocalNotifications.schedule({ notifications: pending });
  }
}

/**
 * 스토어 구독(RevenueCat) — 얇은 연결만 담당.
 * 언제 부르고 무엇을 보여줄지는 루트의 paywall.js 가 결정합니다.
 * (PAYWALL_ENABLED 가 false 면 paywall.js 가 아무것도 부르지 않습니다)
 */
const purchases = {
  configure: async (apiKey) => {
    await Purchases.configure({ apiKey });
  },
  getCustomerInfo: async () => (await Purchases.getCustomerInfo()).customerInfo,
  getOfferings: () => Purchases.getOfferings(),
  getProducts: async (productIdentifiers) =>
    (await Purchases.getProducts({ productIdentifiers })).products,
  purchasePackage: async (aPackage) => (await Purchases.purchasePackage({ aPackage })).customerInfo,
  purchaseStoreProduct: async (product) =>
    (await Purchases.purchaseStoreProduct({ product })).customerInfo,
  restore: async () => (await Purchases.restorePurchases()).customerInfo,
  onCustomerInfoUpdate: (callback) => Purchases.addCustomerInfoUpdateListener(callback),
};

/**
 * RevenueCat 공개 SDK 키 — 빌드할 때 scripts/build-native.mjs 가 넣어 줍니다.
 * (paywall-keys.local.json 또는 환경 변수. 저장소에는 올리지 않습니다)
 */
/* global __RC_KEY_IOS__, __RC_KEY_ANDROID__ */
const revenueCatKeys = { ios: __RC_KEY_IOS__, android: __RC_KEY_ANDROID__ };

/** 앱이 다시 앞으로 올 때마다 callback 실행 */
function onResume(callback) {
  App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) callback();
  });
}

window.ComhwalNative = {
  ready: () => readyPromise,
  isNative: () => Capacitor.isNativePlatform(),
  platform: () => Capacitor.getPlatform(),
  purchases,
  revenueCatKey: () => revenueCatKeys[Capacitor.getPlatform()] || "",
  onResume,
  openExternal,
  mirrorKey,
  removeKey,
  applyNotificationSchedule,
  requestNotificationPermission: async () => {
    const result = await LocalNotifications.requestPermissions();
    return result.display === "granted";
  },
  NOTIF_KEYS: NOTIF,
};
