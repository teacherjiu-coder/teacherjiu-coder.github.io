import * as esbuild from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outfile = path.join(root, "native.bundle.js");

/**
 * RevenueCat 공개 SDK 키 — 저장소에 올리지 않고 빌드할 때만 앱 번들에 넣습니다.
 * 내 컴퓨터의 paywall-keys.local.json (gitignore 됨) 또는 환경 변수에서 읽습니다.
 *   { "ios": "appl_...", "android": "goog_..." }
 * 값은 화면에 출력하지 않습니다.
 */
function readRevenueCatKeys() {
  const file = path.join(root, "paywall-keys.local.json");
  let fromFile = {};
  if (fs.existsSync(file)) {
    try {
      fromFile = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      // 원래 오류 문구에는 파일 내용(키 일부)이 섞일 수 있어 그대로 보여 주지 않습니다
      throw new Error(
        "paywall-keys.local.json 의 형식이 잘못됐습니다. paywall-keys.example.json 과 같은 모양인지, " +
          '따옴표가 곧은 따옴표(")인지 확인하세요.'
      );
    }
  }
  const keys = {
    ios: String(process.env.REVENUECAT_API_KEY_IOS || fromFile.ios || "").trim(),
    android: String(process.env.REVENUECAT_API_KEY_ANDROID || fromFile.android || "").trim(),
  };

  // 앱에 넣어도 되는 건 공개 SDK 키뿐 — 비밀 키(sk_)가 들어가면 빌드를 멈춥니다
  const prefixes = { ios: "appl_", android: "goog_" };
  for (const [name, prefix] of Object.entries(prefixes)) {
    if (keys[name] && !keys[name].startsWith(prefix)) {
      throw new Error(
        `${name} 키는 "${prefix}"로 시작하는 RevenueCat 공개 SDK 키여야 합니다. ` +
          "비밀 키(sk_)나 다른 플랫폼 키는 앱에 넣으면 안 됩니다."
      );
    }
  }
  return keys;
}

function isPaywallEnabled() {
  const config = fs.readFileSync(path.join(root, "paywall-config.js"), "utf8");
  return /PAYWALL_ENABLED\s*:\s*true/.test(config);
}

const keys = readRevenueCatKeys();
const describe = (value) => (value ? "있음" : "없음");
console.log(`[build-native] RevenueCat 키 — iOS: ${describe(keys.ios)} · 안드로이드: ${describe(keys.android)}`);

if (isPaywallEnabled() && (!keys.ios || !keys.android)) {
  // 스위치가 켜졌는데 키가 없으면 잠긴 회차를 결제로 열 수 없는 앱이 만들어집니다
  throw new Error(
    "유료 스위치(PAYWALL_ENABLED)가 켜져 있는데 RevenueCat 키가 없습니다. " +
      "paywall-keys.local.json 에 ios·android 키를 넣은 뒤 다시 빌드하세요 (paywall-keys.example.json 참고)."
  );
}

await esbuild.build({
  entryPoints: [path.join(root, "native", "main.js")],
  bundle: true,
  format: "iife",
  platform: "browser",
  outfile,
  target: ["es2020"],
  logLevel: "info",
  define: {
    __RC_KEY_IOS__: JSON.stringify(keys.ios),
    __RC_KEY_ANDROID__: JSON.stringify(keys.android),
  },
});

console.log(`[build-native] → ${outfile}`);
