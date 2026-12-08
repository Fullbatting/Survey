"use strict";

const app = document.getElementById("app");
const headerActions = document.getElementById("header-actions");
let share = { baseUrl: location.origin, localOnly: false };
let editor = null;
let results = null;

const fmtDate = (v) => v ? new Date(v).toLocaleString("ko-KR", { dateStyle:"medium", timeStyle:"short" }) : "-";
const fmtShort = (v) => v ? new Date(v).toLocaleString("ko-KR", { month:"long", day:"numeric", hour:"2-digit", minute:"2-digit", hour12:false }) : "-";
const fmtDay = (v) => new Date(v).toLocaleDateString("ko-KR", { month:"long", day:"numeric" });
const statusLabel = (s) => ({ draft:"작성 중", published:"게시 중", closed:"종료" }[s] || s);
const statusChip = (s) => `<span class="status ${esc(s)}">${statusLabel(s)}</span>`;
const getSlug = () => location.pathname.match(/^\/f\/([a-f0-9]+)$/)?.[1] || null;
const getResultsId = () => location.pathname.match(/^\/results\/([a-f0-9-]+)$/)?.[1] || null;
const getEditId = () => location.pathname.match(/^\/edit\/([a-f0-9-]+)$/)?.[1] || null;
const getPrintId = () => location.pathname.match(/^\/print\/([a-f0-9-]+)$/)?.[1] || null;
// crypto.randomUUID needs a secure context; LAN access over http is not one.
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
const clone = (v) => JSON.parse(JSON.stringify(v));
const isEmpty = (v) => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const answerText = (v) => Array.isArray(v) ? v.join(", ") : String(v ?? "");
const formLink = (slug) => `${share.baseUrl}/f/${slug}`;
const offlineLink = (form) => `${share.baseUrl}/offline.html#${encodeOfflineSurvey(form)}`;
const TYPE_LABELS = { text:"단답형", textarea:"장문형", radio:"객관식", checkbox:"복수 선택", select:"드롭다운", rating:"점수형" };
const TYPE_OPTIONS = { text:"단답형", textarea:"장문형", radio:"객관식 (하나 선택)", checkbox:"복수 선택", select:"드롭다운", rating:"점수형 (1~5)" };
const PAGE_SIZE = 10;

const icon = (body, w = 2) => `<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  plus: icon('<path d="M12 5v14M5 12h14"/>', 2.4),
  copy: icon('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>'),
  download: icon('<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', 2.2),
  up: icon('<path d="M12 19V5M6 11l6-6 6 6"/>', 2.2),
  down: icon('<path d="M12 5v14M6 13l6 6 6-6"/>', 2.2),
  trash: icon('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  close: icon('<path d="M6 6l12 12M18 6L6 18"/>', 2.2),
  back: icon('<path d="M15 5l-7 7 7 7"/>', 2.2),
  next: icon('<path d="M9 5l7 7-7 7"/>', 2.2),
  link: icon('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  wifi: icon('<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r="1"/>'),
  search: icon('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>', 2.2),
  check: icon('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.6),
  info: icon('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/>'),
  print: icon('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>'),
  qr: icon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v7h-7"/>'),
  external: icon('<path d="M14 4h6v6M20 4l-8 8M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>', 2.2),
  phone: icon('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>', 2.2),
  chart: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', 2.2),
  grip: '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>'
};

async function api(url, method = "GET", body) {
  const res = await fetch(url, { method, credentials:"same-origin", headers:{ "Content-Type":"application/json" }, body:body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}
function toast(message) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div"); el.className = "toast"; el.textContent = message;
  document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
}
function setHeader(loggedIn) {
  headerActions.innerHTML = loggedIn ? `<div class="top-actions"><button class="btn secondary small-btn" id="home-btn">대시보드</button><button class="btn dark small-btn" id="logout-btn">로그아웃</button></div>` : "";
  document.getElementById("home-btn")?.addEventListener("click", () => navigate("/"));
  document.getElementById("logout-btn")?.addEventListener("click", async () => { await api("/api/logout", "POST", {}); navigate("/"); });
}
function navigate(path) {
  if (editor?.dirty && getEditId() && !confirm("저장하지 않은 변경사항이 있습니다. 이동할까요?")) return;
  history.pushState({}, "", path); render(); window.scrollTo(0,0);
}
window.addEventListener("popstate", render);
const BACK_LINK = `<a href="/" class="back-link" data-nav>${ICON.back}대시보드</a>`;
function bindBackLink() {
  app.querySelector("[data-nav]")?.addEventListener("click", e => { e.preventDefault(); navigate("/"); });
}
const onClickAll = (selector, handler) => app.querySelectorAll(selector).forEach(el => el.addEventListener("click", () => handler(el)));
const tabsHtml = (tabs, current) => `<div class="tabs" role="tablist">${tabs.map(([key, label]) => `<button role="tab" data-tab="${key}" aria-selected="${key === current}">${label}</button>`).join("")}</div>`;
const markTab = (tab) => app.querySelectorAll("[data-tab]").forEach(el => el.setAttribute("aria-selected", String(el.dataset.tab === tab)));

async function render() {
  closeModal();
  clearTimeout(kioskTimer);
  try {
    const slug = getSlug();
    if (slug) { setHeader(false); await renderPublic(slug); return; }
    const session = await api("/api/session");
    if (!session.adminAllowed) { setHeader(false); renderAdminBlocked(); return; }
    if (!session.authenticated) { setHeader(false); renderLogin(); return; }
    share = session.share || share;
    setHeader(true);
    if (location.pathname === "/demo") { await renderDemo(); return; }
    const resultsId = getResultsId();
    // The demo results window is for reading each patient's intake answers, so it opens on the responses tab.
    if (resultsId) { await renderResults(resultsId, window.name === "demo-results" ? { tab:"responses" } : {}); return; }
    const editId = getEditId();
    if (editId) { await renderEditor(editId); return; }
    const printId = getPrintId();
    if (printId) { await renderPrint(printId, new URLSearchParams(location.search).get("mode")); return; }
    await renderDashboard();
  } catch (err) {
    app.innerHTML = `<section class="card"><div class="error">${esc(err.message)}</div><button class="btn" id="retry">다시 시도</button></section>`;
    document.getElementById("retry")?.addEventListener("click", render);
  }
}

function renderLogin(error = "") {
  app.innerHTML = `<div class="login-wrap"><section class="card"><img class="brand-logo login-mark" src="/logo.svg" alt="" width="40" height="40"><h1>관리자 로그인</h1><p class="subhead">설문을 만들고 응답 결과를 관리하세요. 초기 계정은 실행 환경 설정에 따라 달라집니다.</p>${error ? `<div class="error">${esc(error)}</div>` : ""}<form id="login-form"><div class="field"><label for="username">아이디</label><input class="input" id="username" name="username" value="admin" autocomplete="username" required></div><div class="field"><label for="password">비밀번호</label><input class="input" id="password" name="password" type="password" autocomplete="current-password" required></div><button class="btn wide">로그인</button></form><p class="muted small login-note">처음 실행 시 README의 관리자 비밀번호 설정 안내를 확인하세요.</p></section></div>`;
  document.getElementById("login-form").addEventListener("submit", async e => {
    e.preventDefault(); const fd = new FormData(e.currentTarget);
    try { await api("/api/login", "POST", { username:fd.get("username"), password:fd.get("password") }); navigate("/"); }
    catch (err) { renderLogin(err.message); }
  });
}

function renderAdminBlocked() {
  app.innerHTML = `<div class="login-wrap"><section class="card"><img class="brand-logo login-mark" src="/logo.svg" alt="" width="40" height="40"><h1>서버 PC 전용 화면</h1><p class="subhead">설문 관리와 결과 확인은 설문 서버가 실행 중인 PC에서만 열 수 있습니다. 설문에 응답하려면 비치된 QR 코드를 스캔해 주세요.</p></section></div>`;
}

// ---------- QR / share ----------
function downloadQr(text, name) {
  const qr = makeQr(text), n = qr.getModuleCount(), cell = 10, margin = cell * 4;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n * cell + margin * 2;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = "#000";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
  const a = document.createElement("a"); a.href = canvas.toDataURL("image/png"); a.download = `${name}.png`; a.click();
}
async function copyText(link) {
  try { await navigator.clipboard.writeText(link); toast("링크를 복사했습니다."); }
  catch { prompt("설문 링크를 복사하세요:", link); }
}
const LOCAL_ONLY_TEXT = "이 PC에서만 열리는 주소입니다. 휴대폰 등 다른 기기에서 열려면 runserver.bat의 HOST를 0.0.0.0으로 바꾼 뒤 다시 실행하세요.";
function shareBanner() {
  if (share.localOnly) return `<div class="share-banner warn">${ICON.info}<span>${LOCAL_ONLY_TEXT}</span></div>`;
  return `<div class="share-banner">${ICON.wifi}<span><strong>공유 주소</strong> ${esc(share.baseUrl)}</span><span class="muted">같은 Wi-Fi의 휴대폰·PC에서 링크와 QR로 접속할 수 있습니다.</span></div>`;
}
const SHARE_MODES = {
  link: { label:"링크 QR", title:"공개 링크", link:(f) => formLink(f.slug), file:"survey-qr", desc:"같은 Wi-Fi의 휴대폰에서 설문이 열리고, 응답이 서버에 바로 저장됩니다." },
  kiosk: { label:"태블릿", title:"태블릿(키오스크) 링크", link:(f) => `${formLink(f.slug)}?kiosk=1`, file:"survey-kiosk-qr", desc:"병원 태블릿에서 이 링크를 열어 두세요. 응답을 제출하면 몇 초 뒤, 입력 중 2분간 조작이 없으면 바로 처음 화면으로 돌아가 다음 환자가 이전 응답을 볼 수 없습니다. 태블릿은 화면 고정(안드로이드 '앱 고정', 아이패드 '사용법 유도')을 켜 두세요." },
  offline: { label:"오프라인 QR", title:"오프라인 설문 링크", link:offlineLink, file:"survey-offline-qr", desc:"응답을 마치면 휴대폰에 응답 QR이 표시됩니다. 접수처에서 [응답 QR 스캔]으로 읽어 저장하며, 응답은 네트워크로 전송되지 않습니다. 프로토타입에서는 설문 페이지를 이 서버가 제공하므로 같은 Wi-Fi가 필요합니다(offline.html을 정적 호스팅에 올리면 LTE에서도 열림)." }
};
// The offline link carries every question, so a long survey can outgrow the largest QR code; say so instead of failing.
const QR_TOO_LONG = "질문이 많아 오프라인 QR에 담을 수 없습니다. 링크 QR이나 태블릿 방식을 쓰거나 질문 수를 줄여 주세요.";
function qrSvgOrNull(text, opts) {
  try { return qrSvg(text, opts); } catch { return null; }
}
function drawShare(root, form, mode = "link", { notices = true } = {}) {
  const m = SHARE_MODES[mode], link = m.link(form);
  const qr = qrSvgOrNull(link, { size:188, label:`${form.title} ${m.label} 코드` });
  const status = !notices ? "" : form.status === "draft" ? `<div class="notice">${ICON.info}<span>아직 <strong>작성 중</strong> 상태입니다. 질문을 구성하고 게시하면 이 링크·QR로 응답을 받을 수 있습니다.</span></div>`
    : form.status === "closed" ? `<div class="notice">${ICON.info}<span>응답이 종료된 설문입니다. 다시 게시하면 응답을 받을 수 있습니다.</span></div>` : "";
  root.innerHTML = `<div class="seg" role="tablist">${Object.entries(SHARE_MODES).map(([k, v]) => `<button type="button" role="tab" data-mode="${k}" aria-selected="${k === mode}">${v.label}</button>`).join("")}</div>
  <div class="share-body"><figure class="qr-box">${qr || `<p class="qr-note">${QR_TOO_LONG}</p>`}</figure><div class="share-side"><span class="label">${m.title}</span><div class="link-box${mode === "offline" ? " clamp" : ""}">${esc(link)}</div><div class="btn-pair"><button type="button" class="btn secondary" data-act="copy">${ICON.copy}링크 복사</button><button type="button" class="btn secondary" data-act="qr" ${qr ? "" : "disabled"}>${ICON.download}QR 이미지 저장</button></div><button type="button" class="link-btn" data-act="print">${ICON.print}진료실 비치용 인쇄 페이지</button><p class="muted small mode-desc">${m.desc}</p>${status}${share.localOnly ? `<div class="notice">${ICON.info}<span>${LOCAL_ONLY_TEXT}</span></div>` : ""}</div></div>`;
  root.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => {
    drawShare(root, form, b.dataset.mode, { notices });
    root.querySelector(`[data-mode="${b.dataset.mode}"]`).focus();
  }));
  root.querySelector('[data-act="copy"]').addEventListener("click", () => copyText(link));
  root.querySelector('[data-act="qr"]').addEventListener("click", () => downloadQr(link, `${m.file}-${form.slug}`));
  root.querySelector('[data-act="print"]').addEventListener("click", () => navigate(`/print/${form.id}?mode=${mode}`));
}

// ---------- modal ----------
function openModal(html, wide = false, onClose = null) {
  closeModal();
  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.innerHTML = `<section class="modal${wide ? " wide" : ""}" role="dialog" aria-modal="true" aria-labelledby="modal-title">${html}</section>`;
  backdrop.addEventListener("click", e => { if (e.target === backdrop || e.target.closest("[data-close]")) closeModal(); });
  // On the document, not the backdrop: re-rendered modal content can drop focus to <body>.
  const onKey = e => { if (e.key === "Escape") closeModal(); };
  document.addEventListener("keydown", onKey);
  backdrop.onCloseModal = () => { document.removeEventListener("keydown", onKey); onClose?.(); };
  document.body.appendChild(backdrop);
  (backdrop.querySelector("input:not([hidden])") || backdrop.querySelector("button"))?.focus();
  return backdrop;
}
function closeModal() {
  const backdrop = document.querySelector(".modal-backdrop");
  if (!backdrop) return;
  backdrop.remove();
  backdrop.onCloseModal?.();
}
const modalHead = (title) => `<div class="modal-head"><h2 id="modal-title">${title}</h2><button type="button" class="icon-btn" data-close aria-label="닫기">${ICON.close}</button></div>`;

function openShareModal(form) {
  const m = openModal(modalHead(esc(form.title)) + '<div data-share></div>', true);
  drawShare(m.querySelector("[data-share]"), form);
}
// Starting questionnaires offered in "새 설문 만들기", keyed by the radio value: [title, type, required, options].
// "initial" and "derm" follow the hospital's own forms (외래초기평가-공통 기록지, 피부과 초진 환자 사전 문진표).
const SAMPLES = {
  sample: {
    label:"진료 전 문진 예시", hint:"성함·증상·복용 약 등",
    consent:"진료 준비를 위해 문진 내용을 수집합니다. 입력한 내용은 담당 의료진이 진료 전에 확인합니다.",
    questions:[
      ["성함", "text", true],
      ["생년월일 (예: 1990-01-01)", "text", true],
      ["방문 구분", "radio", true, ["처음 방문 (초진)", "다시 방문 (재진)"]],
      ["오늘 불편하신 증상을 적어 주세요.", "textarea", true],
      ["증상이 언제부터 있었나요?", "select", false, ["오늘", "2~3일 전", "1주일 전", "1개월 이상"]],
      ["불편한 정도를 골라 주세요. (1 가벼움 ~ 5 매우 심함)", "rating", false],
      ["앓고 있는 질환이 있으면 모두 골라 주세요.", "checkbox", false, ["고혈압", "당뇨", "심장 질환", "천식·폐 질환", "없음"]],
      ["현재 복용 중인 약이 있으면 적어 주세요.", "text", false],
      ["약이나 음식 알레르기가 있으면 적어 주세요.", "text", false]
    ]
  },
  initial: {
    label:"초진 기록지 (외래초기평가)", hint:"주호소·현병력·통증평가·신체검사 등",
    questions:[
      ["주호소", "textarea", false],
      ["비고", "text", false],
      ["발병일", "text", false],
      ["현병력", "textarea", false],
      ["과거력", "checkbox", false, ["all unremarkable", "HTN", "DM", "Tbc", "Hepatitis", "Alcohol", "Smoking"]],
      ["가족력", "checkbox", false, ["all unremarkable", "HTN", "DM", "Tbc", "Hepatitis", "Cancer"]],
      ["가족력 Remark", "textarea", false],
      ["통증평가", "radio", false, ["없음", "있음"]],
      ["통증 위치", "checkbox", false, ["두통", "경부통", "안면통", "흉부통", "배부통", "복부통", "상지통", "하지통", "골반통", "전신통", "기타"]],
      ["통증 위치 기타", "text", false],
      ["통증 척도", "text", false],
      ["통증 점수 (0~10)", "select", false, ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]],
      ["통증 기간", "text", false],
      ["통증 빈도", "text", false],
      ["통증 양상", "checkbox", false, ["쑤시는 듯한 통증", "날카로운 통증", "짓누르는 듯한 통증", "무딘 통증", "타는 듯한 통증", "저린 듯한 통증", "기타"]],
      ["통증 양상 기타", "text", false],
      ["계통문진", "checkbox", false, ["not applicable", "fever", "chill", "headache", "dizziness", "cough", "sputum", "dyspnea", "chest pain", "palpitation", "DOE", "anorexia", "nausea", "vomiting", "diarrhea", "constipation", "dysuria", "hematuria", "joint pain", "back pain"]],
      ["계통문진 others", "textarea", false],
      ["신체검사", "checkbox", false, ["all normal findings"]],
      ["General appearance", "radio", false, ["not so ill looking", "ill looking appearance"]],
      ["Light reflex Rt", "radio", false, ["+", "-"]],
      ["Light reflex Lt", "radio", false, ["+", "-"]],
      ["눈 소견", "checkbox", false, ["anisocoric pupil", "anemic conjunctiva", "icteric sclera"]],
      ["Lungs", "checkbox", false, ["clear breathing sound", "increased", "decreased", "wheezing", "rale", "crackle", "rhonchi"]],
      ["Heart", "checkbox", false, ["RHB(without murmur)", "RHB(with murmur)", "IHB(without murmur)", "IHB(with murmur)", "thrill", "heaving"]],
      ["Abdomen", "radio", false, ["nonspecific", "tenderness", "rebound tenderness"]],
      ["Abdomen 위치", "checkbox", false, ["RUQ", "LUQ", "RLQ", "LLQ", "periumbilical"]],
      ["Back and Extremity", "checkbox", false, ["nonspecific", "CVA tenderness", "pitting edema"]],
      ["신체검사 Others", "textarea", false]
    ]
  },
  derm: {
    label:"피부과 사전 문진표", hint:"증상·부위·기저질환·알레르기 등",
    description:"※ 정확한 진료를 위해 해당 항목에 ✓ 표시하거나 빈칸을 작성해 주세요.",
    consent:"개인정보 수집·이용 안내\n• 수집·이용 목적: 환자 확인, 진료 및 예약·상담 관련 업무\n• 수집 항목: 성명, 생년월일, 연락처 등 환자 기본정보\n• 보유·이용 기간: 관련 법령 및 의료기관의 적법한 보존 기준에 따름\n• 동의 거부 권리: 개인정보 수집·이용에 대한 동의를 거부할 수 있습니다. 다만, 필수정보 제공 거부 시 진료 등 일부 서비스 이용에 제한이 있을 수 있습니다.",
    questions:[
      ["내원 시 지참 서류", "checkbox", false, ["없음", "진료의뢰서", "검사결과지", "진료 기록", "기타"]],
      ["지참 서류 기타", "text", false],
      ["현재 증상 (복수 선택 가능)", "checkbox", false, ["가려움", "따가움", "통증", "발진", "붉어짐", "각질", "물집", "부종", "색소 변화", "탈모", "기타"]],
      ["현재 증상 기타", "text", false],
      ["증상 상세 기록 바랍니다. (예시: 얼굴에 뾰루지가 남, 무좀, 사마귀, 탈모, 점 등)", "textarea", false],
      ["증상 부위", "checkbox", false, ["두피", "얼굴", "목", "배", "등", "팔", "손", "다리", "발", "전신", "기타"]],
      ["증상 부위 기타", "text", false],
      ["증상 발생 시기 (예: 2년 전, 3개월 전, 2주 전, 5일 전)", "text", false],
      ["현재 앓고 있는 질환 (복수 선택 가능)", "checkbox", false, ["없음", "고혈압", "당뇨병", "고지혈증", "암", "갑상선질환", "기타"]],
      ["앓고 있는 질환 기타", "text", false],
      ["현재 복용 중인 약물", "checkbox", false, ["없음", "아스피린", "항응고제", "기타"]],
      ["복용 중인 약물 기타 (약물명)", "text", false],
      ["알레르기", "radio", false, ["없음", "있음"]],
      ["알레르기 약물", "text", false],
      ["알레르기 음식", "text", false],
      ["알레르기 기타", "text", false],
      ["타 의료기관 피부과 이전 진료 경험", "radio", false, ["없음", "있음"]],
      ["이전 치료 (복수 선택 가능)", "checkbox", false, ["먹는 약", "바르는 약", "레이저 치료", "자외선 치료(광선치료)", "주사 치료", "기타"]],
      ["이전 치료 기타", "text", false],
      ["임신 또는 수유 중이십니까? (해당 시 작성)", "radio", false, ["해당 없음", "임신 중", "수유 중", "확인 필요"]]
    ]
    }
};
function openCreateModal(onCreated = async (form) => { await renderDashboard(); openCreatedModal(form); }) {
  const m = openModal(`<form id="create-form">${modalHead("새 설문 만들기")}
  <div class="field"><label for="c-title">설문 제목 <span class="required">*</span></label><input class="input" id="c-title" name="title" maxlength="200" placeholder="예: 진료 전 문진" required></div>
  <div class="field"><label for="c-desc">설명 <span class="muted">(선택)</span></label><textarea id="c-desc" name="description" maxlength="2000" placeholder="응답자에게 보여줄 안내 문구"></textarea></div>
  <fieldset class="choice-cards"><legend>시작 방식</legend><div class="choice-grid"><label class="choice-card"><input type="radio" name="start" value="blank" checked><span><strong>빈 설문</strong><small>질문 없이 시작</small></span></label>${Object.entries(SAMPLES).map(([key, s]) => `<label class="choice-card"><input type="radio" name="start" value="${key}"><span><strong>${s.label}</strong><small>${s.hint} ${s.questions.length}개 질문${s.consent ? "과 동의 안내로" : "으로"} 시작</small></span></label>`).join("")}</div></fieldset>
  <div class="info-box">${ICON.qr}<span>만들면 이 설문 전용 <strong>공개 링크</strong>와 <strong>QR 코드</strong>가 한 쌍으로 바로 발급됩니다.</span></div>
  <div class="modal-actions"><button type="button" class="btn secondary" data-close>취소</button><button type="submit" class="btn">설문 만들기</button></div></form>`);
  m.querySelector("#create-form").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget), btn = e.currentTarget.querySelector('[type="submit"]');
    const sample = SAMPLES[fd.get("start")];
    const questions = sample ? sample.questions.map(([title, type, required, options = []]) => ({ id:uid(), title, type, required, options })) : [];
    btn.disabled = true;
    try {
      const data = await api("/api/admin/forms", "POST", { title:fd.get("title"), description:fd.get("description") || sample?.description || "", consent:sample?.consent || "", questions });
      await onCreated(data.form);
    } catch (err) { toast(err.message); btn.disabled = false; }
  });
}
function openCreatedModal(form) {
  const m = openModal(`<div class="modal-head"><div class="done-title"><span class="done-icon">${ICON.check}</span><h2 id="modal-title">설문이 만들어졌습니다</h2></div></div>
  <p class="modal-sub">${esc(form.title)} · 전용 링크와 QR 코드가 발급되었습니다.</p><div data-share></div>
  <div class="modal-actions bordered"><button type="button" class="btn secondary" data-close>대시보드로</button><button type="button" class="btn" data-act="edit">질문 편집하기</button></div>`, true);
  drawShare(m.querySelector("[data-share]"), form);
  m.querySelector('[data-act="edit"]').addEventListener("click", () => navigate(`/edit/${form.id}`));
}

function openScanModal() {
  let stream = null, last = "", busy = false, saved = 0;
  const m = openModal(`${modalHead("응답 QR 스캔")}
  <p class="muted small">환자 휴대폰에 표시된 응답 QR을 카메라에 비춰 주세요. 저장되면 바로 다음 응답을 스캔할 수 있습니다.</p>
  <div class="scan-box"><video id="scan-video" playsinline muted></video><p class="scan-msg" id="scan-msg">카메라를 켜는 중…</p></div>
  <div class="scan-result" id="scan-result" role="status"></div>
  <div class="scan-alt"><button type="button" class="btn secondary" id="scan-file-btn">${ICON.qr}이미지 파일에서 읽기</button><input type="file" id="scan-file" accept="image/*" hidden></div>
  <form class="scan-text" id="scan-text-form"><label for="scan-text" class="label">QR 스캐너·직접 입력</label><div class="scan-text-row"><input class="input" id="scan-text" autocomplete="off" placeholder="응답 코드"><button class="btn">저장</button></div></form>`, true,
  () => { stream?.getTracks().forEach(t => t.stop()); if (saved) render(); });
  const video = m.querySelector("#scan-video"), msg = m.querySelector("#scan-msg"), result = m.querySelector("#scan-result");
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently:true });
  const decode = (src, w, h) => { canvas.width = w; canvas.height = h; ctx.drawImage(src, 0, 0, w, h); return jsQR(ctx.getImageData(0, 0, w, h).data, w, h)?.data || null; };
  const show = (ok, text) => { result.className = `scan-result ${ok ? "ok" : "err"}`; result.textContent = text; };
  async function submit(payload) {
    payload = payload.trim();
    if (!payload || payload === last) return; // the same QR stays in front of the camera after it is saved
    last = payload; busy = true;
    try {
      const r = await api("/api/admin/offline-responses", "POST", { payload });
      saved++; show(true, `저장했습니다: ${r.formTitle} (응답 ${r.total}건)`);
    } catch (err) { show(false, err.message); }
    busy = false;
  }
  m.querySelector("#scan-file-btn").addEventListener("click", () => m.querySelector("#scan-file").click());
  m.querySelector("#scan-file").addEventListener("change", async e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    let img;
    try { img = await createImageBitmap(file); } catch { show(false, "이미지 파일을 열 수 없습니다."); return; }
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const data = decode(img, Math.round(img.width * scale), Math.round(img.height * scale));
    if (data) { last = ""; submit(data); } else show(false, "이미지에서 QR 코드를 찾지 못했습니다.");
  });
  m.querySelector("#scan-text-form").addEventListener("submit", e => {
    e.preventDefault();
    const input = m.querySelector("#scan-text");
    last = ""; submit(input.value); input.value = "";
  });
  // Browsers allow the camera only on secure origins; http://127.0.0.1 on the server PC counts as one.
  if (!navigator.mediaDevices?.getUserMedia) { msg.textContent = `카메라는 서버 PC에서 http://127.0.0.1:${location.port || 80} 으로 접속했을 때 사용할 수 있습니다. 아래 이미지 파일이나 직접 입력을 이용하세요.`; return; }
  navigator.mediaDevices.getUserMedia({ video:{ facingMode:"environment" }, audio:false }).then(s => {
    stream = s;
    if (!m.isConnected) { s.getTracks().forEach(t => t.stop()); return; }
    video.srcObject = s; video.play().catch(() => {});
    msg.textContent = "응답 QR을 카메라에 비춰 주세요.";
    const tick = () => {
      if (!m.isConnected) return;
      if (!busy && video.readyState >= 2) { const data = decode(video, video.videoWidth, video.videoHeight); if (data) submit(data); }
      setTimeout(tick, 250);
    };
    tick();
  }).catch(() => { msg.textContent = "카메라를 사용할 수 없습니다. 카메라 연결과 브라우저 권한을 확인하거나, 아래 이미지 파일이나 직접 입력을 이용하세요."; });
}

// ---------- dashboard ----------
function formCard(f) {
  const published = f.status === "published";
  const linkEnd = published ? `<button type="button" class="btn outline tiny" data-copy="${esc(f.slug)}">링크 복사</button>`
    : `<span class="link-note${f.status === "draft" ? " warn" : ""}">${f.status === "draft" ? "게시 후 응답 가능" : "응답 종료됨"}</span>`;
  return `<article class="form-item">
  <button type="button" class="qr-thumb${published ? "" : " dim"}" data-qr="${f.id}" aria-label="${esc(f.title)} QR 코드 크게 보기">${qrSvg(formLink(f.slug), { size:64 })}</button>
  <div class="form-info"><div class="title-row"><strong>${esc(f.title)}</strong>${statusChip(f.status)}</div><p>질문 ${f.questions.length}개 · 응답 ${f.responseCount}건 · ${fmtDay(f.updatedAt)} 수정</p>
  <div class="link-row${published ? "" : " dashed"}">${ICON.link}<span class="link-text">${esc(formLink(f.slug))}</span>${linkEnd}</div></div>
  <div class="item-actions"><button class="btn${f.status === "draft" ? "" : " secondary"}" data-edit="${f.id}">편집</button><button class="btn${f.status === "draft" ? " secondary" : ""}" data-results="${f.id}">결과 보기</button><button class="btn danger" data-delete="${f.id}">삭제</button></div>
  </article>`;
}
async function renderDashboard() {
  const { forms } = await api("/api/admin/forms");
  const responses = forms.reduce((n, f) => n + f.responseCount, 0);
  app.innerHTML = `<div class="page-head"><div><h1>설문 대시보드</h1><p>설문을 만들면 전용 공개 링크와 QR 코드가 함께 발급됩니다.</p></div><div class="top-actions"><button class="btn secondary" id="demo-btn">시연 모드</button><button class="btn secondary" id="scan-btn">${ICON.qr}응답 QR 스캔</button><button class="btn" id="new-form">${ICON.plus}새 설문 만들기</button></div></div>
  ${shareBanner()}
  <div class="stats-grid"><div class="stat-card"><span>전체 설문</span><strong>${forms.length}</strong></div><div class="stat-card"><span>게시 중</span><strong>${forms.filter(f => f.status === "published").length}</strong></div><div class="stat-card"><span>누적 응답</span><strong>${responses}</strong></div></div>
  <div class="toolbar"><h2>내 설문</h2><span class="muted small">${forms.length}개</span></div>
  <div class="form-list">${forms.length ? forms.map(formCard).join("") : `<div class="card empty"><strong>아직 만든 설문이 없습니다.</strong><p>첫 설문을 만들어 응답을 수집해 보세요.</p><button class="btn" id="empty-new">첫 설문 만들기</button></div>`}</div>`;
  const byId = Object.fromEntries(forms.map(f => [f.id, f]));
  document.getElementById("new-form").addEventListener("click", () => openCreateModal());
  document.getElementById("demo-btn").addEventListener("click", () => navigate("/demo"));
  document.getElementById("scan-btn").addEventListener("click", openScanModal);
  document.getElementById("empty-new")?.addEventListener("click", () => openCreateModal());
  onClickAll("[data-qr]", el => openShareModal(byId[el.dataset.qr]));
  onClickAll("[data-copy]", el => copyText(formLink(el.dataset.copy)));
  onClickAll("[data-edit]", el => navigate(`/edit/${el.dataset.edit}`));
  onClickAll("[data-results]", el => navigate(`/results/${el.dataset.results}`));
  onClickAll("[data-delete]", el => deleteForm(el.dataset.delete));
}
async function deleteForm(id) {
  if (!confirm("이 설문과 모든 응답을 삭제할까요? 이 작업은 되돌릴 수 없습니다.")) return;
  try { await api(`/api/admin/forms/${id}`, "DELETE"); toast("설문을 삭제했습니다."); renderDashboard(); }
  catch (e) { toast(e.message); }
}

// ---------- editor ----------
async function renderEditor(id) {
  const { forms } = await api("/api/admin/forms");
  const form = forms.find(f => f.id === id);
  if (!form) { app.innerHTML = '<section class="card">설문을 찾을 수 없습니다.</section>'; return; }
  editor = { form, title:form.title, description:form.description || "", consent:form.consent || "", questions:clone(form.questions), openId:form.questions[0]?.id || null, dirty:false, tab:"edit" };
  drawEditor();
}
function drawEditor() {
  const { form } = editor;
  const locked = form.responseCount > 0;
  const publishLabel = form.status === "closed" ? "저장하고 다시 게시하기" : "저장하고 게시하기";
  app.innerHTML = `${BACK_LINK}
  <div class="page-head"><div class="title-row"><h1>${esc(form.title)}</h1>${statusChip(form.status)}<span class="dirty${editor.dirty ? "" : " hidden"}" id="dirty">저장되지 않은 변경사항</span></div><div class="top-actions"><button class="btn secondary" id="preview-btn">미리보기</button><button class="btn" id="save-btn">저장</button></div></div>
  ${tabsHtml([["edit", "질문 편집"], ["preview", "응답자 화면 미리보기"]], editor.tab)}
  <div class="split"><div class="split-main" id="editor-main"></div>
  <aside class="split-side">
  <section class="card"><h2>공유</h2><div id="editor-share"></div></section>
  <section class="card"><h2>게시 상태</h2><div class="status-line"><span class="muted small">현재</span>${statusChip(form.status)}</div>
  ${form.status === "published" ? `<p class="muted small note-top">게시 중입니다. 링크·QR로 응답을 받고 있습니다.</p><button class="btn secondary wide" id="close-form">응답 종료</button>` : `<button class="btn wide" id="publish">${publishLabel}</button><button class="btn secondary wide" disabled>응답 종료</button>`}
  <div class="notice">${locked ? `응답 ${form.responseCount}건이 접수되어 질문 구성이 잠겼습니다. 제목·설명은 수정할 수 있습니다.` : "응답이 1건이라도 접수되면 질문 구성이 잠깁니다. 제목·설명은 계속 수정할 수 있습니다."}</div></section>
  </aside></div>`;
  bindBackLink();
  drawShare(document.getElementById("editor-share"), form, "link", { notices:false });
  document.getElementById("preview-btn").addEventListener("click", () => setEditorTab("preview"));
  onClickAll("[data-tab]", el => setEditorTab(el.dataset.tab));
  document.getElementById("save-btn").addEventListener("click", async () => { if (await saveEditor()) { toast("설문을 저장했습니다."); drawEditor(); } });
  document.getElementById("publish")?.addEventListener("click", () => changeStatus("published"));
  document.getElementById("close-form")?.addEventListener("click", () => changeStatus("closed"));
  const main = document.getElementById("editor-main");
  main.addEventListener("input", onEditorInput);
  main.addEventListener("click", onEditorClick);
  main.addEventListener("keydown", onGripKeydown);
  main.addEventListener("pointerdown", onGripPointerDown);
  drawEditorMain();
}
function setEditorTab(tab) {
  editor.tab = tab;
  markTab(tab);
  drawEditorMain();
}
function drawEditorMain() {
  const main = document.getElementById("editor-main");
  if (editor.tab === "preview") {
    main.innerHTML = `<div class="preview-frame"><header class="public-head"><h1>${esc(editor.title)}</h1><p>${esc(editor.description || "아래 질문에 응답해 주세요.")}</p></header><form class="card" id="preview-form">${consentHtml(editor.consent)}${editor.questions.length ? questionFieldsHtml(editor.questions) : '<div class="empty">질문을 추가해 주세요.</div>'}<button class="btn wide" type="submit" disabled>응답 제출</button><p class="muted small center form-note">미리보기에서는 응답을 제출할 수 없습니다.</p></form></div>`;
    document.getElementById("preview-form").addEventListener("submit", e => e.preventDefault());
    return;
  }
  const locked = editor.form.responseCount > 0;
  main.innerHTML = `<section class="card"><div class="field"><label for="form-title">설문 제목</label><input class="input" id="form-title" maxlength="200" value="${esc(editor.title)}"></div><div class="field"><label for="form-description">설명</label><textarea id="form-description" maxlength="2000">${esc(editor.description)}</textarea></div><div class="field"><label for="form-consent">응답 전 동의 안내 <span class="muted">(선택)</span></label><textarea id="form-consent" maxlength="2000" placeholder="예: 진료 개선을 위해 응답을 수집하며, 6개월 보관 후 삭제합니다.">${esc(editor.consent)}</textarea><p class="muted small field-hint">입력하면 응답자가 이 내용에 동의해야 응답할 수 있습니다.</p></div></section>
  <div class="toolbar"><h2>질문 구성</h2><span class="muted small" id="question-count"></span></div>
  <div class="question-list" id="questions"></div>
  ${locked ? "" : `<section class="add-box"><span class="label">질문 추가</span><div class="add-grid">${Object.entries(TYPE_LABELS).map(([t, l]) => `<button type="button" class="btn secondary" data-add="${t}">${l}</button>`).join("")}</div></section>`}`;
  drawQuestions();
}
function drawQuestions() {
  const holder = document.getElementById("questions");
  if (!holder) return;
  const locked = editor.form.responseCount > 0;
  document.getElementById("question-count").textContent = `${editor.questions.length}개`;
  holder.innerHTML = editor.questions.length ? editor.questions.map((q, i) => questionHtml(q, i, locked)).join("") : '<div class="card empty">아래에서 질문을 추가해 주세요.</div>';
}
function questionHtml(q, i, locked) {
  const req = q.required ? "필수" : "선택";
  const grip = `<button type="button" class="q-grip" aria-label="질문 ${i + 1} 순서 변경: 드래그하거나 위·아래 방향키" ${locked ? "disabled" : ""}>${ICON.grip}</button>`;
  if (q.id !== editor.openId) {
    const meta = CHOICE_TYPES.includes(q.type) ? `선택지 ${q.options.length}개 · ${req}` : q.type === "rating" ? `1~5점 · ${req}` : req;
    return `<div class="q-compact" data-qid="${esc(q.id)}">${grip}<button type="button" class="q-open" data-open="${esc(q.id)}"><strong>질문 ${i + 1}</strong><span class="type-badge">${TYPE_LABELS[q.type]}</span><span class="q-compact-title">${esc(q.title)}</span><span class="muted small">${meta}</span></button></div>`;
  }
  const dis = locked ? "disabled" : "";
  const last = editor.questions.length - 1;
  const options = CHOICE_TYPES.includes(q.type) ? `<div class="option-list"><span class="label">선택지</span>${q.options.map((o, j) => `<div class="option-row"><span class="option-dot${q.type === "checkbox" ? " square" : ""}"></span><input class="input" aria-label="선택지 ${j + 1}" data-option="${j}" value="${esc(o)}" maxlength="200" ${dis}><button type="button" class="icon-btn ghost" data-remove-option="${j}" aria-label="선택지 ${j + 1} 삭제" ${dis}>${ICON.close}</button></div>`).join("")}${locked ? "" : `<button type="button" class="btn dashed" data-add-option>${ICON.plus}선택지 추가</button>`}</div>`
    : q.type === "rating" ? '<p class="muted small">응답자는 1~5점 중 하나를 선택합니다.</p>' : "";
  return `<article class="question-card open" data-qid="${esc(q.id)}">
  <div class="question-head"><div class="q-label">${grip}<strong>질문 ${i + 1}</strong><span class="type-badge">${TYPE_LABELS[q.type]}</span></div>
  <div class="icon-actions"><button type="button" class="icon-btn" data-move="-1" aria-label="위로 이동" ${locked || i === 0 ? "disabled" : ""}>${ICON.up}</button><button type="button" class="icon-btn" data-move="1" aria-label="아래로 이동" ${locked || i === last ? "disabled" : ""}>${ICON.down}</button><button type="button" class="icon-btn" data-dup aria-label="질문 복제" ${dis}>${ICON.copy}</button><button type="button" class="icon-btn danger" data-remove aria-label="질문 삭제" ${dis}>${ICON.trash}</button></div></div>
  <div class="field"><label for="q-title-${esc(q.id)}">질문 내용</label><input class="input" id="q-title-${esc(q.id)}" data-field="title" value="${esc(q.title)}" maxlength="300" ${dis}></div>
  <div class="q-row"><div class="field"><label for="q-type-${esc(q.id)}">질문 유형</label><select id="q-type-${esc(q.id)}" data-field="type" ${dis}>${Object.entries(TYPE_OPTIONS).map(([t, l]) => `<option value="${t}" ${q.type === t ? "selected" : ""}>${l}</option>`).join("")}</select></div><label class="check-pill"><input type="checkbox" data-field="required" ${q.required ? "checked" : ""} ${dis}>필수 질문</label></div>
  ${options}</article>`;
}
function questionOf(el) {
  const id = el.closest("[data-qid]")?.dataset.qid;
  return editor.questions.find(q => q.id === id);
}
function moveQuestion(id, to) {
  const list = editor.questions, from = list.findIndex(q => q.id === id);
  if (from < 0 || to < 0 || to >= list.length || to === from) return false;
  list.splice(to, 0, list.splice(from, 1)[0]);
  return true;
}
const focusGrip = (id) => document.querySelector(`#questions [data-qid="${CSS.escape(id)}"] .q-grip`)?.focus();
function onGripKeydown(e) {
  const grip = e.target.closest(".q-grip");
  if (!grip || !["ArrowUp", "ArrowDown"].includes(e.key)) return;
  e.preventDefault();
  const q = questionOf(grip);
  if (!moveQuestion(q.id, editor.questions.indexOf(q) + (e.key === "ArrowUp" ? -1 : 1))) return;
  markDirty(); drawQuestions(); focusGrip(q.id);
}
// Pointer events rather than HTML5 drag and drop, which does not work with touch screens.
function onGripPointerDown(e) {
  const grip = e.target.closest(".q-grip");
  if (!grip || grip.disabled || !e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
  e.preventDefault();
  const holder = document.getElementById("questions"), item = grip.closest("[data-qid]");
  const items = () => [...holder.querySelectorAll(":scope > [data-qid]")];
  holder.classList.add("sorting");
  item.classList.add("dragging");
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return;
    if (ev.clientY < 60) window.scrollBy(0, -16); else if (ev.clientY > innerHeight - 60) window.scrollBy(0, 16);
    const next = items().find(el => el !== item && ev.clientY < el.getBoundingClientRect().top + el.offsetHeight / 2) || null;
    if (next !== item.nextElementSibling) holder.insertBefore(item, next);
  };
  const end = ev => {
    if (ev.pointerId !== e.pointerId) return;
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", end);
    document.removeEventListener("pointercancel", end);
    const id = item.dataset.qid;
    if (ev.type === "pointerup" && moveQuestion(id, items().indexOf(item))) markDirty();
    drawQuestions(); // also restores the list when the drag was cancelled
  };
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", end);
}
function markDirty() {
  editor.dirty = true;
  document.getElementById("dirty")?.classList.remove("hidden");
}
function onEditorInput(e) {
  const t = e.target;
  if (t.id === "form-title") editor.title = t.value;
  else if (t.id === "form-description") editor.description = t.value;
  else if (t.id === "form-consent") editor.consent = t.value;
  else {
    const q = questionOf(t);
    if (!q) return;
    const field = t.dataset.field;
    if (field === "title") q.title = t.value;
    else if (field === "required") q.required = t.checked;
    else if (field === "type") {
      q.type = t.value;
      if (CHOICE_TYPES.includes(q.type) && !q.options.length) q.options = ["선택지 1", "선택지 2"];
      drawQuestions();
    }
    else if (t.dataset.option !== undefined) q.options[Number(t.dataset.option)] = t.value;
    else return;
  }
  markDirty();
}
function onEditorClick(e) {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const list = editor.questions;
  if (b.dataset.open) { editor.openId = b.dataset.open; drawQuestions(); return; }
  if (b.dataset.add) {
    const type = b.dataset.add;
    const q = { id:uid(), title:"새 질문", type, required:false, options:CHOICE_TYPES.includes(type) ? ["선택지 1", "선택지 2"] : [] };
    list.push(q); editor.openId = q.id; markDirty(); drawQuestions();
    document.getElementById(`q-title-${q.id}`)?.focus();
    return;
  }
  const q = questionOf(b);
  if (!q) return;
  const i = list.indexOf(q);
  if (b.dataset.move) moveQuestion(q.id, i + Number(b.dataset.move));
  else if (b.dataset.dup !== undefined) { const copy = { ...clone(q), id:uid() }; list.splice(i + 1, 0, copy); editor.openId = copy.id; }
  else if (b.dataset.remove !== undefined) { list.splice(i, 1); editor.openId = list[Math.min(i, list.length - 1)]?.id || null; }
  else if (b.dataset.removeOption !== undefined) q.options.splice(Number(b.dataset.removeOption), 1);
  else if (b.dataset.addOption !== undefined) q.options.push(`선택지 ${q.options.length + 1}`);
  else return;
  markDirty(); drawQuestions();
}
async function saveEditor() {
  if (!editor.title.trim()) { toast("설문 제목을 입력해 주세요."); return false; }
  try {
    const data = await api(`/api/admin/forms/${editor.form.id}`, "PUT", { title:editor.title, description:editor.description, consent:editor.consent, questions:editor.questions });
    Object.assign(editor.form, data.form);
    editor.title = data.form.title; editor.description = data.form.description; editor.consent = data.form.consent; editor.questions = clone(data.form.questions);
    if (!editor.questions.some(q => q.id === editor.openId)) editor.openId = editor.questions[0]?.id || null;
    editor.dirty = false;
    channel?.postMessage({ type:"form" });
    return true;
  } catch (err) { toast(err.message); return false; }
}
async function changeStatus(status) {
  if (status === "published" && editor.dirty && !(await saveEditor())) return;
  try {
    const data = await api(`/api/admin/forms/${editor.form.id}/status`, "POST", { status });
    editor.form.status = data.form.status;
    channel?.postMessage({ type:"form" });
    toast(status === "published" ? "설문을 게시했습니다." : "설문 응답을 종료했습니다.");
  } catch (e) { toast(e.message); }
  drawEditor();
}

// ---------- public ----------
const KIOSK_RESET_SEC = 8, KIOSK_IDLE_MS = 2 * 60 * 1000;
let kioskTimer = null;
async function renderPublic(slug) {
  const { form } = await api(`/api/public/forms/${slug}`);
  drawPublic(slug, form, new URLSearchParams(location.search).has("kiosk"));
}
// Kiosk mode (clinic tablet): after a submission, or after a while without any input, the form starts over
// so the next patient cannot see earlier answers.
function drawPublic(slug, form, kiosk) {
  clearTimeout(kioskTimer);
  app.innerHTML = `<div class="public-wrap"><header class="public-head"><h1>${esc(form.title)}</h1><p>${esc(form.description || "아래 질문에 응답해 주세요.")}</p></header><form class="card" id="public-form">${consentHtml(form.consent)}${questionFieldsHtml(form.questions)}<button class="btn wide">응답 제출</button><p class="muted small center form-note">제출 후에는 응답을 수정할 수 없습니다.</p></form></div>`;
  window.scrollTo(0, 0);
  const formEl = document.getElementById("public-form");
  const restart = () => drawPublic(slug, form, kiosk);
  if (kiosk) {
    const arm = () => { clearTimeout(kioskTimer); kioskTimer = setTimeout(restart, KIOSK_IDLE_MS); };
    ["input", "pointerdown", "keydown"].forEach(type => formEl.addEventListener(type, arm));
  }
  formEl.addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(formEl), btn = formEl.querySelector("button");
    const answers = Object.fromEntries(form.questions.map(q => [q.id, q.type === "checkbox" ? fd.getAll(q.id) : fd.get(q.id) || ""]));
    btn.disabled = true;
    try {
      await api(`/api/public/forms/${slug}`, "POST", { answers, consent:fd.has("__consent") });
      channel?.postMessage({ type:"response", slug });
      clearTimeout(kioskTimer);
      app.innerHTML = `<div class="public-wrap"><section class="card empty"><div class="emoji">✓</div><strong>응답이 제출되었습니다.</strong><p>참여해 주셔서 감사합니다.</p>${kiosk ? '<p class="muted small" id="kiosk-count"></p><button type="button" class="btn" id="kiosk-next">다음 응답 시작</button>' : ""}</section></div>`;
      if (kiosk) startKioskCountdown(restart);
    } catch (err) { toast(err.message); btn.disabled = false; }
  });
}
function startKioskCountdown(restart) {
  let left = KIOSK_RESET_SEC;
  const tick = () => {
    if (left <= 0) return restart();
    document.getElementById("kiosk-count").textContent = `${left}초 후 처음 화면으로 돌아갑니다.`;
    left--;
    kioskTimer = setTimeout(tick, 1000);
  };
  document.getElementById("kiosk-next").addEventListener("click", restart);
  tick();
}

// ---------- print sheet ----------
// Wi-Fi join QR (ZXing "WIFI:" format); special characters are backslash-escaped.
function wifiQrText({ ssid, password }) {
  const e = (v) => v.replace(/([\\;,:"])/g, "\\$1");
  return password ? `WIFI:T:WPA;S:${e(ssid)};P:${e(password)};;` : `WIFI:T:nopass;S:${e(ssid)};;`;
}
async function renderPrint(id, requested) {
  const { forms } = await api("/api/admin/forms");
  const form = forms.find(f => f.id === id);
  if (!form) { app.innerHTML = '<section class="card">설문을 찾을 수 없습니다.</section>'; return; }
  const mode = SHARE_MODES[requested] ? requested : "link", wifi = share.wifi;
  const surveyQr = qrSvgOrNull(SHARE_MODES[mode].link(form), { size:260, label:"설문 QR 코드", color:"#000" });
  const steps = [
    wifi && { qr:qrSvg(wifiQrText(wifi), { size:200, label:"Wi-Fi 연결 QR 코드", color:"#000" }), title:"Wi-Fi 연결", text:`휴대폰 카메라로 이 QR을 스캔해 '${esc(wifi.ssid)}' Wi-Fi에 연결하세요.` },
    { qr:surveyQr, title:"설문 열기", text:!surveyQr ? QR_TOO_LONG : mode === "kiosk" ? "태블릿 카메라로 이 QR을 스캔해 설문 화면을 열어 두세요." : "휴대폰 카메라로 이 QR을 스캔하면 설문이 열립니다." },
    mode === "offline" && { title:"응답 QR 보여주기", text:"응답을 마치면 화면에 나오는 QR 코드를 접수처에 보여주세요. 응답은 휴대폰에서 인터넷으로 전송되지 않습니다." }
  ].filter(Boolean);
  const notices = [
    form.status !== "published" && "아직 게시되지 않은 설문입니다. 게시해야 응답을 받을 수 있습니다.",
    share.localOnly && LOCAL_ONLY_TEXT,
    !wifi && "Wi-Fi 연결 QR을 함께 인쇄하려면 runserver.bat의 WIFI_SSID와 WIFI_PASSWORD를 설정하세요."
  ].filter(Boolean);
  app.innerHTML = `<div class="print-actions no-print">${BACK_LINK}<div class="top-actions"><label class="sr-only" for="print-mode">QR 종류</label><select id="print-mode">${Object.entries(SHARE_MODES).map(([k, v]) => `<option value="${k}" ${k === mode ? "selected" : ""}>${v.label}</option>`).join("")}</select><button class="btn" id="print-btn">${ICON.print}인쇄하기</button></div></div>
  ${notices.map(n => `<div class="notice no-print">${ICON.info}<span>${n}</span></div>`).join("")}
  <article class="print-sheet"><p class="print-kicker">설문 참여 안내</p><h1>${esc(form.title)}</h1>${form.description ? `<p class="print-desc">${esc(form.description)}</p>` : ""}
  <ol class="print-steps">${steps.map((st, i) => `<li class="print-step">${st.qr ? `<figure class="print-qr">${st.qr}</figure>` : ""}<div><strong>${i + 1}. ${st.title}</strong><p>${st.text}</p></div></li>`).join("")}</ol></article>`;
  bindBackLink();
  document.getElementById("print-btn").addEventListener("click", () => window.print());
  document.getElementById("print-mode").addEventListener("change", e => navigate(`/print/${id}?mode=${e.target.value}`));
}

// ---------- demo ----------
// Demo mode walks through 생성 → 작성 → 확인 on the server PC, each step in its own named window.
// A window keeps its name while it navigates, so the step bar survives in-window navigation.
const DEMO_STEPS = [
  { win:"demo-edit", no:"①", label:"설문 생성" },
  { win:"demo-fill", no:"②", label:"설문 작성" },
  { win:"demo-results", no:"③", label:"설문 확인" }
];
const DEMO_HOME = "demo-home", PHONE_W = 420, PHONE_H = 820;
// Windows of the same browser tell each other about new responses and saved forms, so the demo updates live.
const channel = "BroadcastChannel" in window ? new BroadcastChannel("survey-desk") : null;
let demoFormId = null;

// Opening by name with an empty URL returns an already-open window as is (keeping unsaved edits there);
// it is only navigated when it shows a different page.
function openNamedWindow(name, url, features = "") {
  const w = window.open("", name, features);
  if (!w) { toast("팝업이 차단되었습니다. 주소창의 팝업 차단 아이콘에서 이 주소를 허용해 주세요."); return; }
  if (w.location.pathname !== new URL(url, location.href).pathname) w.location.href = url;
  w.focus();
}
// Editor on the left, the phone-sized respondent window in the middle, results on the right.
function demoWindowFeatures(step) {
  const { availLeft = 0, availTop = 0, availWidth:W, availHeight:H } = screen;
  const side = Math.max(360, Math.floor((W - PHONE_W) / 2));
  const [left, width, height] = [[0, side, H], [side, PHONE_W, Math.min(PHONE_H, H)], [side + PHONE_W, Math.max(360, W - side - PHONE_W), H]][step];
  return `popup,left=${availLeft + left},top=${availTop},width=${width},height=${height}`;
}
async function renderDemo() {
  window.name = DEMO_HOME;
  const { forms } = await api("/api/admin/forms");
  const form = forms.find(f => f.id === demoFormId) || forms.find(f => f.status === "published") || forms[0];
  demoFormId = form?.id || null;
  const head = `${BACK_LINK}<div class="page-head"><div><h1>시연 모드</h1><p>서버 PC 한 대에서 진료 전 문진의 생성 → 작성 → 확인을 각각 창으로 열어 봅니다. QR 없이 진행합니다.</p></div></div>`;
  if (!form) {
    app.innerHTML = `${head}<section class="card empty"><strong>아직 만든 설문이 없습니다.</strong><p>진료 전 문진 설문을 만들어 시연을 시작하세요.</p><button class="btn" id="demo-new">${ICON.plus}새 설문 만들기</button></section>`;
  } else {
    const published = form.status === "published";
    const steps = [
      { desc:"문진 질문을 만들고 게시합니다. 설문 편집 화면이 새 창으로 열립니다.", rows:[["질문", `${form.questions.length}개`], ["상태", statusChip(form.status)]], btn:`${ICON.external}편집 창 열기`, url:`/edit/${form.id}` },
      { desc:"환자 화면을 휴대폰 크기 창으로 엽니다. 제출하면 8초 뒤 처음 화면으로 돌아가 다음 환자가 바로 작성할 수 있습니다.", rows:[["창 크기", `휴대폰 (${PHONE_W} × ${PHONE_H})`], ["응답 받기", published ? "가능" : "게시 후 가능"]], btn:`${ICON.phone}응답 창 열기`, url:`/f/${form.slug}?kiosk=1`, off:!published },
      { desc:"환자별 문진 응답과 요약을 봅니다. 응답이 제출되면 새로고침 없이 바로 반영됩니다.", rows:[["응답", `${form.responseCount}건`]], btn:`${ICON.chart}결과 창 열기`, url:`/results/${form.id}` }
    ];
    app.innerHTML = `${head}
    <section class="card demo-picker"><div class="field"><label for="demo-form">시연할 설문</label><select id="demo-form">${forms.map(f => `<option value="${f.id}" ${f.id === form.id ? "selected" : ""}>${esc(f.title)} · ${statusLabel(f.status)} · 응답 ${f.responseCount}건</option>`).join("")}</select></div><button type="button" class="btn secondary" id="demo-new">${ICON.plus}새 설문 만들기</button></section>
    <div class="demo-steps">${steps.map((s, i) => `<section class="card demo-step"><div class="demo-step-head"><span class="step-no" aria-hidden="true">${i + 1}</span><h2>${DEMO_STEPS[i].label}</h2></div><p class="muted small">${s.desc}</p><dl>${s.rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>${s.off ? `<div class="notice">${ICON.info}<span>① 편집 창에서 <strong>저장하고 게시하기</strong>를 누르면 열 수 있습니다.</span></div>` : ""}<button type="button" class="btn" data-demo-step="${i}" ${s.off ? "disabled" : ""}>${s.btn}</button></section>`).join("")}</div>
    <section class="card demo-layout"><div class="demo-map" aria-hidden="true"><span>① 편집</span><span>② 응답</span><span>③ 결과</span></div><div><h2>창 배치</h2><p>편집 창은 왼쪽, 응답 창은 가운데, 결과 창은 오른쪽에 열립니다.</p><p class="muted small">같은 버튼을 다시 누르면 이미 열린 창으로 이동합니다. 브라우저가 팝업을 막으면 주소창 오른쪽의 팝업 차단 아이콘에서 이 주소를 허용해 주세요.</p></div></section>`;
    document.getElementById("demo-form").addEventListener("change", e => { demoFormId = e.target.value; renderDemo(); });
    onClickAll("[data-demo-step]", el => { const i = Number(el.dataset.demoStep); openNamedWindow(DEMO_STEPS[i].win, steps[i].url, demoWindowFeatures(i)); });
  }
  bindBackLink();
  document.getElementById("demo-new").addEventListener("click", () => openCreateModal(async (created) => {
    demoFormId = created.id;
    closeModal();
    await renderDemo();
    toast("설문을 만들었습니다. ① 편집 창을 열어 질문을 확인하세요.");
  }));
}
// Thin bar under the top bar of each demo window, so the presenter can tell the windows apart.
function drawDemoBar() {
  const step = DEMO_STEPS.findIndex(s => s.win === window.name);
  if (step < 0) return;
  const bar = document.createElement("div");
  bar.className = "demo-bar";
  bar.innerHTML = `<strong class="demo-pill">시연</strong>${step === 1 ? '<span class="current">② 설문 작성</span><span>환자 화면</span>'
    : DEMO_STEPS.map((s, i) => `<span${i === step ? ' class="current"' : ""}>${s.no} ${s.label}</span>`).join('<span aria-hidden="true">→</span>') + '<button type="button" class="btn outline tiny" id="demo-home">시연 페이지로</button>'}`;
  document.querySelector(".topbar").after(bar);
  bar.querySelector("#demo-home")?.addEventListener("click", () => openNamedWindow(DEMO_HOME, "/demo"));
}
channel?.addEventListener("message", ({ data }) => {
  if (location.pathname === "/demo") { renderDemo().catch(() => {}); return; }
  if (data.type !== "response" || !results || getResultsId() !== results.data.form.id || data.slug !== results.data.form.slug) return;
  const { tab, query, page, selectedId } = results;
  renderResults(results.data.form.id, { tab, query, page, selectedId }).then(() => toast("새 응답 1건이 반영되었습니다."), () => {});
});

// ---------- results ----------
// `keep` carries view state (tab, search, page, selection) across a refresh.
async function renderResults(id, keep = {}) {
  const data = await api(`/api/admin/forms/${id}/results`);
  const total = data.responses.length;
  results = { data, numbered:data.responses.map((r, i) => ({ ...r, no:total - i })), tab:"summary", query:"", page:0, selectedId:null, ...keep };
  drawResults();
}
function drawResults() {
  const { data } = results, f = data.form;
  app.innerHTML = `${BACK_LINK}
  <div class="page-head"><div class="title-row"><h1>${esc(f.title)}</h1>${statusChip(f.status)}</div><div class="top-actions"><button class="btn secondary" id="scan-btn">${ICON.qr}응답 QR 스캔</button><button class="btn secondary" id="edit-form">설문 편집</button><button class="btn danger" id="cleanup-btn">응답 정리</button><button class="btn" id="export-csv">${ICON.download}CSV 내보내기</button></div></div>
  ${tabsHtml([["summary", "요약"], ["responses", `개별 응답 <span class="tab-count">${data.total}</span>`]], results.tab)}
  <div id="results-body"></div>`;
  bindBackLink();
  document.getElementById("scan-btn").addEventListener("click", openScanModal);
  document.getElementById("edit-form").addEventListener("click", () => navigate(`/edit/${f.id}`));
  document.getElementById("cleanup-btn").addEventListener("click", () => openCleanupModal(f, data.total));
  document.getElementById("export-csv").addEventListener("click", () => exportCsv(data));
  onClickAll("[data-tab]", el => setResultsTab(el.dataset.tab));
  drawResultsBody();
}
function setResultsTab(tab) {
  results.tab = tab;
  markTab(tab);
  drawResultsBody();
}
function drawResultsBody() {
  const body = document.getElementById("results-body");
  const f = results.data.form;
  if (results.tab === "summary") {
    const latest = results.numbered[0];
    body.innerHTML = `<div class="kpi-row"><div class="stat-card"><span>전체 응답</span><strong>${results.data.total}</strong></div><div class="stat-card"><span>최근 응답</span><strong class="stat-sm">${latest ? esc(fmtShort(latest.submittedAt)) : "-"}</strong></div><div class="stat-card"><span>질문 수</span><strong>${f.questions.length}</strong></div><div class="stat-card share-kpi">${qrSvg(formLink(f.slug), { size:56 })}<div><span>공유</span><button type="button" class="btn outline tiny" id="show-share">링크·QR 보기</button></div></div></div>
    <div class="stat-list">${f.questions.map(statHtml).join("") || '<div class="card empty">질문이 없습니다.</div>'}</div>`;
    // Inline style attributes are blocked by the CSP, so bar widths are set through the CSSOM.
    body.querySelectorAll("[data-pct]").forEach(el => { el.style.width = `${el.dataset.pct}%`; });
    document.getElementById("show-share").addEventListener("click", () => openShareModal(f));
    onClickAll("[data-show-all]", () => setResultsTab("responses"));
    return;
  }
  if (!results.numbered.length) { body.innerHTML = '<section class="card empty">아직 접수된 응답이 없습니다.</section>'; return; }
  body.innerHTML = `<div class="split"><section class="card split-list"><label for="r-search" class="label">응답 내용 검색</label><div class="search-box">${ICON.search}<input id="r-search" placeholder="예: 두통" value="${esc(results.query)}"></div><div id="resp-items"></div></section><section class="card split-main" id="resp-detail"></section></div>`;
  document.getElementById("r-search").addEventListener("input", e => { results.query = e.target.value; results.page = 0; results.selectedId = null; drawResponseList(); });
  document.getElementById("resp-items").addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.select) results.selectedId = b.dataset.select;
    else if (b.dataset.page) { results.page += Number(b.dataset.page); results.selectedId = filteredResponses()[results.page * PAGE_SIZE].id; }
    drawResponseList();
  });
  document.getElementById("resp-detail").addEventListener("click", e => {
    const b = e.target.closest("[data-step]");
    if (!b || b.disabled) return;
    const list = filteredResponses();
    const j = list.findIndex(r => r.id === results.selectedId) + Number(b.dataset.step);
    results.selectedId = list[j].id; results.page = Math.floor(j / PAGE_SIZE);
    drawResponseList();
  });
  drawResponseList();
}
function statHtml(q, i) {
  const answered = results.numbered.filter(r => !isEmpty(r.answers[q.id]));
  const n = answered.length;
  const head = (extra = "") => `<h2>${i + 1}. ${esc(q.title)}</h2><p class="muted small">${TYPE_LABELS[q.type]} · ${n}명 응답${extra}</p>`;
  if (!n) return `<section class="card">${head()}<p class="muted small">아직 응답이 없습니다.</p></section>`;
  if (q.type === "text" || q.type === "textarea") {
    return `<section class="card">${head(n > 3 ? " · 최근 3건" : "")}<ul class="text-answers">${answered.slice(0, 3).map(r => `<li><p>${esc(answerText(r.answers[q.id]))}</p><span class="muted small">응답 ${r.no} · ${esc(fmtShort(r.submittedAt))}</span></li>`).join("")}</ul>${n > 3 ? `<button type="button" class="link-btn" data-show-all>전체 ${n}건 보기${ICON.next}</button>` : ""}</section>`;
  }
  const count = (v) => answered.filter(r => Array.isArray(r.answers[q.id]) ? r.answers[q.id].map(String).includes(v) : String(r.answers[q.id]) === v).length;
  const rows = (pairs) => `<div class="bars">${pairs.map(([label, value]) => {
    const c = count(value), pct = Math.round(c / n * 100);
    return `<div class="bar-row${c ? "" : " zero"}"><span>${esc(label)}</span><div class="bar-track"><div class="bar-fill" data-pct="${pct}"></div></div><span class="bar-value"><strong>${c}</strong> ${pct}%</span></div>`;
  }).join("")}</div>`;
  if (q.type === "rating") {
    const avg = answered.reduce((s, r) => s + Number(r.answers[q.id]), 0) / n;
    return `<section class="card">${head()}<div class="rating-stat"><div class="avg"><span class="muted small">평균</span><strong>${avg.toFixed(1)}</strong><span class="muted small">/ 5점</span></div>${rows([5,4,3,2,1].map(v => [`${v}점`, String(v)]))}</div></section>`;
  }
  return `<section class="card">${head(q.type === "checkbox" ? " · 비율은 응답자 수 기준" : "")}${rows(q.options.map(o => [o, o]))}</section>`;
}
function filteredResponses() {
  const query = results.query.trim().toLowerCase();
  if (!query) return results.numbered;
  return results.numbered.filter(r => Object.values(r.answers).some(v => answerText(v).toLowerCase().includes(query)));
}
function answerHtml(q, v) {
  if (isEmpty(v)) return '<span class="muted">미응답</span>';
  if (q.type === "checkbox") return v.map(x => `<span class="chip">${esc(x)}</span>`).join("");
  if (q.type === "rating") return `<strong>${esc(v)}</strong> <span class="muted">/ 5점</span>`;
  if (q.type === "textarea") return `<div class="answer-text">${esc(v)}</div>`;
  return esc(answerText(v));
}
function drawResponseList() {
  const list = filteredResponses();
  const items = document.getElementById("resp-items"), detail = document.getElementById("resp-detail");
  if (!list.length) { items.innerHTML = '<p class="muted small">검색 결과가 없습니다.</p>'; detail.innerHTML = '<div class="empty">표시할 응답이 없습니다.</div>'; return; }
  let idx = list.findIndex(r => r.id === results.selectedId);
  if (idx < 0) { idx = 0; results.selectedId = list[0].id; results.page = 0; }
  const pages = Math.ceil(list.length / PAGE_SIZE), start = results.page * PAGE_SIZE, slice = list.slice(start, start + PAGE_SIZE);
  const questions = results.data.form.questions;
  const summary = (r) => questions.map(q => r.answers[q.id]).filter(v => !isEmpty(v)).slice(0, 3).map(answerText).join(" · ");
  items.innerHTML = `<ul class="resp-items">${slice.map(r => `<li><button type="button" class="resp-item" data-select="${r.id}" ${r.id === results.selectedId ? 'aria-current="true"' : ""}><strong>응답 ${r.no}</strong> <span class="muted small">· ${esc(fmtShort(r.submittedAt))}${r.source === "qr" ? " · QR 전달" : ""}</span><span class="resp-summary">${esc(summary(r))}</span></button></li>`).join("")}</ul>
  <div class="pager"><span class="muted small">${start + 1}–${start + slice.length} / ${list.length}건</span><div class="pager-btns"><button type="button" class="icon-btn" data-page="-1" aria-label="이전 페이지" ${results.page === 0 ? "disabled" : ""}>${ICON.back}</button><button type="button" class="icon-btn" data-page="1" aria-label="다음 페이지" ${results.page >= pages - 1 ? "disabled" : ""}>${ICON.next}</button></div></div>`;
  const r = list[idx];
  detail.innerHTML = `<div class="detail-head"><div><h2>응답 ${r.no}</h2><span class="muted small">${esc(fmtDate(r.submittedAt))} ${r.source === "qr" ? "응답 QR로 저장" : "링크로 제출"}${r.consented ? " · 동의함" : ""}</span></div><div class="pager-btns"><button type="button" class="btn secondary" data-step="-1" ${idx === 0 ? "disabled" : ""}>${ICON.back}이전</button><button type="button" class="btn secondary" data-step="1" ${idx === list.length - 1 ? "disabled" : ""}>다음${ICON.next}</button></div></div>
  <dl class="answer-dl">${questions.map((q, i) => `<div><dt>${i + 1}. ${esc(q.title)}</dt><dd>${answerHtml(q, r.answers[q.id])}</dd></div>`).join("")}</dl>`;
}
function openCleanupModal(form, total) {
  const today = new Date().toLocaleDateString("sv-SE"); // YYYY-MM-DD in local time
  const m = openModal(`<form id="cleanup-form">${modalHead("응답 정리")}
  <p class="muted small">보관 기간이 지난 응답을 삭제합니다. 삭제한 응답은 되돌릴 수 없으니 먼저 CSV로 내보내 두세요.</p>
  <fieldset class="choice-cards"><legend>삭제 범위</legend><div class="choice-grid"><label class="choice-card"><input type="radio" name="scope" value="before" checked><span><strong>날짜 이전 응답</strong><small>기준 날짜 0시 전에 접수된 응답</small></span></label><label class="choice-card"><input type="radio" name="scope" value="all"><span><strong>전체 응답</strong><small>${total}건 모두</small></span></label></div></fieldset>
  <div class="field"><label for="cleanup-date">기준 날짜</label><input class="input" type="date" id="cleanup-date" name="before" max="${today}"></div>
  <div class="modal-actions"><button type="button" class="btn secondary" data-close>취소</button><button type="submit" class="btn danger">삭제</button></div></form>`);
  m.querySelector("#cleanup-form").addEventListener("submit", async e => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget), all = fd.get("scope") === "all", before = fd.get("before");
    if (!all && !before) { toast("기준 날짜를 선택해 주세요."); return; }
    if (!confirm(all ? `이 설문의 응답 ${total}건을 모두 삭제할까요?` : `${before} 이전에 접수된 응답을 삭제할까요?`)) return;
    try {
      const r = await api(`/api/admin/forms/${form.id}/responses/delete`, "POST", all ? { all:true } : { before });
      toast(`응답 ${r.deleted}건을 삭제했습니다.`);
      await renderResults(form.id);
    } catch (err) { toast(err.message); }
  });
}
function exportCsv(data) {
  const { questions } = data.form;
  const cols = ["응답 ID", "제출 시각", ...questions.map(q => q.title)];
  const rows = data.responses.map(r => [r.id, r.submittedAt, ...questions.map(q => answerText(r.answers[q.id]))]);
  // Prefix values Excel would run as formulas (CSV injection).
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  const csv = [cols, ...rows].map(row => row.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type:"text/csv;charset=utf-8" }));
  a.download = `survey-results-${data.form.slug}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
drawDemoBar();
render();
