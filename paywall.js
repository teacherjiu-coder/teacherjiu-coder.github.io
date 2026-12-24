/**
 * 유료 구독(페이월) — 구독 상태 캐시 · 결제 화면 · 첫 실행 기록 · 유료 전환 사전 안내
 *
 * - 설정값은 paywall-config.js, 잠금 판단은 pro-access.js
 * - 스토어 연결(RevenueCat)은 native/main.js 의 ComhwalNative.purchases
 * - PAYWALL_ENABLED 가 false 면 첫 실행 기록만 하고 나머지는 아무것도 하지 않습니다
 * - 로컬 미리보기: http://localhost:8000/?paywall=preview (가짜 상품, 실제 결제 없음)
 *     &platform=android  안드로이드용 안내 문구
 *     &open=0            결제 화면을 자동으로 열지 않음
 *     &subscribed=1      구독 중인 상태로 시작
 *     &existing=1        예전부터 쓰던 사용자가 잠긴 회차를 처음 눌렀을 때의 안내 문구 보기
 * - 유료 전환 안내 팝업 미리보기: http://localhost:8000/?notice=2027-03-01
 *     &platform=android  안드로이드용 문구,  &code=1  코드로 해제한 안드로이드 사용자용 문구
 */
(function () {
  const SUB_LS = {
    active: "comhwal_sub_active",
    checkedAt: "comhwal_sub_checked_at",
  };

  const FIRST_RUN_LS = {
    at: "comhwal_first_run_at",
    existing: "comhwal_existing_user",
  };

  /** 예전부터 쓰던 사용자에게 "구독제로 바뀌었어요" 안내를 한 번 보여 줬는지 */
  const INTRO_LS = "comhwal_paywall_intro_seen";

  /** 잠긴 콘텐츠를 눌러 결제 화면이 열렸을 때 맨 위에 보이는 안내 */
  const CONTEXT_TEXT = {
    changed:
      "앱이 구독제로 바뀌었어요. 상시·정기 각 1회차는 계속 무료이고, 나머지 회차와 학습 기능은 구독 후 이용할 수 있어요.",
    locked: "구독 후 이용할 수 있는 콘텐츠예요. 상시·정기 각 1회차는 무료로 풀 수 있어요.",
  };

  /** 결제 화면에 보이는 순서 */
  const PLANS = [
    { key: "monthly", label: "월 구독", period: "매월 자동 결제", packageType: "MONTHLY" },
    { key: "annual", label: "연간 구독", period: "1년마다 자동 결제", packageType: "ANNUAL" },
  ];

  const MANAGE_URLS = {
    ios: "https://apps.apple.com/account/subscriptions",
    android: "https://play.google.com/store/account/subscriptions?package=com.teacherjiu.comhwal",
  };

  const LEGAL_TEXT = {
    ios:
      "구독은 선택한 기간마다 같은 금액으로 자동 갱신되며, 결제는 Apple 계정으로 청구됩니다. " +
      "현재 구독 기간이 끝나기 24시간 전까지 해지하지 않으면 자동으로 갱신됩니다. " +
      "해지는 [설정] > [Apple 계정(내 이름)] > [구독]에서 언제든지 할 수 있습니다.",
    android:
      "구독은 선택한 기간마다 같은 금액으로 자동 갱신되며, 결제는 Google Play 계정으로 청구됩니다. " +
      "다음 결제일 전에 해지하지 않으면 자동으로 갱신됩니다. " +
      "해지는 [Play 스토어] > [프로필] > [결제 및 정기 결제] > [정기 결제]에서 언제든지 할 수 있습니다.",
  };

  const $ = (sel) => document.querySelector(sel);
  const cfg = () => window.PAYWALL_CONFIG || {};
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* ───────── 로컬 미리보기 (가짜 상품) ───────── */

  const previewParams = new URLSearchParams(window.location.search);

  /** 내 컴퓨터(localhost)의 브라우저에서 ?paywall=preview 로 열었을 때만 켜짐 — 배포된 웹·앱에서는 항상 꺼짐 */
  const previewMode = (() => {
    if (previewParams.get("paywall") !== "preview") return false;
    if (window.Capacitor?.isNativePlatform?.() === true) return false;
    const host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1";
  })();

  let previewSubscribed = previewMode && previewParams.get("subscribed") === "1";

  function mockPackage(packageType, identifier, price, priceString, pricePerMonthString) {
    return {
      identifier: `preview_${packageType}`,
      packageType,
      product: { identifier, price, currencyCode: "KRW", priceString, pricePerMonthString },
    };
  }

  /** 미리보기용 가짜 스토어 — 가격은 화면 확인용 예시일 뿐 실제 가격이 아닙니다 */
  const mockStore = {
    getOfferings: async () => {
      await delay(350);
      return {
        current: {
          availablePackages: [
            mockPackage("MONTHLY", "preview_monthly", 5000, "₩5,000", "₩5,000"),
            mockPackage("ANNUAL", "preview_annual", 25000, "₩25,000", "₩2,083"),
          ],
        },
      };
    },
    getProducts: async () => [],
    purchasePackage: async () => {
      await delay(900);
      return { entitlements: { active: { [entitlementId()]: {} } }, managementURL: null };
    },
    purchaseStoreProduct: async () => {
      await delay(900);
      return { entitlements: { active: { [entitlementId()]: {} } }, managementURL: null };
    },
    restore: async () => {
      await delay(600);
      return { entitlements: { active: {} }, managementURL: null };
    },
  };

  /* ───────── 상태 ───────── */

  let storeReady = false;
  let managementURL = null;
  let plans = null;
  let selectedKey = null;
  let busy = false;
  let uiBound = false;

  function entitlementId() {
    return cfg().ENTITLEMENT_ID || "pro";
  }

  function active() {
    return typeof isPaywallActive === "function" && isPaywallActive();
  }

  function platform() {
    if (previewMode) return previewParams.get("platform") === "android" ? "android" : "ios";
    return window.Capacitor?.getPlatform?.() || "web";
  }

  function store() {
    if (previewMode) return mockStore;
    return storeReady ? window.ComhwalNative?.purchases || null : null;
  }

  /** 구독 중인지 (동기) — 마지막으로 확인해 저장해 둔 값 */
  function isSubscribed() {
    if (previewMode) return previewSubscribed;
    try {
      return localStorage.getItem(SUB_LS.active) === "1";
    } catch {
      return false;
    }
  }

  function setSubscribed(value) {
    const before = isSubscribed();
    if (previewMode) {
      previewSubscribed = value;
    } else {
      try {
        localStorage.setItem(SUB_LS.active, value ? "1" : "0");
        localStorage.setItem(SUB_LS.checkedAt, new Date().toISOString());
      } catch {
        /* 저장 실패 시 다음 확인 때 다시 시도 */
      }
    }
    if (before !== value) {
      window.dispatchEvent(new CustomEvent("comhwal:subscription-changed", { detail: { active: value } }));
    }
    updateSettingsUI();
  }

  function applyCustomerInfo(info) {
    if (!info) return isSubscribed();
    const isActive = Boolean(info.entitlements?.active?.[entitlementId()]);
    if (info.managementURL) managementURL = info.managementURL;
    setSubscribed(isActive);
    return isActive;
  }

  /** 스토어에 구독 상태를 다시 물어보고 저장 (앱 시작·앱 복귀 때 호출) */
  async function refresh() {
    const api = store();
    if (!api || previewMode || !api.getCustomerInfo) return isSubscribed();
    try {
      return applyCustomerInfo(await api.getCustomerInfo());
    } catch (err) {
      console.warn("[paywall] 구독 상태 확인 실패 — 저장된 값 유지", err);
      return isSubscribed();
    }
  }

  /* ───────── 첫 실행 기록 (기록만 함 — 잠금 판단에는 쓰지 않음) ───────── */

  function recordFirstRun() {
    try {
      if (localStorage.getItem(FIRST_RUN_LS.at)) return;
      // 새로 설치해도 자동으로 생기는 키는 "기존 데이터"로 치지 않음
      const ignore = new Set([
        FIRST_RUN_LS.at,
        FIRST_RUN_LS.existing,
        INTRO_LS,
        SUB_LS.active,
        SUB_LS.checkedAt,
        "comhwal_notif_permission_asked",
      ]);
      let existing = false;
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (!key || ignore.has(key)) continue;
        if (key === "isPro" || key.startsWith("comhwal_")) {
          existing = true;
          break;
        }
      }
      localStorage.setItem(FIRST_RUN_LS.existing, existing ? "1" : "0");
      localStorage.setItem(FIRST_RUN_LS.at, new Date().toISOString());
    } catch {
      /* localStorage 를 못 쓰는 환경이면 건너뜀 */
    }
  }

  /** { firstRunAt: 처음 기록한 시각(ISO), existingUser: 그때 이미 학습 데이터가 있었는지 } */
  function getInstallInfo() {
    try {
      return {
        firstRunAt: localStorage.getItem(FIRST_RUN_LS.at),
        existingUser: localStorage.getItem(FIRST_RUN_LS.existing) === "1",
      };
    } catch {
      return { firstRunAt: null, existingUser: false };
    }
  }

  /* ───────── 유료 전환 사전 안내 (스위치를 켜기 전 버전에서 띄우는 팝업) ───────── */

  const NOTICE_LS = {
    hide: "comhwal_paid_notice_hide", // "다시 보지 않기"를 누른 예정일
    seen: "comhwal_paid_notice_seen", // 마지막으로 보여 준 날 (하루 한 번)
  };

  /** 내 컴퓨터(localhost)에서 ?notice=2027-03-01 로 열면 안내 팝업 미리보기 */
  const noticePreviewDate = (() => {
    const raw = previewParams.get("notice");
    if (!raw || window.Capacitor?.isNativePlatform?.() === true) return null;
    const host = window.location.hostname;
    return host === "localhost" || host === "127.0.0.1" ? raw : null;
  })();

  /** 예정일("2027-03-01")을 한국 시간 0시 기준으로 — 비었거나 형식이 틀리면 null */
  function noticeDate() {
    const raw = String(noticePreviewDate || cfg().PAID_NOTICE_DATE || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
    const ms = Date.parse(`${raw}T00:00:00+09:00`);
    if (!Number.isFinite(ms)) return null;
    const [year, month, day] = raw.split("-").map(Number);
    return { raw, ms, label: `${year}년 ${month}월 ${day}일` };
  }

  function localDateKey() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function shouldShowNotice() {
    const date = noticeDate();
    if (!date || previewMode) return false;
    if (noticePreviewDate) return true;
    if (cfg().PAYWALL_ENABLED === true) return false;
    const p = window.Capacitor?.getPlatform?.();
    if (p !== "ios" && p !== "android") return false;
    if (Date.now() >= date.ms) return false;
    try {
      if (localStorage.getItem(NOTICE_LS.hide) === date.raw) return false;
      if (localStorage.getItem(NOTICE_LS.seen) === localDateKey()) return false;
    } catch {
      return false;
    }
    return true;
  }

  /** 지금 쓰는 방식에 따라 달라지는 안내 문구 — 가격은 적지 않습니다(스토어 값만 사용) */
  function noticeLines(label) {
    const p = noticePreviewDate
      ? previewParams.get("platform") === "android"
        ? "android"
        : "ios"
      : window.Capacitor?.getPlatform?.();
    if (p === "ios") {
      return [
        `지금은 모든 회차를 무료로 풀 수 있지만, ${label}부터는 상시·정기 각 1회차만 무료입니다.`,
        "나머지 회차와 랜덤 풀이·과목별 집중공략·AI 기초 20제는 구독(월간·연간) 후 이용할 수 있어요.",
        "그 전까지는 지금처럼 자유롭게 이용하세요.",
      ];
    }
    const codeUser = noticePreviewDate
      ? previewParams.get("code") === "1"
      : typeof isCodeUnlocked === "function" && isCodeUnlocked();
    if (codeUser) {
      return [
        `코드를 입력해 이용 중인 분도 ${label}부터는 앱에서 구독해야 2회차 이상을 풀 수 있습니다.`,
        "랜덤 풀이·과목별 집중공략·AI 기초 20제도 구독(월간·연간) 후 이용할 수 있어요.",
        "상시·정기 각 1회차는 계속 무료이고, 그 전까지는 지금처럼 이용하세요.",
      ];
    }
    return [
      `${label}부터 랜덤 풀이는 구독(월간·연간) 후 이용할 수 있습니다.`,
      "2회차 이상과 과목별 집중공략·AI 기초 20제도 그날부터 앱에서 구독으로 열 수 있어요.",
      "상시·정기 각 1회차는 계속 무료입니다.",
    ];
  }

  function closeNotice() {
    $("#paid-notice-overlay")?.classList.add("hidden");
  }

  function maybeShowNotice() {
    const overlay = $("#paid-notice-overlay");
    if (!overlay || !shouldShowNotice()) return;
    const date = noticeDate();
    $("#paid-notice-title").textContent = `${date.label}부터 구독제로 바뀝니다`;
    const body = $("#paid-notice-body");
    body.innerHTML = "";
    for (const line of noticeLines(date.label)) body.appendChild(el("p", null, line));
    overlay.classList.remove("hidden");
    if (!noticePreviewDate) {
      try {
        localStorage.setItem(NOTICE_LS.seen, localDateKey());
      } catch {
        /* 저장 실패 시 다음 실행 때 다시 보여 줌 */
      }
    }
  }

  function bindNoticeUI() {
    const overlay = $("#paid-notice-overlay");
    if (!overlay) return;
    $("#paid-notice-ok").addEventListener("click", closeNotice);
    $("#paid-notice-never").addEventListener("click", () => {
      const date = noticeDate();
      if (date && !noticePreviewDate) {
        try {
          localStorage.setItem(NOTICE_LS.hide, date.raw);
        } catch {
          /* 저장 실패는 무시 */
        }
      }
      closeNotice();
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closeNotice();
    });
  }

  /* ───────── 상품 불러오기 ───────── */

  function matchesProductId(identifier, wanted) {
    if (!identifier || !wanted) return false;
    return identifier === wanted || identifier.startsWith(`${wanted}:`);
  }

  async function loadPlans() {
    const api = store();
    if (!api) throw new Error("store-not-ready");

    const ids = cfg().PRODUCT_IDS || {};
    const idOf = (key) => String(ids[key] || "").trim();

    let packages = [];
    let offeringsError = null;
    try {
      const offerings = await api.getOfferings();
      packages = offerings?.current?.availablePackages || [];
    } catch (err) {
      offeringsError = err;
    }

    const found = {};
    for (const def of PLANS) {
      const id = idOf(def.key);
      const pkg = id
        ? packages.find((p) => matchesProductId(p.product?.identifier, id))
        : packages.find((p) => p.packageType === def.packageType);
      if (pkg) found[def.key] = { ...def, pkg, product: pkg.product };
    }

    // Offering 에 없는 상품은 상품 ID로 직접 조회
    const missing = PLANS.filter((def) => !found[def.key] && idOf(def.key));
    if (missing.length > 0 && api.getProducts) {
      try {
        const products = await api.getProducts(missing.map((def) => idOf(def.key).split(":")[0]));
        for (const def of missing) {
          const product = (products || []).find((p) => matchesProductId(p.identifier, idOf(def.key)));
          if (product) found[def.key] = { ...def, pkg: null, product };
        }
      } catch (err) {
        offeringsError = offeringsError || err;
      }
    }

    const result = PLANS.filter((def) => found[def.key]).map((def) => found[def.key]);
    if (result.length === 0) throw offeringsError || new Error("no-products");
    return result;
  }

  /* ───────── 결제 화면 ───────── */

  function showMessage(text, isError) {
    const el = $("#paywall-message");
    if (!el) return;
    el.textContent = text || "";
    el.classList.toggle("hidden", !text);
    el.classList.toggle("paywall-message-error", Boolean(text && isError));
  }

  function showToast(text) {
    const toast = $("#paywall-toast");
    if (!toast) return;
    toast.textContent = text;
    toast.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toast.classList.add("hidden"), 3000);
  }

  function setBusy(value) {
    busy = value;
    const overlay = $("#paywall-overlay");
    if (overlay) overlay.classList.toggle("paywall-busy", value);
    updateBuyButton();
    const restoreBtn = $("#paywall-restore");
    if (restoreBtn) restoreBtn.disabled = value;
  }

  function selectedPlan() {
    return (plans || []).find((p) => p.key === selectedKey) || null;
  }

  function updateBuyButton() {
    const btn = $("#paywall-buy");
    if (!btn) return;
    const plan = selectedPlan();
    btn.disabled = busy || !plan;
    if (busy) btn.textContent = "처리 중…";
    else btn.textContent = plan ? `${plan.label} 시작하기` : "구독 시작하기";
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /** 연간이 "월 구독 × 12"보다 몇 % 싼지 — 스토어가 준 가격으로 계산 (못 구하면 null) */
  function annualDiscountPercent() {
    const monthly = (plans || []).find((p) => p.key === "monthly")?.product;
    const annual = (plans || []).find((p) => p.key === "annual")?.product;
    const m = Number(monthly?.price);
    const a = Number(annual?.price);
    if (!(m > 0) || !(a > 0)) return null;
    if (monthly.currencyCode && annual.currencyCode && monthly.currencyCode !== annual.currencyCode) return null;
    const percent = Math.floor((1 - a / (m * 12)) * 100);
    return percent > 0 ? percent : null;
  }

  function renderPlans() {
    const box = $("#paywall-plans");
    if (!box) return;
    box.innerHTML = "";
    const discount = annualDiscountPercent();

    for (const plan of plans || []) {
      const isBest = plan.key === cfg().BEST_PLAN;
      const isSelected = plan.key === selectedKey;
      const btn = el("button", `paywall-plan${isBest ? " best" : ""}${isSelected ? " selected" : ""}`);
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", isSelected ? "true" : "false");
      btn.dataset.plan = plan.key;

      const left = el("span", "paywall-plan-left");
      const head = el("span", "paywall-plan-head");
      head.appendChild(el("span", "paywall-plan-term", plan.label));
      if (isBest) {
        const badge = plan.key === "annual" && discount ? `${discount}% 할인` : "BEST";
        head.appendChild(el("span", "paywall-plan-best", badge));
      }
      left.appendChild(head);
      left.appendChild(el("span", "paywall-plan-period", plan.period));

      const right = el("span", "paywall-plan-right");
      // 가격은 스토어가 내려준 문자열을 그대로 표시
      right.appendChild(el("span", "paywall-plan-price", plan.product?.priceString || ""));
      const perMonth = plan.product?.pricePerMonthString;
      if (perMonth && plan.key !== "monthly") {
        right.appendChild(el("span", "paywall-plan-per", `월 ${perMonth} 꼴`));
      }

      btn.append(left, right);
      btn.addEventListener("click", () => {
        if (busy) return;
        selectedKey = plan.key;
        renderPlans();
        updateBuyButton();
      });
      box.appendChild(btn);
    }
  }

  function renderLoading() {
    const box = $("#paywall-plans");
    if (!box) return;
    box.innerHTML = "";
    box.appendChild(el("p", "paywall-plans-note", "상품 정보를 불러오는 중…"));
  }

  function renderLoadError(text) {
    const box = $("#paywall-plans");
    if (!box) return;
    box.innerHTML = "";
    box.appendChild(el("p", "paywall-plans-note", text));
    const retry = el("button", "paywall-retry", "다시 시도");
    retry.type = "button";
    retry.addEventListener("click", () => loadAndRender());
    box.appendChild(retry);
  }

  async function loadAndRender() {
    plans = null;
    selectedKey = null;
    showMessage("");
    updateBuyButton();
    renderLoading();
    try {
      plans = await loadPlans();
    } catch (err) {
      console.warn("[paywall] 상품 불러오기 실패", err);
      renderLoadError(
        store()
          ? "상품 정보를 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요."
          : "지금은 결제를 진행할 수 없어요. 잠시 후 다시 시도해 주세요."
      );
      return;
    }
    const preferred = plans.find((p) => p.key === cfg().DEFAULT_PLAN);
    selectedKey = (preferred || plans[0]).key;
    renderPlans();
    updateBuyButton();
  }

  function isOpen() {
    const overlay = $("#paywall-overlay");
    return Boolean(overlay && !overlay.classList.contains("hidden"));
  }

  /** 잠긴 콘텐츠를 눌러서 열렸을 때의 안내 문구 — 설정의 [구독하기]로 열면 빈 문자열 */
  function contextText(fromLock) {
    if (!fromLock) return "";
    if (previewMode) return previewParams.get("existing") === "1" ? CONTEXT_TEXT.changed : CONTEXT_TEXT.locked;
    try {
      // 예전부터 쓰던 사용자가 처음 잠긴 콘텐츠를 눌렀을 때만 "바뀌었어요" 안내
      if (getInstallInfo().existingUser && localStorage.getItem(INTRO_LS) !== "1") {
        localStorage.setItem(INTRO_LS, "1");
        return CONTEXT_TEXT.changed;
      }
    } catch {
      /* 저장 실패 시 기본 문구 */
    }
    return CONTEXT_TEXT.locked;
  }

  function open(options) {
    if (!active()) return;
    const overlay = $("#paywall-overlay");
    if (!overlay) return;
    const context = $("#paywall-context");
    if (context) {
      const text = contextText(options?.fromLock === true);
      context.textContent = text;
      context.classList.toggle("hidden", !text);
    }
    $("#paywall-legal").textContent = LEGAL_TEXT[platform()] || LEGAL_TEXT.ios;
    $("#paywall-preview-badge").classList.toggle("hidden", !previewMode);
    overlay.classList.remove("hidden");
    loadAndRender();
  }

  function close() {
    if (busy) return;
    $("#paywall-overlay")?.classList.add("hidden");
  }

  function isUserCancelled(err) {
    if (!err) return false;
    if (err.userCancelled === true || err.data?.userCancelled === true) return true;
    const code = String(err.code ?? err.data?.code ?? "");
    return code === "1" || code === "PURCHASE_CANCELLED" || code === "PurchaseCancelledError";
  }

  async function buySelected() {
    const plan = selectedPlan();
    const api = store();
    if (!plan || !api || busy) return;
    showMessage("");
    setBusy(true);
    try {
      const info = plan.pkg ? await api.purchasePackage(plan.pkg) : await api.purchaseStoreProduct(plan.product);
      const ok = applyCustomerInfo(info);
      setBusy(false);
      if (ok) {
        close();
        showToast("구독이 시작됐어요. 이제 전 회차를 풀 수 있어요.");
      } else {
        showMessage("결제는 완료됐지만 구독 확인이 늦어지고 있어요. 잠시 후 [구매 복원]을 눌러 주세요.", true);
      }
    } catch (err) {
      setBusy(false);
      if (isUserCancelled(err)) return;
      console.warn("[paywall] 결제 실패", err);
      showMessage("결제를 완료하지 못했어요. 잠시 후 다시 시도해 주세요.", true);
    }
  }

  /** 구매 복원 — 결제 화면과 설정 화면에서 같이 씀 */
  async function restore() {
    const api = store();
    if (busy) return;
    if (!api) {
      notifyRestore("지금은 구매 복원을 진행할 수 없어요. 잠시 후 다시 시도해 주세요.", true);
      return;
    }
    showMessage("");
    setBusy(true);
    try {
      const ok = applyCustomerInfo(await api.restore());
      setBusy(false);
      if (ok) {
        close();
        showToast("구매 내역을 복원했어요. 전 회차를 풀 수 있어요.");
      } else {
        notifyRestore("복원할 구독 내역이 없어요.", false);
      }
    } catch (err) {
      setBusy(false);
      console.warn("[paywall] 구매 복원 실패", err);
      notifyRestore("구매 복원에 실패했어요. 잠시 후 다시 시도해 주세요.", true);
    }
  }

  function notifyRestore(text, isError) {
    if (isOpen()) showMessage(text, isError);
    else showToast(text);
  }

  function openLink(url) {
    if (!url) return;
    if (window.ComhwalNative?.openExternal) window.ComhwalNative.openExternal(url);
    else window.open(url, "_blank", "noopener,noreferrer");
  }

  /* ───────── 설정 화면의 구독 영역 ───────── */

  function updateSettingsUI() {
    const section = $("#subscription-settings");
    if (!section) return;
    const on = active();
    section.classList.toggle("hidden", !on);
    if (!on) return;

    const subscribed = isSubscribed();
    $("#subscription-status").textContent = subscribed
      ? "구독 중 — 전 회차 이용 가능"
      : "무료 이용 중 — 유형별 무료 회차만 풀 수 있어요";
    $("#btn-subscribe").classList.toggle("hidden", subscribed);
    $("#btn-manage-subscription").classList.toggle("hidden", !subscribed);
  }

  function bindUI() {
    if (uiBound || !$("#paywall-overlay")) return;
    uiBound = true;
    bindNoticeUI();

    $("#paywall-close").addEventListener("click", close);
    $("#paywall-overlay").addEventListener("click", (e) => {
      if (e.target === $("#paywall-overlay")) close();
    });
    $("#paywall-buy").addEventListener("click", buySelected);
    $("#paywall-restore").addEventListener("click", restore);
    document.querySelectorAll("[data-paywall-link]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLink(btn.dataset.paywallLink === "terms" ? cfg().TERMS_URL : cfg().PRIVACY_URL);
      });
    });

    $("#btn-subscribe").addEventListener("click", () => open());
    $("#btn-restore-purchases").addEventListener("click", restore);
    $("#btn-manage-subscription").addEventListener("click", () => {
      openLink(managementURL || MANAGE_URLS[platform()] || MANAGE_URLS.ios);
    });
  }

  /* ───────── 시작 ───────── */

  async function init() {
    recordFirstRun();
    bindUI();
    updateSettingsUI();
    if (!active()) {
      maybeShowNotice();
      return;
    }

    if (previewMode) {
      if (previewParams.get("open") !== "0") open({ fromLock: true });
      return;
    }

    const api = window.ComhwalNative?.purchases;
    // 키는 저장소에 없고, 빌드할 때 앱 번들에만 들어갑니다 (paywall-keys.local.json)
    const apiKey = window.ComhwalNative?.revenueCatKey?.() || "";
    if (!api || !apiKey) {
      console.warn("[paywall] RevenueCat 키가 없어 결제를 사용할 수 없습니다 (paywall-keys.local.json 을 넣고 다시 빌드)");
      return;
    }

    try {
      await api.configure(apiKey);
      storeReady = true;
    } catch (err) {
      console.warn("[paywall] 결제 초기화 실패", err);
      return;
    }

    try {
      api.onCustomerInfoUpdate?.((info) => applyCustomerInfo(info));
    } catch {
      /* 리스너 등록 실패는 무시 — 시작·복귀 때 확인으로 충분 */
    }
    window.ComhwalNative?.onResume?.(() => refresh());

    // 시작 화면을 막지 않도록 기다리지 않음 — 결과가 바뀌면 이벤트로 화면 갱신
    refresh();
  }

  window.ComhwalPaywall = {
    init,
    isPreview: () => previewMode,
    isSubscribed,
    isOpen,
    open,
    close,
    refresh,
    restore,
    updateSettingsUI,
    getInstallInfo,
    closeNotice,
  };
})();
