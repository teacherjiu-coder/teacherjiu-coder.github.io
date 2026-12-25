const EXAM_DURATION_SEC_BY_GRADE = {
  1: 60 * 60,
  2: 40 * 60,
};

function getExamDurationSec(grade) {
  return EXAM_DURATION_SEC_BY_GRADE[grade] ?? EXAM_DURATION_SEC_BY_GRADE[2];
}
const OPTION_LABELS = ["①", "②", "③", "④"];

const LS = {
  pro: "isPro",
  fontSize: "comhwal_font_size",
  progress: (grade, type, round) => `comhwal_progress_${grade}_${type}_${round}_normal`,
  wrongNote: "comhwal_wrong_note",
  selectedRound: "comhwal_selected_round",
  selectedGrade: "comhwal_selected_grade",
  reviewRequestedAt: "comhwal_review_requested_at",
  theme: "comhwal_theme",
  scoreHistory: "comhwal_score_history",
  wrongCounts: "comhwal_wrong_counts",
  bookmarks: "comhwal_bookmarks",
  newYearHidden: "comhwal_newyear_2027_hidden",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

/** 급수별 회차 수 · 이용 가능 회차 (파일명: questions_{급}ss|gi_{회}.json) */
const GRADE_CONFIG = {
  1: { label: "컴활 1급", sangsiCount: 5, jeonggiCount: 10 },
  2: { label: "컴활 2급", sangsiCount: 5, jeonggiCount: 10 },
};

const AVAILABLE_ROUND_NUMS = {
  2: { sangsi: [1, 2, 3, 4, 5], jeonggi: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
  1: { sangsi: [1, 2, 3, 4, 5], jeonggi: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
};

function roundFileName(grade, type, num) {
  const code = type === "sangsi" ? "ss" : "gi";
  return `questions_${grade}${code}_${num}.json`;
}

function hasAnyRoundAvailable(grade) {
  const rounds = AVAILABLE_ROUND_NUMS[grade];
  if (!rounds) return false;
  return rounds.sangsi.length > 0 || rounds.jeonggi.length > 0;
}

function getRoundFile(grade, type, num) {
  if (!isRoundAvailable(grade, type, num)) return null;
  return roundFileName(grade, type, num);
}

const questionPools = { 1: { sangsi: {}, jeonggi: {} }, 2: { sangsi: {}, jeonggi: {} } };

/** 2027 개정 AI 기초 20제 (1·2급 공통 · 1과목) */
const AI_FILE = "questions_ai_2027.json";
const AI_ROUND_KEY = "ai_2027";
const AI_SOURCE_LABEL = "2027 개정 AI";
const AI_SET_TITLE = "2027 개정 · AI 기초 20제";
let aiQuestionPool = null;

/** 과목별 집중공략 */
const SUBJECT_NAMES = { 1: "컴퓨터 일반", 2: "스프레드시트 일반", 3: "데이터베이스 일반" };
const FOCUS_SET_SIZE = 20;
let focusGrade = 2;

/** 스토어 리뷰 작성 화면 (웹에는 없음) */
const STORE_REVIEW_LINKS = {
  ios: "https://apps.apple.com/app/id6782782109?action=write-review",
  android: "market://details?id=com.teacherjiu.comhwal",
};
let currentGrade = null;
let audioCtx = null;
let timerInterval = null;

const session = {
  grade: null,
  mode: null,
  roundType: null,
  roundNum: null,
  randomPoolType: null,
  questions: [],
  answers: {},
  currentIndex: 0,
  isWrongNote: false,
  examStartedAt: null,
  examElapsedSec: null,
  selectedRound: null,
  focusGrade: null,
  focusSubject: null,
};

const screens = {
  menu: $("#menu-screen"),
  wrongnoteEmpty: $("#wrongnote-empty-screen"),
  quiz: $("#quiz-screen"),
  result: $("#result-screen"),
};

function showScreen(name) {
  Object.values(screens).forEach((el) => el.classList.remove("active"));
  screens[name].classList.add("active");
  if (name !== "quiz") document.body.classList.remove("is-exam-quiz");
  if (window.Capacitor?.getPlatform?.() === "ios") {
    $("#btn-access-code").classList.add("hidden");
  } else {
    $("#btn-access-code").classList.toggle("hidden", name !== "menu");
  }
}

function showLockToast() {
  const toast = $("#lock-toast");
  toast.classList.remove("hidden");
  clearTimeout(showLockToast._timer);
  showLockToast._timer = setTimeout(() => toast.classList.add("hidden"), 2500);
}

function showComingSoonToast() {
  const toast = $("#coming-soon-toast");
  toast.classList.remove("hidden");
  clearTimeout(showComingSoonToast._timer);
  showComingSoonToast._timer = setTimeout(() => toast.classList.add("hidden"), 2500);
}

function gradeLabel(grade) {
  return GRADE_CONFIG[grade]?.label || `컴활 ${grade}급`;
}

const MENU_VIEWS = ["#grade-select-view", "#round-select-view", "#focus-select-view", "#history-view"];

function showMenuView(target) {
  MENU_VIEWS.forEach((sel) => $(sel).classList.toggle("hidden", sel !== target));
}

function showGradeSelectView() {
  showMenuView("#grade-select-view");
}

function showRoundSelectView() {
  $$(".round-btn[data-num]").forEach(updateRoundStatus);
  showMenuView("#round-select-view");
}

function showFocusSelectView() {
  showMenuView("#focus-select-view");
  renderFocusSelect();
}

function showHistoryView() {
  showMenuView("#history-view");
  renderHistory();
}

/** 풀이·결과 화면에서 메뉴로 돌아갈 때 — 들어온 경로의 화면으로 복귀 */
function returnToMenuView() {
  if (session.mode === "focus") showFocusSelectView();
  else if (session.mode === "ai") showGradeSelectView();
  else showRoundSelectView();
}

function selectGrade(grade) {
  if (!hasAnyRoundAvailable(grade)) {
    showComingSoonToast();
    return;
  }
  currentGrade = grade;
  session.grade = grade;
  localStorage.setItem(LS.selectedGrade, String(grade));
  $("#grade-round-title").textContent = GRADE_CONFIG[grade].label;
  buildRoundButtons(grade);
  showRoundSelectView();
}

/**
 * AI 20제 · 과목별 집중공략 접근 권한 — 기존 회차 잠금과 동일
 * (pro-access.js의 isRoundUnlocked 재사용: iOS 무료 / 안드·웹은 코드 등록 시 개방)
 */
function isPremiumUnlocked() {
  return isRoundUnlocked("jeonggi", 2);
}

function updateExtraCardLocks() {
  const unlocked = isPremiumUnlocked();
  $$(".extra-card:not(.extra-card-history)").forEach((card) => {
    card.classList.toggle("locked", !unlocked);
    card.querySelector(".extra-card-lock")?.classList.toggle("hidden", unlocked);
  });
}

function updateAccessUI() {
  updateExtraCardLocks();
  if (window.Capacitor?.getPlatform?.() === "ios") {
    $("#btn-access-code").classList.add("hidden");
    return;
  }
  const btn = $("#btn-access-code");
  if (isPro()) {
    btn.textContent = "🏅 Pro";
    btn.classList.add("pro-badge");
    btn.setAttribute("aria-label", "Pro 이용 중");
  } else {
    btn.textContent = "🔑 코드 입력";
    btn.classList.remove("pro-badge");
    btn.setAttribute("aria-label", "코드 입력");
  }
  if (currentGrade) buildRoundButtons(currentGrade);
}

function getAudioContext() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

function playTone(frequency, duration, type = "sine", volume = 0.15) {
  const ctx = getAudioContext();
  if (ctx.state === "suspended") ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, ctx.currentTime);
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime);
  osc.stop(ctx.currentTime + duration);
}

function playCorrectSound() {
  playTone(523.25, 0.12);
  setTimeout(() => playTone(659.25, 0.12), 100);
  setTimeout(() => playTone(783.99, 0.2), 200);
}

function playWrongSound() {
  playTone(220, 0.25, "square", 0.08);
  setTimeout(() => playTone(185, 0.35, "square", 0.08), 180);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickRandom(arr, count) {
  return shuffle(arr).slice(0, Math.min(count, arr.length));
}

function applyFontSize(size) {
  document.documentElement.dataset.fontSize = size;
  localStorage.setItem(LS.fontSize, size);
  $$(".font-size-btn[data-size]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.size === size);
  });
}

function loadFontSize() {
  applyFontSize(localStorage.getItem(LS.fontSize) || "normal");
}

/* ───────── 화면 테마 (밝게 · 어둡게, 기본은 밝게) ───────── */

function applyTheme() {
  const choice = localStorage.getItem(LS.theme) === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = choice;
  $$(".theme-btn").forEach((btn) => {
    const on = btn.dataset.themeChoice === choice;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });
  window.ComhwalNative?.setTheme?.(choice === "dark");
}

function initTheme() {
  applyTheme();
  $$(".theme-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      localStorage.setItem(LS.theme, btn.dataset.themeChoice);
      applyTheme();
    });
  });
}

function getSubject(id) {
  // 20문항 단위로 과목 분리
  // 1급: 1~20(1과목), 21~40(2과목), 41~60(3과목)
  // 2급: 1~20(1과목), 21~40(2과목)
  return Math.floor((id - 1) / 20) + 1;
}

function getSubjectCount(grade) {
  return grade === 1 ? 3 : 2;
}

/**
 * 답안 저장용 인스턴스 고유 키.
 *  - 일반/시험: 한 회차 안에서 id가 고유 → q.id (기존 진행상황 저장 호환)
 *  - 랜덤: 여러 회차를 섞어 뽑으므로 id가 겹칠 수 있음 → 빌드 시 부여한 answerKey
 *  - 오답노트: 회차가 다르면 id가 겹칠 수 있음 → uid(roundKey_id)
 * 같은 id를 가진 다른 문제의 정답이 미리 노출되는 문제를 방지한다.
 */
function answerKey(q) {
  if (q.answerKey != null) return q.answerKey;
  if (q.uid) return q.uid;
  return String(q.id);
}

function roundLabel(type, num) {
  return `${type === "sangsi" ? "상시" : "정기"} ${num}회`;
}

function isRoundAvailable(grade, type, num) {
  return AVAILABLE_ROUND_NUMS[grade]?.[type]?.includes(num) ?? false;
}

function getRoundQuestions(grade, type, num) {
  return questionPools[grade]?.[type]?.[num] || [];
}

async function fetchRoundQuestions(grade, type, num) {
  const cached = getRoundQuestions(grade, type, num);
  if (cached.length > 0) return cached;

  const file = getRoundFile(grade, type, num);
  if (!file) throw new Error("문제 파일이 없습니다.");

  const res = await fetch(file);
  if (!res.ok) throw new Error(`${file}을 불러올 수 없습니다.`);
  const qs = await res.json();
  questionPools[grade][type][num] = qs.map((q) => ({
    ...q,
    roundKey: getRoundKey(grade, type, num),
    roundNum: num,
    roundType: type,
    grade,
  }));
  return questionPools[grade][type][num];
}

async function ensureSangsiPoolLoaded(grade) {
  const nums = AVAILABLE_ROUND_NUMS[grade]?.sangsi || [];
  await Promise.all(nums.map((num) => fetchRoundQuestions(grade, "sangsi", num)));
}

function questionUid(q, roundKey) {
  return `${roundKey}_${q.id}`;
}

function loadWrongNote() {
  try {
    const list = JSON.parse(localStorage.getItem(LS.wrongNote)) || [];
    // 랜덤·집중공략 세션에서 붙인 answerKey는 세션 한정 → 오답노트에서는 uid로 구분
    return list.map(({ answerKey: _sessionKey, ...item }) => item);
  } catch {
    return [];
  }
}

function saveWrongNote(list) {
  localStorage.setItem(LS.wrongNote, JSON.stringify(list));
}

function addToWrongNote(q, roundKey) {
  const uid = questionUid(q, roundKey);
  const list = loadWrongNote();
  if (list.some((item) => item.uid === uid)) return;
  list.push({
    ...q,
    uid,
    roundKey,
    roundNum: q.roundNum,
    roundType: q.roundType || "sangsi",
    grade: q.grade,
  });
  saveWrongNote(list);
}

function removeFromWrongNote(uid) {
  saveWrongNote(loadWrongNote().filter((item) => item.uid !== uid));
}

/* ───────── 자주 틀리는 문제 (문항별 틀린 횟수) ───────── */

const FREQUENT_MIN_WRONG = 2;
const FREQUENT_SET_MAX = 40;

function loadWrongCounts() {
  try {
    return JSON.parse(localStorage.getItem(LS.wrongCounts)) || {};
  } catch {
    return {};
  }
}

/** 문항의 틀린 횟수를 delta만큼 조정. 횟수 기록 전부터 오답노트에 있던 문항은 1번 틀린 것으로 본다 */
function changeWrongCount(q, delta) {
  const uid = q.uid || questionUid(q, q.roundKey || getSessionRoundKey());
  const counts = loadWrongCounts();
  const prev = counts[uid] ?? (loadWrongNote().some((item) => item.uid === uid) ? 1 : 0);
  counts[uid] = Math.max(0, prev + delta);
  localStorage.setItem(LS.wrongCounts, JSON.stringify(counts));
}

/** uid("2_jeonggi_3_12" · "ai_2027_5")로 원본 문항을 다시 불러온다 */
async function fetchQuestionByUid(uid) {
  const cut = uid.lastIndexOf("_");
  const roundKey = uid.slice(0, cut);
  const id = uid.slice(cut + 1);
  let qs = [];
  if (roundKey === AI_ROUND_KEY) {
    qs = await fetchAiQuestions();
  } else {
    const [grade, type, num] = roundKey.split("_");
    if (isRoundAvailable(Number(grade), type, Number(num))) {
      qs = await fetchRoundQuestions(Number(grade), type, Number(num));
    }
  }
  const q = qs.find((item) => String(item.id) === id);
  return q ? { ...q, uid } : null;
}

/** 여러 회차에서 모은 문항(uid 목록)으로 풀이 시작. 풀 문항이 없으면 false */
async function startCollectedSession(mode, uids, sourceLabelFor) {
  const grade = currentGrade;
  const gradeUids = uids.filter(isUidInCurrentGrade);
  let qs;
  try {
    qs = (await Promise.all(gradeUids.map(fetchQuestionByUid))).filter(Boolean);
  } catch {
    alert("문제를 불러오지 못했습니다.\n로컬 서버로 실행해 주세요.");
    return true;
  }
  if (qs.length === 0) return false;

  resetSessionForStart();
  session.mode = mode;
  session.grade = grade;
  session.questions = qs.map((q) => ({ ...q, sourceLabel: sourceLabelFor(q) }));
  beginQuiz();
  return true;
}

/** AI 20제는 1·2급 공통이라 두 급수에 모두 포함 */
function isUidInCurrentGrade(uid) {
  return uid.startsWith(`${currentGrade}_`) || uid.startsWith(`${AI_ROUND_KEY}_`);
}

async function startFrequentSession() {
  const counts = loadWrongCounts();
  const uids = Object.keys(counts)
    .filter((uid) => counts[uid] >= FREQUENT_MIN_WRONG && isUidInCurrentGrade(uid))
    .sort((a, b) => counts[b] - counts[a])
    .slice(0, FREQUENT_SET_MAX);

  const started = await startCollectedSession(
    "frequent",
    uids,
    (q) => `${sourceLabelOf(q)} · ${counts[q.uid]}번 틀림`
  );
  if (!started) {
    showEmptyScreen("아직 자주 틀린 문제가 없어요", "같은 문제를 두 번 이상 틀리면 여기에 모여요");
  }
}

/* ───────── 북마크 (학생이 직접 저장한 문제) ───────── */

/** 저장한 순서대로 쌓인 uid 목록 */
function loadBookmarks() {
  try {
    return JSON.parse(localStorage.getItem(LS.bookmarks)) || [];
  } catch {
    return [];
  }
}

function bookmarkUid(q) {
  return q.uid || questionUid(q, q.roundKey || getSessionRoundKey());
}

function toggleBookmark() {
  const uid = bookmarkUid(getCurrentQuestion());
  const list = loadBookmarks();
  const next = list.includes(uid) ? list.filter((item) => item !== uid) : [...list, uid];
  localStorage.setItem(LS.bookmarks, JSON.stringify(next));
  const on = next.includes(uid);
  renderBookmarkButton(on);
  $(".q-nav-btn.current")?.classList.toggle("bookmarked", on);
}

function renderBookmarkButton(on) {
  const btn = $("#btn-bookmark");
  btn.classList.toggle("active", on);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
}

async function startBookmarkSession() {
  // 최근에 저장한 문제부터
  const started = await startCollectedSession("bookmark", loadBookmarks().reverse(), sourceLabelOf);
  if (!started) {
    showEmptyScreen("북마크한 문제가 없어요", "문제 번호 옆 북마크를 누르면 여기에 모여요", "🔖");
  }
}

function showEmptyScreen(title, desc, emoji = "🎉") {
  $(".empty-emoji").textContent = emoji;
  $("#empty-title").textContent = title;
  $("#empty-desc").textContent = desc;
  showScreen("wrongnoteEmpty");
}

function showWrongNoteEmpty() {
  showEmptyScreen("틀린 문제가 없습니다 🎉", "오답노트에 저장된 문제가 없어요");
}

/* ───────── 내 점수 기록 ───────── */

const SCORE_HISTORY_MAX = 200;
const HISTORY_MODES = ["exam", "normal", "random", "focus", "ai"];

function loadScoreHistory() {
  try {
    return JSON.parse(localStorage.getItem(LS.scoreHistory)) || [];
  } catch {
    return [];
  }
}

function saveScoreRecord({ score, passed, subjectScores }) {
  if (!HISTORY_MODES.includes(session.mode)) return;
  if (!Object.values(session.answers).some((a) => a?.answered)) return; // 하나도 안 풀고 제출
  const record = {
    at: Date.now(),
    title: $("#quiz-round-label").textContent,
    score,
    // 집중공략·AI 20제는 합격 판정이 없음
    passed: isSimpleMode() ? null : passed,
    subjectScores: subjectScores || null,
  };
  localStorage.setItem(
    LS.scoreHistory,
    JSON.stringify([record, ...loadScoreHistory()].slice(0, SCORE_HISTORY_MAX))
  );
}

/** 회차의 가장 최근 점수 기록 (기록 제목이 "컴활 2급 · 상시 1회 · 일반 풀이" 꼴) */
function latestRoundRecord(grade, type, num) {
  const prefix = `${gradeLabel(grade)} · ${roundLabel(type, num)} · `;
  return loadScoreHistory().find((rec) => rec.title.startsWith(prefix));
}

function renderHistory() {
  const records = loadScoreHistory();
  $("#history-empty").classList.toggle("hidden", records.length > 0);
  const list = $("#history-list");
  list.innerHTML = "";
  records.forEach((rec) => {
    const d = new Date(rec.at);
    const when = `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    const subjects = rec.subjectScores
      ? ` · ${rec.subjectScores.map((v, i) => `${i + 1}과목 ${v}`).join(" / ")}`
      : "";

    const li = makeEl("li", "history-item");
    const text = makeEl("div", "history-text");
    text.appendChild(makeEl("p", "history-title", rec.title));
    text.appendChild(makeEl("p", "history-sub", when + subjects));
    li.appendChild(text);

    const result = makeEl("div", "history-result");
    result.appendChild(makeEl("strong", "history-score", `${rec.score}점`));
    if (rec.passed != null) {
      result.appendChild(
        makeEl("span", `history-pass ${rec.passed ? "pass" : "fail"}`, rec.passed ? "합격" : "불합격")
      );
    }
    li.appendChild(result);
    list.appendChild(li);
  });
}

/* ───────── 새해 인사 카드 ───────── */

const NEW_YEAR_CARD_END = new Date(2027, 3, 1); // 3월 31일까지

function maybeShowNewYearCard() {
  if (new Date() >= NEW_YEAR_CARD_END || localStorage.getItem(LS.newYearHidden) === "1") return;
  $("#newyear-overlay").classList.remove("hidden");
}

function closeNewYearCard() {
  if ($("#newyear-hide").checked) localStorage.setItem(LS.newYearHidden, "1");
  $("#newyear-overlay").classList.add("hidden");
}

function getProgressKey(grade, type, roundNum) {
  return LS.progress(grade, type, roundNum);
}

function saveProgress() {
  if (session.mode !== "normal" || session.isWrongNote) return;
  const grade = session.grade || session.selectedRound?.grade;
  if (!grade) return;
  localStorage.setItem(
    getProgressKey(grade, session.roundType, session.roundNum),
    JSON.stringify({
      roundNum: session.roundNum,
      currentIndex: session.currentIndex,
      answers: session.answers,
    })
  );
}

function loadProgressFor(grade, type, roundNum) {
  try {
    return JSON.parse(localStorage.getItem(getProgressKey(grade, type, roundNum)));
  } catch {
    return null;
  }
}

function clearProgress() {
  const grade = session.grade || session.selectedRound?.grade;
  if (!grade) return;
  localStorage.removeItem(getProgressKey(grade, session.roundType, session.roundNum));
}

/**
 * 급수별 채점 통합 함수.
 *   - 과목 구성: 1급 3과목(1~20 / 21~40 / 41~60), 2급 2과목(1~20 / 21~40)
 *   - 과목 점수 = 맞은 개수 × 5 (과목당 20문항, 0~100점)
 *   - 총점 = 과목 점수의 평균 (소수점 1자리, 절대 100 초과 불가)
 *   - 합격 = 모든 과목 40점 이상(과목당 8문제↑) AND 평균 60점 이상
 * @param {number} level  급수 (1 | 2)
 * @param {Object} answers  { [id]: { answered, correct, ... } } — 미응답은 오답 처리
 */
function calcScore(level, answers) {
  const subjectCount = getSubjectCount(level); // 1급=3, 2급=2
  const correct = new Array(subjectCount + 1).fill(0);

  Object.entries(answers || {}).forEach(([key, a]) => {
    if (!a?.answered || !a.correct) return;
    // 과목: 응답에 저장된 subject 우선(랜덤 모드 고유키 대응), 없으면 키(=id)에서 유도
    const s = a.subject ?? getSubject(Number(a.id ?? key));
    if (s >= 1 && s <= subjectCount) correct[s]++;
  });

  const subjectScores = [];
  const failedSubjects = []; // 과락 과목 번호 (40점 미만)
  let allSubjectsPass = true;
  for (let s = 1; s <= subjectCount; s++) {
    const score = Math.min(correct[s] * 5, 100); // 맞은 개수 × 5
    subjectScores.push(score);
    if (score < 40) {
      allSubjectsPass = false;
      failedSubjects.push(s);
    }
  }

  // 총점 = 과목 평균 (소수점 1자리, 100 초과 불가)
  const rawAvg =
    subjectScores.reduce((sum, v) => sum + v, 0) / subjectCount;
  const totalScore = Math.min(Math.round(rawAvg * 10) / 10, 100);
  const avgPass = totalScore >= 60;
  const passed = allSubjectsPass && avgPass;

  return { level, subjectCount, subjectScores, totalScore, passed, failedSubjects };
}

/** 세션 컨텍스트에서 급수를 판별해 calcScore로 위임 (기존 호출부 호환) */
function calcScores(questions, answers) {
  const grade = session.grade || session.selectedRound?.grade || 2;
  return calcScore(grade, answers);
}

/** 합격 판정: 각 과목 40점 이상 + 전 과목 평균 60점 이상 (과락 반영) */
function renderPassFailResult(sc) {
  $("#result-passfail").textContent = sc.passed ? "합격! 🎉" : "불합격 😢";
  $("#result-passfail").className = `result-passfail ${sc.passed ? "pass" : "fail"}`;
}

const PASS_COUNT_BASE = 29600;
const PASS_COUNT_BASE_DATE = new Date(2026, 4, 31);

function getPassCount() {
  const today = new Date();
  let days = Math.floor((today - PASS_COUNT_BASE_DATE) / 86400000);
  if (days < 0) days = 0;
  let total = PASS_COUNT_BASE;
  for (let i = 0; i < days; i++) {
    const s = Math.sin(PASS_COUNT_BASE_DATE.getTime() / 86400000 + i) * 10000;
    const frac = s - Math.floor(s);
    total += 1 + Math.floor(frac * 5);
  }
  return total;
}

function updatePassCountDisplay() {
  const text = getPassCount().toLocaleString("ko-KR");
  $$(".promo-pass-count").forEach((el) => {
    el.textContent = text;
  });
}

function updateResultPromoHeadline(passed) {
  const headEl = $("#result-promo-headline");
  if (!headEl) return;
  headEl.innerHTML = passed
    ? "합격 축하해요! 🎉<br>실기도 핵심 강의로 이어서 끝내세요"
    : "조금만 더 다지면 합격권이에요.<br>강의로 약점만 빠르게 메우세요";
}

function isNativeApp() {
  return window.ComhwalNative?.isNative?.() === true;
}

function initPlatformPromo() {
  const native = isNativeApp();
  $$("[data-platform='web']").forEach((el) => el.classList.toggle("hidden", native));
  $$("[data-platform='native']").forEach((el) => el.classList.toggle("hidden", !native));
  if (!native) updatePassCountDisplay();
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function formatDuration(sec) {
  return `${Math.floor(sec / 60)}분 ${sec % 60}초`;
}

function getRoundKey(grade, type, num) {
  return `${grade}_${type}_${num}`;
}

function getPoolBySubject(grade, poolType) {
  const pool = questionPools[grade]?.[poolType] || {};
  const subjectCount = getSubjectCount(grade);
  const bySubject = Array.from({ length: subjectCount }, () => []);

  Object.values(pool).forEach((roundQs) => {
    roundQs.forEach((q) => {
      const s = getSubject(q.id);
      if (s >= 1 && s <= subjectCount) bySubject[s - 1].push(q);
    });
  });

  return bySubject;
}

function buildRandomQuestions(grade, poolType) {
  const bySubject = getPoolBySubject(grade, poolType);
  if (bySubject.every((arr) => arr.length === 0)) return null;

  // 과목별 20문항씩 추출 (1급 3과목=60, 2급 2과목=40)
  // 여러 회차에서 뽑으므로 원본 q.id가 겹칠 수 있음 → 인스턴스 고유 answerKey 부여
  const picked = bySubject.flatMap((arr, sIdx) =>
    pickRandom(arr, 20).map((q, i) => ({ ...q, answerKey: `rand_${sIdx + 1}_${i}_${q.id}` }))
  );
  return shuffle(picked);
}

/* ───────── 2027 개정 AI 20제 · 과목별 집중공략 ───────── */

function isSimpleMode() {
  return ["ai", "focus", "frequent", "bookmark"].includes(session.mode);
}

async function fetchAiQuestions() {
  if (aiQuestionPool) return aiQuestionPool;
  const res = await fetch(AI_FILE);
  if (!res.ok) throw new Error(`${AI_FILE}을 불러올 수 없습니다.`);
  const qs = await res.json();
  aiQuestionPool = qs.map((q) => ({
    ...q,
    roundKey: AI_ROUND_KEY,
    roundType: "ai",
    sourceLabel: AI_SOURCE_LABEL,
  }));
  return aiQuestionPool;
}

async function ensureAllRoundsLoaded(grade) {
  const rounds = AVAILABLE_ROUND_NUMS[grade] || { sangsi: [], jeonggi: [] };
  await Promise.all([
    ...rounds.jeonggi.map((num) => fetchRoundQuestions(grade, "jeonggi", num)),
    ...rounds.sangsi.map((num) => fetchRoundQuestions(grade, "sangsi", num)),
  ]);
}

/** 문항 출처 표시 (예: "1급 정기 3회 12번" / "2027 개정 AI") */
function sourceLabelOf(q) {
  if (q.sourceLabel) return q.sourceLabel;
  if (q.grade && q.roundType && q.roundNum) {
    return `${q.grade}급 ${roundLabel(q.roundType, q.roundNum)} ${q.id}번`;
  }
  return "";
}

/** 회차가 달라도 내용이 같은 문제를 가려내기 위한 키 (세트 내 중복 방지) */
function contentKeyOf(q) {
  const norm = (v) => String(v || "").replace(/^[①②③④]\s*/, "").replace(/\s+/g, "");
  const opts = (q.options || []).map(norm);
  const optKey = opts.some((o) => o !== "")
    ? [...opts].sort().join("|")
    : (Array.isArray(q.option_images) ? q.option_images.join("|") : "");
  return `${norm(q.question)}#${optKey}`;
}

function buildFocusQuestions(grade, subject, aiQs) {
  const pool = [];
  ["jeonggi", "sangsi"].forEach((type) => {
    Object.values(questionPools[grade]?.[type] || {}).forEach((roundQs) => {
      roundQs.forEach((q) => {
        if (getSubject(q.id) === subject) pool.push(q);
      });
    });
  });

  // 1과목에는 2027 개정 AI 문제를 세트당 1~2문제 섞는다
  const aiCount = subject === 1 && aiQs.length > 0 ? (Math.random() < 0.5 ? 1 : 2) : 0;
  const need = FOCUS_SET_SIZE - aiCount;

  const picked = [];
  const seen = new Set();
  for (const q of shuffle(pool)) {
    if (picked.length >= need) break;
    const key = contentKeyOf(q);
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(q);
  }

  // 여러 회차에서 뽑으므로 id가 겹칠 수 있음 → 인스턴스 고유 answerKey 부여
  return shuffle([...picked, ...pickRandom(aiQs, aiCount)]).map((q, i) => ({
    ...q,
    answerKey: `focus_${i}_${q.roundKey}_${q.id}`,
    sourceLabel: sourceLabelOf(q),
  }));
}

function resetSessionForStart() {
  session.isWrongNote = false;
  session.randomPoolType = null;
  session.roundType = null;
  session.roundNum = null;
  session.answers = {};
  session.currentIndex = 0;
  session.examStartedAt = null;
  session.examElapsedSec = null;
}

async function startAiSession() {
  if (!isPremiumUnlocked()) {
    showLockToast();
    return;
  }
  let qs;
  try {
    qs = await fetchAiQuestions();
  } catch {
    alert("문제를 불러오지 못했습니다.\n로컬 서버로 실행해 주세요.");
    return;
  }

  resetSessionForStart();
  session.mode = "ai";
  session.questions = [...qs];
  beginQuiz();
}

async function startFocusSession(grade, subject) {
  if (!isPremiumUnlocked()) {
    showLockToast();
    return;
  }
  let aiQs = [];
  try {
    const [, ai] = await Promise.all([
      ensureAllRoundsLoaded(grade),
      subject === 1 ? fetchAiQuestions() : Promise.resolve([]),
    ]);
    aiQs = ai;
  } catch {
    alert("문제를 불러오지 못했습니다.\n로컬 서버로 실행해 주세요.");
    return;
  }

  const qs = buildFocusQuestions(grade, subject, aiQs);
  if (qs.length === 0) {
    alert("아직 준비된 문제가 없습니다.");
    return;
  }

  resetSessionForStart();
  session.mode = "focus";
  session.grade = grade;
  session.focusGrade = grade;
  session.focusSubject = subject;
  session.questions = qs;
  beginQuiz();
}

function renderFocusSelect() {
  $$(".focus-grade-btn").forEach((btn) => {
    const on = Number(btn.dataset.focusGrade) === focusGrade;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-checked", on ? "true" : "false");
  });

  const list = $("#focus-subject-list");
  list.innerHTML = "";
  for (let s = 1; s <= getSubjectCount(focusGrade); s++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "focus-subject-btn";
    btn.innerHTML = `<span class="focus-subject-no">${s}과목</span><span class="focus-subject-name">${SUBJECT_NAMES[s]}</span><span class="focus-subject-go" aria-hidden="true">›</span>`;
    btn.addEventListener("click", async () => {
      getAudioContext();
      btn.disabled = true;
      btn.classList.add("loading");
      await startFocusSession(focusGrade, s);
      btn.disabled = false;
      btn.classList.remove("loading");
    });
    list.appendChild(btn);
  }
}

function initExtraMenu() {
  const savedGrade = Number(localStorage.getItem(LS.selectedGrade));
  if (savedGrade === 1 || savedGrade === 2) focusGrade = savedGrade;

  $("#btn-ai-2027").addEventListener("click", async () => {
    getAudioContext();
    await startAiSession();
  });

  $("#btn-focus").addEventListener("click", () => {
    if (!isPremiumUnlocked()) {
      showLockToast();
      return;
    }
    showFocusSelectView();
  });

  $("#btn-back-focus").addEventListener("click", showGradeSelectView);
  $("#btn-history").addEventListener("click", showHistoryView);
  $("#btn-back-history").addEventListener("click", showGradeSelectView);
  $("#newyear-close").addEventListener("click", closeNewYearCard);

  $$(".focus-grade-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      focusGrade = Number(btn.dataset.focusGrade);
      renderFocusSelect();
    });
  });
}

function buildRoundButtons(grade) {
  const config = GRADE_CONFIG[grade];
  if (!config) return;

  $("#sangsi-grid").innerHTML = "";
  $("#jeonggi-grid").innerHTML = "";
  for (let i = 1; i <= config.sangsiCount; i++) {
    $("#sangsi-grid").appendChild(createRoundBtn(grade, "sangsi", i));
  }
  for (let i = 1; i <= config.jeonggiCount; i++) {
    $("#jeonggi-grid").appendChild(createRoundBtn(grade, "jeonggi", i));
  }
}

function createRoundBtn(grade, type, num) {
  const hasData = isRoundAvailable(grade, type, num);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.dataset.grade = String(grade);
  btn.dataset.type = type;
  btn.dataset.num = String(num);

  if (!hasData) {
    btn.className = "round-btn disabled";
    btn.disabled = true;
    btn.innerHTML = `<span class="round-num">${num}회</span><span class="round-soon">준비 중</span>`;
    return btn;
  }

  const unlocked = isRoundUnlocked(type, num);
  btn.className = `round-btn${unlocked ? "" : " locked"}`;
  btn.innerHTML = unlocked
    ? `<span class="round-num">${num}회</span>`
    : `<span class="round-lock" aria-hidden="true">🔒</span><span class="round-num">${num}회</span>`;
  btn.addEventListener("click", () => {
    if (unlocked) selectRound(grade, type, num);
    else showLockToast();
  });
  updateRoundStatus(btn);
  return btn;
}

/** 회차 버튼 아래에 최근 점수(없으면 "푸는 중")를 표시 */
function updateRoundStatus(btn) {
  btn.querySelector(".round-status")?.remove();
  if (btn.disabled || btn.classList.contains("locked")) return;

  const { type } = btn.dataset;
  const grade = Number(btn.dataset.grade);
  const num = Number(btn.dataset.num);
  const record = latestRoundRecord(grade, type, num);
  if (record) {
    btn.appendChild(makeEl("span", `round-status ${record.passed ? "pass" : "fail"}`, `✓ ${record.score}점`));
  } else if (Object.keys(loadProgressFor(grade, type, num)?.answers || {}).length > 0) {
    btn.appendChild(makeEl("span", "round-status", "푸는 중"));
  }
}

function selectRound(grade, type, num) {
  if (!isRoundUnlocked(type, num)) {
    showLockToast();
    return;
  }
  session.grade = grade;
  session.selectedRound = { grade, type, num };
  localStorage.setItem(LS.selectedRound, JSON.stringify({ grade, type, num }));
  $$(".round-btn").forEach((b) => b.classList.remove("selected"));
  const sel = document.querySelector(
    `.round-btn[data-grade="${grade}"][data-type="${type}"][data-num="${num}"]`
  );
  if (sel) sel.classList.add("selected");

  $("#mode-panel-title").textContent = `${gradeLabel(grade)} · ${roundLabel(type, num)}`;

  const progress = isRoundAvailable(grade, type, num) ? loadProgressFor(grade, type, num) : null;
  const hasProgress = progress?.answers && Object.keys(progress.answers).length > 0;

  $("#resume-banner").classList.toggle("hidden", !hasProgress);
  $("#btn-new-start").classList.toggle("hidden", !hasProgress);
  if (hasProgress) {
    $("#resume-text").textContent = `${progress.currentIndex + 1}번 문제부터 이어서 풀 수 있어요`;
  }
}

function modeLabel(mode) {
  const labels = {
    normal: "일반 풀이",
    exam: "시험 모드",
    random: "랜덤 풀이",
    wrongnote: "오답노트",
    frequent: "자주 틀리는 문제",
    bookmark: "북마크한 문제",
  };
  return labels[mode] || mode;
}

function getSessionRoundKey() {
  if (session.isWrongNote) return "wrongnote";
  if (session.mode === "random") return `random_${session.grade || currentGrade}_${session.randomPoolType}`;
  return getRoundKey(session.grade || session.selectedRound?.grade, session.roundType, session.roundNum);
}

async function startSession(mode, resume = false) {
  const { grade, type, num } = session.selectedRound || {};
  if (!isRoundAvailable(grade, type, num)) return;
  if (!isRoundUnlocked(type, num)) {
    showLockToast();
    return;
  }

  let questions;
  try {
    questions = await fetchRoundQuestions(grade, type, num);
  } catch {
    alert("문제를 불러오지 못했습니다.\n로컬 서버로 실행해 주세요.");
    return;
  }

  session.mode = mode;
  session.grade = grade;
  session.roundType = type;
  session.roundNum = num;
  session.isWrongNote = false;
  session.randomPoolType = null;
  session.answers = {};
  session.examStartedAt = null;
  session.examElapsedSec = null;
  session.questions = [...questions];

  if (resume && mode === "normal") {
    const saved = loadProgressFor(grade, type, num);
    if (saved) {
      session.answers = saved.answers || {};
      session.currentIndex = Math.min(saved.currentIndex || 0, session.questions.length - 1);
    } else {
      session.currentIndex = 0;
    }
  } else {
    session.currentIndex = 0;
    if (mode === "normal") clearProgress();
  }

  beginQuiz();
}

async function startRandomSession() {
  const grade = currentGrade || session.grade || "2";
  try {
    await ensureSangsiPoolLoaded(grade);
  } catch {
    alert("문제를 불러오지 못했습니다.\n로컬 서버로 실행해 주세요.");
    return;
  }

  const qs = buildRandomQuestions(grade, "sangsi");
  if (!qs || qs.length === 0) {
    alert("아직 준비된 문제가 없습니다.");
    return;
  }

  session.mode = "random";
  session.grade = grade;
  session.randomPoolType = "sangsi";
  session.roundType = "sangsi";
  session.roundNum = null;
  session.isWrongNote = false;
  session.questions = qs;
  session.answers = {};
  session.currentIndex = 0;
  session.examStartedAt = null;
  session.examElapsedSec = null;

  beginQuiz();
}

function startWrongNoteSession() {
  const list = loadWrongNote();
  if (list.length === 0) {
    showWrongNoteEmpty();
    return;
  }

  session.mode = "wrongnote";
  session.isWrongNote = true;
  session.questions = list;
  session.answers = {};
  session.currentIndex = 0;
  session.examStartedAt = null;
  session.examElapsedSec = null;

  beginQuiz();
}

function beginQuiz() {
  stopTimer();

  if (session.mode === "exam") {
    session.examStartedAt = Date.now();
    startExamTimer();
  }

  let label = "";
  if (session.isWrongNote) {
    label = `오답노트 · ${session.questions.length}문제`;
  } else if (session.mode === "random") {
    label = `${gradeLabel(session.grade || currentGrade)} 상시 전체 랜덤 · ${session.questions.length}문제`;
  } else if (session.mode === "ai") {
    label = AI_SET_TITLE;
  } else if (["frequent", "bookmark"].includes(session.mode)) {
    label = `${gradeLabel(session.grade)} · ${modeLabel(session.mode)} · ${session.questions.length}문제`;
  } else if (session.mode === "focus") {
    label = `${gradeLabel(session.focusGrade)} · ${session.focusSubject}과목 ${SUBJECT_NAMES[session.focusSubject]} 집중공략 · ${session.questions.length}문제`;
  } else {
    label = `${gradeLabel(session.grade || currentGrade)} · ${roundLabel(session.roundType, session.roundNum)} · ${modeLabel(session.mode)}`;
  }

  $("#quiz-round-label").textContent = label;
  $("#exam-badge").classList.toggle("hidden", session.mode !== "exam");
  $("#exam-timer").classList.toggle("hidden", session.mode !== "exam");
  $("#btn-review-done").classList.toggle("hidden", !session.isWrongNote);
  document.body.classList.toggle("is-exam-quiz", session.mode === "exam");

  renderQuiz();
  showScreen("quiz");
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function startExamTimer() {
  const durationSec = getExamDurationSec(session.grade || currentGrade);
  let remaining = durationSec;
  const timerEl = $("#exam-timer");
  timerEl.textContent = formatTime(remaining);
  timerEl.classList.remove("warning");

  timerInterval = setInterval(() => {
    remaining--;
    timerEl.textContent = formatTime(Math.max(0, remaining));
    if (remaining <= 300) timerEl.classList.add("warning");
    if (remaining <= 0) {
      stopTimer();
      session.examElapsedSec = durationSec;
      finishQuiz(true);
    }
  }, 1000);
}

function renderQNav() {
  const nav = $("#q-nav");
  if (session.mode === "random") {
    nav.classList.add("hidden");
    return;
  }
  nav.classList.remove("hidden");
  nav.innerHTML = "";

  const isExam = session.mode === "exam";
  const bookmarks = new Set(loadBookmarks());

  session.questions.forEach((q, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "q-nav-btn";
    if (session.isWrongNote) {
      btn.textContent = q.roundNum ? `${q.roundNum}회·${q.id}` : String(idx + 1);
    } else if (["random", "focus", "frequent", "bookmark"].includes(session.mode)) {
      btn.textContent = String(idx + 1);
    } else {
      btn.textContent = String(q.id);
    }
    btn.dataset.index = String(idx);

    const ans = session.answers[answerKey(q)];
    if (ans?.answered) {
      if (isExam) btn.classList.add("answered-neutral");
      else btn.classList.add(ans.correct ? "correct" : "wrong");
    }
    if (idx === session.currentIndex) btn.classList.add("current");
    if (bookmarks.has(bookmarkUid(q))) btn.classList.add("bookmarked");

    btn.addEventListener("click", () => goToQuestion(idx));
    nav.appendChild(btn);
  });

  requestAnimationFrame(() => {
    nav.querySelector(".q-nav-btn.current")?.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: "smooth",
    });
  });
}

function goToQuestion(index) {
  session.currentIndex = index;
  renderQuiz();
}

function getCurrentQuestion() {
  return session.questions[session.currentIndex];
}

/** 일반/시험/랜덤/오답노트 공통 — 문제 본문 + 이미지 */
function renderQuestionBody(q) {
  $("#question-text").textContent = q.question;
  renderQuestionImage(q);
}

/** image 필드 — 문제 텍스트 아래·보기 위 (4가지 모드 공통) */
function renderQuestionImage(q) {
  const imgWrap = $("#question-image-wrap");

  if (q.image) {
    imgWrap.innerHTML = `<img src="${q.image}" alt="문제 ${q.id} 참고 이미지" class="question-img" onerror="this.style.display='none'">`;
    imgWrap.classList.remove("hidden");
    imgWrap.setAttribute("aria-hidden", "false");
  } else {
    imgWrap.innerHTML = "";
    imgWrap.classList.add("hidden");
    imgWrap.setAttribute("aria-hidden", "true");
  }
}

function hasOptionImages(q) {
  return (
    Array.isArray(q.option_images) &&
    q.option_images.length >= 4 &&
    q.option_images.every((src) => src != null && src !== "")
  );
}

function renderExplanationImage(q) {
  const imgWrap = $("#explanation-image-wrap");
  if (!imgWrap) return;

  if (q.explanation_image) {
    // 단일 문자열 또는 배열 모두 지원
    const srcs = Array.isArray(q.explanation_image) ? q.explanation_image : [q.explanation_image];
    imgWrap.innerHTML = srcs
      .map((src, i) => `<img src="${src}" alt="문제 ${q.id} 해설 참고 이미지${srcs.length > 1 ? ` (${i+1})` : ''}" class="question-img" onerror="this.style.display='none'">`)
      .join("");
    imgWrap.classList.remove("hidden");
    imgWrap.setAttribute("aria-hidden", "false");
  } else {
    imgWrap.innerHTML = "";
    imgWrap.classList.add("hidden");
    imgWrap.setAttribute("aria-hidden", "true");
  }
}

/** 보기 렌더링 — option_images 시 이미지 보기 (4가지 모드 공통) */
function renderOptions(q, answered, ans, isExam) {
  const optionsEl = $("#options");
  optionsEl.innerHTML = "";
  const useImages = hasOptionImages(q);
  optionsEl.classList.toggle("options-image-grid", useImages);
  optionsEl.classList.toggle("options-image-compact", useImages && q.option_images_compact);
  optionsEl.classList.toggle("options-image-wide", useImages && q.option_images_wide);

  q.options.forEach((opt, i) => {
    const choice = i + 1;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `option-btn${useImages ? " option-btn-image" : ""}`;
    btn.dataset.index = String(choice);

    if (useImages) {
      btn.innerHTML = `<span class="option-label">${OPTION_LABELS[i]}</span><img src="${q.option_images[i]}" alt="보기 ${OPTION_LABELS[i]}" class="option-img" onerror="this.style.display='none'">`;
    } else {
      btn.textContent = opt;
    }

    if (answered && !isExam) {
      btn.disabled = true;
      if (choice === ans.choice) btn.classList.add("selected");
      if (choice === q.answer) btn.classList.add("correct");
      else if (choice === ans.choice && !ans.correct) btn.classList.add("wrong");
    } else {
      if (answered && isExam && choice === ans.choice) {
        btn.classList.add("selected-exam");
      }
      btn.addEventListener("click", () => selectOption(choice));
    }
    optionsEl.appendChild(btn);
  });
}

function getQuestionTitle(q, idx, total) {
  if (session.isWrongNote) {
    return q.roundNum ? `[${q.roundNum}회] ${q.id}번` : `오답 ${idx + 1} / ${total}`;
  }
  if (["random", "focus", "frequent", "bookmark"].includes(session.mode)) return `문제 ${idx + 1}`;
  return `문제 ${q.id}`;
}

/** 합격포인트 표시 여부 (2급 정기는 과목명 라벨뿐이라 숨김) */
function shouldShowPoint(q) {
  const grade = q.grade ?? session.grade ?? session.selectedRound?.grade;
  const roundType = q.roundType || session.roundType;
  const hidePoint = grade === 2 && roundType === "jeonggi";
  return !hidePoint && q.point != null && String(q.point).trim() !== "";
}

function renderQuiz() {
  const q = getCurrentQuestion();
  const idx = session.currentIndex;
  const total = session.questions.length;
  const isExam = session.mode === "exam";
  const ans = session.answers[answerKey(q)];

  $("#q-number").textContent = getQuestionTitle(q, idx, total);
  $("#subject-tag").textContent = `${getSubject(q.id)}과목`;
  renderBookmarkButton(loadBookmarks().includes(bookmarkUid(q)));

  // 출처: 집중공략은 항상, 오답노트는 출처가 저장된 문항(집중공략·AI에서 온 것)만
  const srcEl = $("#q-source");
  const src =
    ["focus", "frequent", "bookmark"].includes(session.mode) || (session.isWrongNote && q.sourceLabel)
      ? sourceLabelOf(q)
      : "";
  srcEl.textContent = src ? `출처 · ${src}` : "";
  srcEl.classList.toggle("hidden", !src);

  renderQuestionBody(q);

  renderQNav();

  const answered = !!ans?.answered;
  renderOptions(q, answered, ans, isExam);

  const feedbackArea = $("#feedback-area");
  const explainBtn = $("#btn-explain");
  const explainPanel = $("#explain-panel");
  const pointBlock = $("#point-block");

  // 해설을 화면에 노출할 수 있는 상태인지 (답을 고른 뒤 또는 오답노트 복습)
  const autoExplain =
    session.isWrongNote ||
    (answered && !isExam && ["normal", "random", "ai", "focus", "frequent", "bookmark"].includes(session.mode));

  // 정답/해설 내용은 노출 가능한 상태일 때만 DOM에 채운다 (문제 전환 시 사전 노출 방지)
  if (autoExplain) {
    $("#explanation-text").textContent = q.explanation;
    renderExplanationImage(q);
    const showPoint = shouldShowPoint(q);
    if (pointBlock) pointBlock.classList.toggle("hidden", !showPoint);
    if (showPoint) $("#point-text").textContent = q.point;

    feedbackArea.classList.remove("hidden");
    explainPanel.classList.remove("hidden");
    explainBtn.classList.add("hidden");
  } else {
    // 아직 답을 고르지 않음 → 해설/정답 흔적을 모두 비우고 감춘다
    $("#explanation-text").textContent = "";
    renderExplanationImage({});
    $("#point-text").textContent = "";
    if (pointBlock) pointBlock.classList.add("hidden");

    feedbackArea.classList.add("hidden");
    explainPanel.classList.add("hidden");
    explainBtn.classList.remove("hidden");
    explainBtn.disabled = true;
    explainBtn.textContent = "📖 해설 보기";
  }

  $("#btn-prev").disabled = idx === 0;
  $("#btn-next").disabled = idx >= total - 1;
  $("#btn-finish").classList.toggle("hidden", session.isWrongNote);
  $(".quiz-actions").classList.toggle("quiz-actions-two", session.isWrongNote);

  saveProgress();
}

function selectOption(choice) {
  const q = getCurrentQuestion();
  if (session.answers[answerKey(q)]?.answered && session.mode !== "exam") return;

  const isCorrect = choice === q.answer;
  session.answers[answerKey(q)] = {
    choice,
    correct: isCorrect,
    answered: true,
    subject: getSubject(q.id),
  };

  // 시험 모드는 제출 전까지 답을 바꿀 수 있어 finishQuiz에서 센다
  if (session.mode !== "exam") {
    if (!isCorrect) changeWrongCount(q, 1);
    else if (session.mode === "frequent") changeWrongCount(q, -1);
  }

  if (!isCorrect && !session.isWrongNote && session.mode !== "exam") {
    const roundKey = q.roundKey || getSessionRoundKey();
    addToWrongNote(q, roundKey);
  }

  if (session.mode === "normal" && !session.isWrongNote) saveProgress();

  if (session.mode === "exam") {
    renderQuiz();
    return;
  }

  if (isCorrect) playCorrectSound();
  else playWrongSound();
  showAnswerModal(isCorrect, q);
}

function showAnswerModal(isCorrect, q) {
  const overlay = $("#modal-overlay");
  const box = $("#modal-box");
  box.classList.remove("correct-theme", "wrong-theme");
  box.classList.add(isCorrect ? "correct-theme" : "wrong-theme");
  $("#modal-icon").textContent = isCorrect ? "🎉" : "💡";
  $("#modal-title").textContent = isCorrect ? "정답입니다!" : "오답입니다";
  const correctText = hasOptionImages(q)
    ? `${OPTION_LABELS[q.answer - 1]}번`
    : q.options[q.answer - 1];
  $("#modal-desc").textContent = isCorrect
    ? "잘 하셨어요! 해설을 확인해 보세요."
    : `정답은 ${correctText}입니다.`;
  overlay.classList.remove("hidden");

  const onConfirm = () => {
    overlay.classList.add("hidden");
    $("#modal-confirm").removeEventListener("click", onConfirm);
    renderQuiz();
  };
  $("#modal-confirm").addEventListener("click", onConfirm);
}

function showSubmitConfirm() {
  const overlay = $("#confirm-overlay");
  overlay.classList.remove("hidden");

  const onOk = () => {
    cleanupConfirm();
    finishQuiz(false);
  };
  const onCancel = () => cleanupConfirm();

  function cleanupConfirm() {
    overlay.classList.add("hidden");
    $("#confirm-ok").removeEventListener("click", onOk);
    $("#confirm-cancel").removeEventListener("click", onCancel);
  }

  $("#confirm-ok").addEventListener("click", onOk);
  $("#confirm-cancel").addEventListener("click", onCancel);
}

function nextQuestion() {
  if (session.currentIndex < session.questions.length - 1) {
    session.currentIndex++;
    renderQuiz();
  }
}

function prevQuestion() {
  if (session.currentIndex > 0) {
    session.currentIndex--;
    renderQuiz();
  }
}

function markReviewDone() {
  const q = getCurrentQuestion();
  if (!q.uid) return;

  removeFromWrongNote(q.uid);
  session.questions = loadWrongNote();

  if (session.questions.length === 0) {
    stopTimer();
    showWrongNoteEmpty();
    return;
  }

  if (session.currentIndex >= session.questions.length) {
    session.currentIndex = session.questions.length - 1;
  }
  renderQuiz();
}

function finishQuiz(timeUp = false) {
  stopTimer();

  if (session.mode === "exam" && session.examStartedAt) {
    const durationSec = getExamDurationSec(session.grade || currentGrade);
    session.examElapsedSec = timeUp
      ? durationSec
      : Math.floor((Date.now() - session.examStartedAt) / 1000);
  }

  if (session.mode === "normal" && !session.isWrongNote) clearProgress();

  if (session.mode === "exam") {
    session.questions.forEach((q) => {
      const a = session.answers[answerKey(q)];
      if (a?.answered && !a.correct) changeWrongCount(q, 1);
    });
  }

  showResult();
}

function showResult() {
  showScreen("result");

  const result = isSimpleMode() ? renderSimpleResult() : renderGradedResult();
  saveScoreRecord(result);
  renderResultReview();
  renderFeedbackCard(result.passed);
  maybeRequestReview(result.passed);
}

/** AI 20제 · 집중공략 결과: 과목 구분 없이 맞은 개수와 점수만 표시 */
function renderSimpleResult() {
  const total = session.questions.length;
  const correct = session.questions.filter((q) => session.answers[answerKey(q)]?.correct).length;
  const score = total ? Math.round((correct / total) * 100) : 0;

  $("#result-score").textContent = String(score);
  $("#result-subjects").innerHTML = `<span class="result-subject">${total}문제 중 <strong>${correct}</strong>개 정답</span>`;

  const pf = $("#result-passfail");
  pf.textContent = "";
  pf.className = "result-passfail hidden";
  $("#result-fail-reason").classList.add("hidden");
  $("#result-criteria").classList.add("hidden");
  $("#result-time").classList.add("hidden");
  $("#btn-save-wrongnote").classList.add("hidden");
  $("#btn-focus-again").classList.toggle("hidden", session.mode !== "focus");

  if (!isNativeApp()) {
    const headEl = $("#result-promo-headline");
    if (headEl) headEl.innerHTML = "개념이 헷갈린다면<br>강의로 한 번에 정리하세요";
    updatePassCountDisplay();
  }

  return { score, passed: score >= 60 };
}

/** 일반·시험·랜덤 결과: 과목별 점수와 합격 판정 */
function renderGradedResult() {
  $("#result-criteria").classList.remove("hidden");
  $("#btn-focus-again").classList.add("hidden");

  const grade = session.grade || session.selectedRound?.grade || 2;
  $("#result-criteria-heading").textContent = `컴활 ${grade}급 합격 기준`;
  $("#result-criteria-subjects").textContent =
    grade === 1
      ? "1과목, 2과목, 3과목 각각 40점 이상"
      : "1과목, 2과목 각각 40점 이상";

  const sc = calcScores(session.questions, session.answers);
  const scoreText = Number.isInteger(sc.totalScore)
    ? sc.totalScore
    : sc.totalScore.toFixed(1).replace(/\.0$/, "");

  $("#result-score").textContent = scoreText;

  // 과목별 점수 (1급 3개 / 2급 2개) + 과락 표시
  const subjectsEl = $("#result-subjects");
  if (subjectsEl) {
    subjectsEl.innerHTML = sc.subjectScores
      .map((v, i) => {
        const failed = sc.failedSubjects.includes(i + 1);
        return `<span class="result-subject${failed ? " failed" : ""}">${i + 1}과목 <strong>${v}</strong>점${failed ? " · 과락" : ""}</span>`;
      })
      .join("");
  }

  if (session.mode === "exam" || session.mode === "normal" || session.mode === "random") {
    renderPassFailResult(sc);
  } else {
    $("#result-passfail").textContent = sc.passed ? "합격" : "불합격";
    $("#result-passfail").className = `result-passfail ${sc.passed ? "pass" : "fail"}`;
  }

  // 불합격 사유(과락 과목 / 평균 미달) 안내
  const failReasonEl = $("#result-fail-reason");
  if (failReasonEl) {
    if (sc.passed) {
      failReasonEl.classList.add("hidden");
      failReasonEl.textContent = "";
    } else {
      const reasons = [];
      if (sc.failedSubjects.length) {
        reasons.push(`${sc.failedSubjects.map((s) => `${s}과목`).join(", ")} 과락(40점 미만)`);
      }
      if (sc.totalScore < 60) reasons.push("평균 60점 미만");
      failReasonEl.textContent = reasons.length ? `불합격 사유: ${reasons.join(" · ")}` : "";
      failReasonEl.classList.toggle("hidden", reasons.length === 0);
    }
  }

  const timeEl = $("#result-time");
  if (session.mode === "exam" && session.examElapsedSec != null) {
    timeEl.textContent = `시험 소요 시간: ${formatDuration(session.examElapsedSec)}`;
    timeEl.classList.remove("hidden");
  } else {
    timeEl.classList.add("hidden");
  }

  const examWrongCount = session.questions.filter((q) => {
    const a = session.answers[answerKey(q)];
    return a?.answered && !a.correct;
  }).length;
  $("#btn-save-wrongnote").classList.toggle(
    "hidden",
    session.mode !== "exam" || examWrongCount === 0
  );

  if (!isNativeApp()) {
    updateResultPromoHeadline(sc.passed);
    updatePassCountDisplay();
  }

  return { score: sc.totalScore, passed: sc.passed, subjectScores: sc.subjectScores };
}

/* ───────── 결과 화면: 틀린 문제 정답·해설 (시험 모드 · 집중공략 · AI 20제) ───────── */

function makeEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function makeReviewImg(src, className = "question-img") {
  const img = document.createElement("img");
  img.src = src;
  img.alt = "참고 이미지";
  img.className = className;
  img.loading = "lazy";
  img.onerror = () => {
    img.style.display = "none";
  };
  return img;
}

/** 맞히지 못한 문항(오답 + 미응답) */
function getReviewTargets() {
  if (!["exam", "focus", "ai"].includes(session.mode)) return [];
  return session.questions
    .map((q, idx) => ({ q, idx, a: session.answers[answerKey(q)] }))
    .filter(({ a }) => !(a?.answered && a.correct));
}

function buildReviewItem({ q, idx, a }) {
  const item = makeEl("details", "review-item");
  const summary = makeEl("summary", "review-summary");
  summary.appendChild(makeEl("span", "review-no", session.mode === "focus" ? `문제 ${idx + 1}` : `문제 ${q.id}`));
  summary.appendChild(
    makeEl("span", `review-state${a?.answered ? "" : " unanswered"}`, a?.answered ? "오답" : "미응답")
  );
  summary.appendChild(makeEl("span", "review-q", String(q.question).split("\n")[0]));
  item.appendChild(summary);

  const body = makeEl("div", "review-body");
  const src = session.mode === "focus" ? sourceLabelOf(q) : "";
  if (src) body.appendChild(makeEl("p", "review-source", `출처 · ${src}`));
  body.appendChild(makeEl("p", "review-question", q.question));
  if (q.image) body.appendChild(makeReviewImg(q.image));

  const useImages = hasOptionImages(q);
  const opts = makeEl("ul", "review-options");
  q.options.forEach((opt, i) => {
    const choice = i + 1;
    const isAnswer = choice === q.answer;
    const isMine = !!a?.answered && choice === a.choice;
    const li = makeEl("li", `review-option${isAnswer ? " correct" : isMine ? " wrong" : ""}`);
    if (useImages) {
      li.appendChild(makeEl("span", "review-option-label", OPTION_LABELS[i]));
      li.appendChild(makeReviewImg(q.option_images[i], "review-option-img"));
    } else {
      li.appendChild(makeEl("span", "review-option-text", opt));
    }
    if (isAnswer) li.appendChild(makeEl("span", "review-mark", "정답"));
    else if (isMine) li.appendChild(makeEl("span", "review-mark", "내 답"));
    opts.appendChild(li);
  });
  body.appendChild(opts);

  const explain = makeEl("div", "review-explain");
  explain.appendChild(makeEl("h4", null, "지우쌤 해설"));
  explain.appendChild(makeEl("p", null, q.explanation || ""));
  if (q.explanation_image) {
    const srcs = Array.isArray(q.explanation_image) ? q.explanation_image : [q.explanation_image];
    srcs.forEach((s) => explain.appendChild(makeReviewImg(s)));
  }
  body.appendChild(explain);

  if (shouldShowPoint(q)) {
    const point = makeEl("div", "review-explain");
    point.appendChild(makeEl("h4", null, "합격포인트"));
    point.appendChild(makeEl("p", null, q.point));
    body.appendChild(point);
  }

  item.appendChild(body);
  return item;
}

function setReviewListOpen(open) {
  $("#result-review").classList.toggle("open", open);
  $("#result-review-list").classList.toggle("hidden", !open);
  $("#btn-review-toggle").setAttribute("aria-expanded", open ? "true" : "false");
}

function renderResultReview() {
  const wrap = $("#result-review");
  const list = $("#result-review-list");
  const targets = getReviewTargets();

  list.innerHTML = "";
  setReviewListOpen(false);
  wrap.classList.toggle("hidden", targets.length === 0);
  if (targets.length === 0) return;

  $("#result-review-title").textContent = `틀린 문제 ${targets.length}개 정답·해설 보기`;
  targets.forEach((t) => list.appendChild(buildReviewItem(t)));
}

/* ───────── 앱 평가 · 오류 제보 ───────── */

function getStoreReviewLink() {
  if (!isNativeApp()) return null;
  return STORE_REVIEW_LINKS[window.Capacitor?.getPlatform?.()] || null;
}

function openStoreReview() {
  const url = getStoreReviewLink();
  if (!url) return;
  // 안드로이드 market:// 는 웹뷰 이동으로 넘겨야 Play 스토어 앱이 열림
  if (url.startsWith("market://")) window.location.href = url;
  else window.open(url, "_blank");
}

function handleFeedbackAction(action) {
  if (action === "rate") openStoreReview();
  else if (action === "report") openExternalLink("cafe");
}

function renderFeedbackCard(good) {
  $("#result-feedback-text").textContent = good
    ? "합격선 넘었어요. 이 페이스 그대로 가면 됩니다 👍"
    : "아깝다! 틀린 문제만 다시 돌리면 금방 올라가요 💪";
}

function initFeedbackLinks() {
  const canRate = !!getStoreReviewLink();
  $$("[data-feedback-action]").forEach((btn) => {
    if (btn.dataset.feedbackAction === "rate") btn.classList.toggle("hidden", !canRate);
    btn.addEventListener("click", () => handleFeedbackAction(btn.dataset.feedbackAction));
  });
}

/**
 * 기본 별점 창(iOS·안드로이드) — 합격선을 넘은 결과 화면에서만 요청.
 * 실제로 뜰지는 스토어가 정하고(횟수 제한), 떴는지·별점을 줬는지는 앱에 알려주지 않음.
 * 스토어 규정상 직접 만든 리뷰 팝업이나 "앱이 마음에 드나요?" 같은 질문을 앞에 붙이면 안 됨.
 */
const REVIEW_REQUEST_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000;
const REVIEW_REQUEST_DELAY_MS = 800;
let reviewRequestTimer = null;

function maybeRequestReview(good) {
  clearTimeout(reviewRequestTimer);
  if (!good || !isNativeApp()) return;

  const elapsed = Date.now() - Number(localStorage.getItem(LS.reviewRequestedAt));
  if (elapsed >= 0 && elapsed < REVIEW_REQUEST_INTERVAL_MS) return;

  reviewRequestTimer = setTimeout(async () => {
    if (!screens.result.classList.contains("active")) return;
    try {
      await window.ComhwalNative.requestReview();
      localStorage.setItem(LS.reviewRequestedAt, String(Date.now()));
    } catch (_) {
      /* 오프라인 등으로 실패하면 다음 합격 때 다시 요청 */
    }
  }, REVIEW_REQUEST_DELAY_MS);
}

function saveExamWrongToNoteAndGo() {
  session.questions.forEach((q) => {
    const a = session.answers[answerKey(q)];
    if (a?.answered && !a.correct) {
      const grade = q.grade || session.grade || session.selectedRound?.grade;
      const roundKey = q.roundKey || getRoundKey(grade, session.roundType, session.roundNum);
      addToWrongNote(q, roundKey);
    }
  });
  startWrongNoteSession();
}

async function handleModeClick(mode) {
  getAudioContext();

  if (mode === "random") {
    await startRandomSession();
    return;
  }

  if (mode === "wrongnote") {
    startWrongNoteSession();
    return;
  }

  if (mode === "frequent") {
    await startFrequentSession();
    return;
  }

  if (mode === "bookmark") {
    await startBookmarkSession();
    return;
  }

  const { grade, type, num } = session.selectedRound || {};
  if (!grade || !isRoundAvailable(grade, type, num)) {
    alert("회차를 먼저 선택해 주세요.");
    return;
  }

  await startSession(mode, false);
}

function sanitizeAccessCode(value) {
  return String(value).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}

function bindCodeInputMask() {
  const input = $("#code-input");

  input.addEventListener("input", () => {
    const cleaned = sanitizeAccessCode(input.value);
    if (input.value !== cleaned) input.value = cleaned;
  });

  input.addEventListener("paste", (e) => {
    e.preventDefault();
    const pasted = (e.clipboardData || window.clipboardData).getData("text");
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const merged = input.value.slice(0, start) + pasted + input.value.slice(end);
    input.value = sanitizeAccessCode(merged);
    input.setSelectionRange(input.value.length, input.value.length);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      submitAccessCode();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const allowed = ["Backspace", "Delete", "Tab", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (allowed.includes(e.key)) return;
    if (/^[a-zA-Z0-9]$/.test(e.key)) return;
    e.preventDefault();
  });
}

function openCodeModal() {
  if (isPro()) return;
  $("#code-input").value = "";
  $("#code-error").classList.add("hidden");
  $("#code-modal-overlay").classList.remove("hidden");
  $("#code-input").focus();
}

function closeCodeModal() {
  $("#code-modal-overlay").classList.add("hidden");
}

function submitAccessCode() {
  const val = sanitizeAccessCode($("#code-input").value);
  if (validateAccessCode(val)) {
    unlockPro();
    $("#code-error").classList.add("hidden");
    closeCodeModal();
    updateAccessUI();
  } else {
    $("#code-error").classList.remove("hidden");
  }
}

function initAccessCode() {
  bindCodeInputMask();
  $("#btn-access-code").addEventListener("click", () => {
    if (isPro()) return;
    openCodeModal();
  });
  $("#code-submit").addEventListener("click", submitAccessCode);
  $("#code-cancel").addEventListener("click", closeCodeModal);
  $("#code-modal-overlay").addEventListener("click", (e) => {
    if (e.target === $("#code-modal-overlay")) closeCodeModal();
  });
}

function initSettings() {
  $("#btn-settings").addEventListener("click", () => {
    $("#settings-panel").classList.remove("hidden");
    $("#settings-backdrop").classList.remove("hidden");
  });
  $("#btn-settings-close").addEventListener("click", closeSettings);
  $("#settings-backdrop").addEventListener("click", closeSettings);
  $$(".font-size-btn[data-size]").forEach((btn) => {
    btn.addEventListener("click", () => applyFontSize(btn.dataset.size));
  });
}

function closeSettings() {
  $("#settings-panel").classList.add("hidden");
  $("#settings-backdrop").classList.add("hidden");
}

function initPatchnotes() {
  const card = $("#patchnotes-card");
  const toggle = $("#patchnotes-toggle");
  if (!card || !toggle) return;

  toggle.addEventListener("click", () => {
    const open = card.classList.toggle("open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
}

function initMenu() {
  $$(".grade-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const grade = Number(btn.dataset.grade);
      if (!hasAnyRoundAvailable(grade)) {
        showComingSoonToast();
        return;
      }
      selectGrade(grade);
    });
  });

  $("#btn-back-grade").addEventListener("click", () => {
    showGradeSelectView();
  });

  $$(".btn-mode").forEach((btn) => {
    btn.addEventListener("click", () => handleModeClick(btn.dataset.mode));
  });

  $("#btn-resume").addEventListener("click", async () => {
    if (!session.selectedRound) return;
    getAudioContext();
    await startSession("normal", true);
  });

  $("#btn-new-start").addEventListener("click", async () => {
    if (!session.selectedRound) return;
    const { grade, type, num } = session.selectedRound;
    localStorage.removeItem(getProgressKey(grade, type, num));
    selectRound(grade, type, num);
    getAudioContext();
    await startSession("normal", false);
  });

  $("#btn-empty-back").addEventListener("click", () => {
    showGradeSelectView();
    showScreen("menu");
  });
}

function initQuiz() {
  $("#btn-next").addEventListener("click", nextQuestion);
  $("#btn-prev").addEventListener("click", prevQuestion);
  $("#btn-finish").addEventListener("click", showSubmitConfirm);
  $("#btn-review-done").addEventListener("click", markReviewDone);
  $("#btn-bookmark").addEventListener("click", toggleBookmark);

  $("#btn-back-menu").addEventListener("click", () => {
    if (confirm("풀이를 중단하고 메인으로 돌아갈까요?")) {
      stopTimer();
      saveProgress();
      returnToMenuView();
      showScreen("menu");
    }
  });

  $("#btn-explain").addEventListener("click", () => {
    if (session.mode === "exam") return;
    const panel = $("#explain-panel");
    const btn = $("#btn-explain");
    const open = !panel.classList.contains("hidden");
    panel.classList.toggle("hidden", open);
    btn.textContent = open ? "📖 해설 보기" : "📖 해설 닫기";
  });
}

function initResult() {
  $("#btn-menu").addEventListener("click", () => {
    showGradeSelectView();
    showScreen("menu");
  });

  $("#btn-save-wrongnote").addEventListener("click", saveExamWrongToNoteAndGo);

  $("#btn-focus-again").addEventListener("click", async () => {
    if (!session.focusGrade || !session.focusSubject) return;
    await startFocusSession(session.focusGrade, session.focusSubject);
  });

  $("#btn-review-toggle").addEventListener("click", () => {
    setReviewListOpen($("#result-review-list").classList.contains("hidden"));
  });
}

async function init() {
  loadFontSize();
  initTheme();
  initSettings();
  initAccessCode();
  initMenu();
  initPatchnotes();
  initQuiz();
  initResult();
  initExtraMenu();

  updateAccessUI();
  initPlatformPromo();
  initChannelLinks();
  initFeedbackLinks();
  initNotifications();
  showScreen("menu");
  showGradeSelectView();
  maybeShowNewYearCard();
}

function isOverlayVisible(sel) {
  const el = $(sel);
  return el && !el.classList.contains("hidden");
}

window.handleAppBackButton = function handleAppBackButton() {
  if (isOverlayVisible("#newyear-overlay")) {
    closeNewYearCard();
    return true;
  }
  if (isOverlayVisible("#code-modal-overlay")) {
    closeCodeModal();
    return true;
  }
  if (isOverlayVisible("#confirm-overlay")) {
    $("#confirm-overlay").classList.add("hidden");
    return true;
  }
  if (isOverlayVisible("#modal-overlay")) {
    $("#modal-overlay").classList.add("hidden");
    return true;
  }
  if (!$("#settings-panel").classList.contains("hidden")) {
    closeSettings();
    return true;
  }

  if (screens.quiz.classList.contains("active")) {
    stopTimer();
    saveProgress();
    returnToMenuView();
    showScreen("menu");
    return true;
  }
  if (screens.result.classList.contains("active")) {
    returnToMenuView();
    showScreen("menu");
    return true;
  }
  if (screens.wrongnoteEmpty.classList.contains("active")) {
    showGradeSelectView();
    showScreen("menu");
    return true;
  }
  if (
    screens.menu.classList.contains("active") &&
    $("#grade-select-view").classList.contains("hidden")
  ) {
    showGradeSelectView();
    return true;
  }
  return false;
};

function openExternalLink(key) {
  const url = LINKS[key];
  if (!url) return;
  if (window.ComhwalNative?.openExternal) {
    window.ComhwalNative.openExternal(url);
  } else {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

function initChannelLinks() {
  $$("[data-channel-link]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      openExternalLink(btn.dataset.channelLink);
    });
  });
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function initNotifications() {
  const section = $("#notif-settings-section");
  const keys = window.ComhwalNative?.NOTIF_KEYS;
  if (!section || !keys) return;

  if (!window.ComhwalNative?.isNative?.()) {
    section.classList.add("hidden");
    return;
  }

  const dailyToggle = $("#notif-daily-enabled");
  const wrongToggle = $("#notif-wrong-enabled");
  const dailyTime = $("#notif-daily-time");
  const wrongTime = $("#notif-wrong-time");

  dailyToggle.checked = localStorage.getItem(keys.dailyEnabled) === "1";
  wrongToggle.checked = localStorage.getItem(keys.wrongEnabled) === "1";

  const loadTime = (hourKey, minuteKey, defaultHour) => {
    const hour = Number(localStorage.getItem(hourKey));
    const minute = Number(localStorage.getItem(minuteKey));
    const h = Number.isFinite(hour) ? hour : defaultHour;
    const m = Number.isFinite(minute) ? minute : 0;
    return `${pad2(h)}:${pad2(m)}`;
  };

  dailyTime.value = loadTime(keys.dailyHour, keys.dailyMinute, 19);
  wrongTime.value = loadTime(keys.wrongHour, keys.wrongMinute, 20);

  const saveTime = (input, hourKey, minuteKey) => {
    const [h, m] = input.value.split(":").map(Number);
    localStorage.setItem(hourKey, String(h));
    localStorage.setItem(minuteKey, String(m));
    mirrorStorageKey(hourKey, String(h));
    mirrorStorageKey(minuteKey, String(m));
  };

  const persistAndSchedule = async () => {
    if (window.ComhwalNative?.applyNotificationSchedule) {
      await window.ComhwalNative.applyNotificationSchedule();
    }
  };

  const onDailyToggle = async () => {
    const on = dailyToggle.checked;
    localStorage.setItem(keys.dailyEnabled, on ? "1" : "0");
    mirrorStorageKey(keys.dailyEnabled, on ? "1" : "0");
    if (on && window.ComhwalNative?.requestNotificationPermission) {
      await window.ComhwalNative.requestNotificationPermission();
    }
    await persistAndSchedule();
  };

  const onWrongToggle = async () => {
    const on = wrongToggle.checked;
    localStorage.setItem(keys.wrongEnabled, on ? "1" : "0");
    mirrorStorageKey(keys.wrongEnabled, on ? "1" : "0");
    if (on && window.ComhwalNative?.requestNotificationPermission) {
      await window.ComhwalNative.requestNotificationPermission();
    }
    await persistAndSchedule();
  };

  dailyToggle.addEventListener("change", onDailyToggle);
  wrongToggle.addEventListener("change", onWrongToggle);
  dailyTime.addEventListener("change", async () => {
    saveTime(dailyTime, keys.dailyHour, keys.dailyMinute);
    await persistAndSchedule();
  });
  wrongTime.addEventListener("change", async () => {
    saveTime(wrongTime, keys.wrongHour, keys.wrongMinute);
    await persistAndSchedule();
  });

  persistAndSchedule();
}

(async function bootstrap() {
  if (window.ComhwalNative?.ready) {
    await window.ComhwalNative.ready();
  }
  await init();
})();
