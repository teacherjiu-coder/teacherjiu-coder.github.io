/**
 * 유료 전환 미리보기 — 내 컴퓨터에서만 열리는 화면입니다.
 *
 *   npm run preview:paywall
 *
 * - 가짜 스토어를 씁니다. 실제 결제는 일어나지 않습니다.
 * - 유료 스위치(PAYWALL_ENABLED)는 건드리지 않습니다. 미리보기 화면 안에서만 유료 방식으로 동작합니다.
 * - 저장소 파일을 바꾸지 않고, 웹(GitHub Pages)이나 실제 앱에는 아무 영향이 없습니다.
 * - 끝낼 때는 터미널에서 Ctrl + C.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const noOpen = args.includes("--no-open");
const wantedPort = Number((args.find((a) => a.startsWith("--port=")) || "").split("=")[1]) || 8000;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
};

/** 휴대폰 크기 화면 + 보는 순서 안내 (저장소 파일이 아니라 이 스크립트가 직접 내려줍니다) */
const PREVIEW_PAGE = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>유료 전환 미리보기</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; background: #eef1f6; color: #1e293b; }
  .wrap { display: flex; gap: 32px; justify-content: center; align-items: flex-start; padding: 28px 24px; flex-wrap: wrap; }
  .phone { width: 400px; height: 820px; max-height: calc(100vh - 56px); border: 10px solid #1e293b; border-radius: 36px; overflow: hidden; background: #fff; box-shadow: 0 20px 60px rgba(15, 23, 42, 0.25); flex: none; }
  .phone iframe { width: 100%; height: 100%; border: 0; display: block; }
  .side { width: 360px; max-width: 100%; }
  h1 { font-size: 1.25rem; margin: 0 0 6px; }
  .note { margin: 0 0 18px; padding: 10px 12px; border-radius: 10px; background: #fef3c7; color: #92400e; font-size: 0.88rem; line-height: 1.5; }
  ol { margin: 0 0 18px; padding: 0; list-style: none; counter-reset: step; }
  ol li { counter-increment: step; position: relative; padding: 12px 12px 12px 48px; margin-bottom: 8px; border-radius: 12px; background: #fff; font-size: 0.92rem; line-height: 1.55; }
  ol li::before { content: counter(step); position: absolute; left: 12px; top: 12px; width: 26px; height: 26px; border-radius: 50%; background: #2563eb; color: #fff; font-weight: 700; display: grid; place-items: center; font-size: 0.85rem; }
  ol li b { display: block; margin-bottom: 2px; }
  .controls { display: grid; gap: 10px; padding: 14px; border-radius: 12px; background: #fff; font-size: 0.9rem; }
  .controls label { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .controls select, .controls input { font: inherit; padding: 6px 8px; border: 1px solid #cbd5e1; border-radius: 8px; }
  button { font: inherit; font-weight: 700; padding: 10px 12px; border: 0; border-radius: 10px; background: #2563eb; color: #fff; cursor: pointer; }
  .foot { margin-top: 14px; font-size: 0.82rem; color: #64748b; line-height: 1.5; }
</style>
</head>
<body>
<div class="wrap">
  <div class="phone"><iframe id="app" title="앱 미리보기"></iframe></div>
  <div class="side">
    <h1>유료 전환 미리보기</h1>
    <p class="note">가짜 스토어입니다. 실제 결제는 일어나지 않고, 유료 방식은 이 화면 안에서만 켜져 있습니다. 가격은 화면 확인용 예시 값입니다.</p>
    <ol>
      <li><b>전환 안내 팝업</b>앱을 처음 열면 뜹니다. [무료 회차 먼저 풀기]를 누르세요.</li>
      <li><b>무료 회차</b>컴활 2급 → 상시 1회 → [일반 풀이]. 구독 없이 풀립니다.</li>
      <li><b>잠긴 회차</b>뒤로 가서 자물쇠가 붙은 회차(예: 상시 2회)를 누르세요.</li>
      <li><b>결제 화면</b>1개월·3개월 상품이 보입니다. [3개월 구독 시작하기]를 누르면 가짜 결제가 되고 전 회차가 열립니다.</li>
    </ol>
    <div class="controls">
      <label>기기 <select id="platform"><option value="ios">아이폰</option><option value="android">안드로이드</option></select></label>
      <label>안내 팝업 날짜 <input id="date" type="date" /></label>
      <button type="button" id="restart">처음부터 다시 보기</button>
    </div>
    <p class="foot">날짜를 비우면 "이제 전 회차 문제풀이는…"으로 나옵니다.<br />끝낼 때는 터미널에서 Ctrl + C를 누르세요.</p>
  </div>
</div>
<script>
  const frame = document.getElementById("app");
  const platform = document.getElementById("platform");
  const date = document.getElementById("date");
  function load() {
    const q = new URLSearchParams({ paywall: "preview", intro: "1" });
    if (platform.value === "android") q.set("platform", "android");
    if (date.value) q.set("date", date.value);
    q.set("t", String(Date.now()));
    frame.src = "/index.html?" + q.toString();
  }
  document.getElementById("restart").addEventListener("click", load);
  platform.addEventListener("change", load);
  date.addEventListener("change", load);
  load();
</script>
</body>
</html>`;

function send(res, status, type, body) {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch {
    send(res, 400, "text/plain; charset=utf-8", "bad request");
    return;
  }
  if (pathname === "/__preview") {
    send(res, 200, MIME[".html"], PREVIEW_PAGE);
    return;
  }
  if (pathname === "/") pathname = "/index.html";

  const file = path.join(root, pathname);
  // 저장소 폴더 밖이나 숨김 파일·node_modules·키 파일은 내려주지 않음
  const relative = path.relative(root, file);
  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative) ||
    relative.split(path.sep).some((part) => part.startsWith(".") || part === "node_modules") ||
    path.basename(file) === "paywall-keys.local.json"
  ) {
    send(res, 404, "text/plain; charset=utf-8", "not found");
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      send(res, 404, "text/plain; charset=utf-8", "not found");
      return;
    }
    send(res, 200, MIME[path.extname(file).toLowerCase()] || "application/octet-stream", data);
  });
});

function listen(port, triesLeft) {
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && triesLeft > 0) {
      listen(port + 1, triesLeft - 1);
      return;
    }
    console.error(`[preview] 서버를 시작하지 못했습니다: ${err.message}`);
    process.exit(1);
  });
  server.listen(port, "127.0.0.1", () => {
    const url = `http://localhost:${port}/__preview`;
    console.log("");
    console.log("  유료 전환 미리보기 (가짜 스토어 · 실제 결제 없음 · 이 컴퓨터에서만)");
    console.log(`  ${url}`);
    console.log("");
    console.log("  끝낼 때는 Ctrl + C");
    console.log("");
    if (noOpen) return;
    // 맥에서는 크롬으로, 크롬이 없으면 기본 브라우저로
    if (process.platform === "darwin") {
      const chrome = spawn("open", ["-a", "Google Chrome", url], { stdio: "ignore" });
      chrome.on("exit", (code) => {
        if (code !== 0) spawn("open", [url], { stdio: "ignore" });
      });
      chrome.on("error", () => {});
    }
  });
}

listen(wantedPort, 10);
