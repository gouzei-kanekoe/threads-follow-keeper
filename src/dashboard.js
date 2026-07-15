import { strFromU8, unzipSync } from "./vendor/fflate.mjs";
import { CATEGORY_META, compareSnapshots, makeReportHtml, normalizeUsername } from "./core.mjs";
import { makeExcelWorkbook } from "./excel-export.mjs";
import { parseMetaEntries, repairMetaText } from "./meta-import.mjs";

const model = globalThis.TFKDataModel;
const MAX_ARCHIVE_BYTES = 250 * 1024 * 1024;
const MAX_ENTRY_BYTES = 30 * 1024 * 1024;
const MAX_RELEVANT_BYTES = 80 * 1024 * 1024;
const VIEW_ORDER = ["guide", "upload", "confirm", "results"];

const elements = {
  themeSelect: document.querySelector("#theme-select"),
  bbsClock: document.querySelector("#bbs-clock"),
  bbsPath: document.querySelector("#bbs-path"),
  progressSteps: document.querySelector("#progress-steps"),
  guideView: document.querySelector("#guide-view"),
  uploadView: document.querySelector("#upload-view"),
  confirmView: document.querySelector("#confirm-view"),
  resultsView: document.querySelector("#results-view"),
  guideNext: document.querySelector("#guide-next"),
  uploadBack: document.querySelector("#upload-back"),
  dropZone: document.querySelector("#drop-zone"),
  importFiles: document.querySelector("#import-files"),
  loadingCard: document.querySelector("#loading-card"),
  loadingTitle: document.querySelector("#loading-title"),
  loadingDetail: document.querySelector("#loading-detail"),
  uploadError: document.querySelector("#upload-error"),
  confirmQuestion: document.querySelector("#confirm-question"),
  importProfile: document.querySelector("#import-profile"),
  profileHelp: document.querySelector("#profile-help"),
  importDate: document.querySelector("#import-date"),
  importFileCount: document.querySelector("#import-file-count"),
  importFollowingCount: document.querySelector("#import-following-count"),
  importFollowersCount: document.querySelector("#import-followers-count"),
  importSourceFiles: document.querySelector("#import-source-files"),
  importSamples: document.querySelector("#import-samples"),
  importWarning: document.querySelector("#import-warning"),
  confirmBack: document.querySelector("#confirm-back"),
  confirmImport: document.querySelector("#confirm-import"),
  resultProfile: document.querySelector("#result-profile"),
  settlementTime: document.querySelector("#settlement-time"),
  sourceTime: document.querySelector("#source-time"),
  profileSelect: document.querySelector("#profile-select"),
  exportHtml: document.querySelector("#export-html"),
  exportExcel: document.querySelector("#export-excel"),
  newSettlement: document.querySelector("#new-settlement"),
  followingTotal: document.querySelector("#following-total"),
  followersTotal: document.querySelector("#followers-total"),
  notFollowingBackTotal: document.querySelector("#not-following-back-total"),
  mutualTotal: document.querySelector("#mutual-total"),
  search: document.querySelector("#search"),
  categoryTabs: document.querySelector("#category-tabs"),
  listTitle: document.querySelector("#list-title"),
  listDescription: document.querySelector("#list-description"),
  visibleCount: document.querySelector("#visible-count"),
  accountList: document.querySelector("#account-list"),
  deleteProfile: document.querySelector("#delete-profile"),
  toast: document.querySelector("#toast")
};

const countElements = {
  notFollowingBack: document.querySelector("#count-not-following-back"),
  youDontFollowBack: document.querySelector("#count-you-dont-follow-back"),
  mutual: document.querySelector("#count-mutual"),
  following: document.querySelector("#count-following"),
  followers: document.querySelector("#count-followers")
};

let profiles = {};
let currentProfile = "";
let currentDataset = null;
let currentImport = null;
let currentCategory = "notFollowingBack";
let currentComparison = compareSnapshots(null, null);
let currentTheme = "light";
let toastTimer = null;

elements.themeSelect.addEventListener("change", async () => {
  currentTheme = normalizeTheme(elements.themeSelect.value);
  applyTheme(currentTheme);
  await chrome.storage.local.set({ tfkTheme: currentTheme });
});
elements.guideNext.addEventListener("click", () => showView("upload"));
elements.uploadBack.addEventListener("click", () => showView("guide"));
elements.confirmBack.addEventListener("click", resetUpload);
elements.confirmImport.addEventListener("click", confirmOfficialImport);
elements.importProfile.addEventListener("input", updateConfirmQuestion);
elements.importFiles.addEventListener("change", () => importSelectedFiles(elements.importFiles.files));
elements.dropZone.addEventListener("click", (event) => {
  if (event.target.closest("label")) return;
  elements.importFiles.click();
});
elements.dropZone.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  elements.importFiles.click();
});
for (const type of ["dragenter", "dragover"]) {
  elements.dropZone.addEventListener(type, (event) => {
    event.preventDefault();
    elements.dropZone.classList.add("dragover");
  });
}
for (const type of ["dragleave", "drop"]) {
  elements.dropZone.addEventListener(type, (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove("dragover");
  });
}
elements.dropZone.addEventListener("drop", (event) => importSelectedFiles(event.dataTransfer?.files));
elements.profileSelect.addEventListener("change", () => selectProfile(elements.profileSelect.value));
elements.exportHtml.addEventListener("click", exportHtmlReport);
elements.exportExcel.addEventListener("click", exportExcelReport);
elements.newSettlement.addEventListener("click", () => showView("guide"));
elements.search.addEventListener("input", renderAccountList);
elements.categoryTabs.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-category]");
  if (!button) return;
  currentCategory = button.dataset.category;
  for (const tab of elements.categoryTabs.querySelectorAll("button")) tab.classList.toggle("active", tab === button);
  renderAccountList();
});
elements.deleteProfile.addEventListener("click", deleteCurrentProfile);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.tfkTheme) {
    currentTheme = normalizeTheme(changes.tfkTheme.newValue);
    applyTheme(currentTheme);
  }
});

initialize().catch((error) => showToast(friendlyError(error)));

async function initialize() {
  updateBbsClock();
  setInterval(updateBbsClock, 30_000);
  const stored = await chrome.storage.local.get(["tfkProfiles", "tfkActiveProfile", "tfkTheme"]);
  currentTheme = normalizeTheme(stored.tfkTheme);
  applyTheme(currentTheme);
  const migration = model.migrateProfiles(stored.tfkProfiles || {});
  profiles = migration.profiles;
  const repairedNames = repairStoredDisplayNames(profiles);
  if (migration.changed || repairedNames) await chrome.storage.local.set({ tfkProfiles: profiles });

  const available = availableProfiles();
  const params = new URLSearchParams(location.search);
  const requestedProfile = normalizeUsername(params.get("profile"));
  const requestedView = params.get("view") === "results" ? "results" : "guide";
  currentProfile = [requestedProfile, stored.tfkActiveProfile, available[0]].find((profile) => profile && profiles[profile]) || "";

  if (requestedView === "results" && currentProfile) {
    await selectProfile(currentProfile, false);
    showView("results");
  } else {
    showView("guide");
    if (requestedView === "results") showToast("尚無結算資料，請先匯入官方 ZIP。");
  }
}

function availableProfiles() {
  return Object.keys(profiles)
    .filter((profile) => Boolean(model.getOfficialDataset(profiles[profile])))
    .sort((left, right) => left.localeCompare(right, "en", { sensitivity: "base" }));
}

function showView(name) {
  const safeName = VIEW_ORDER.includes(name) ? name : "guide";
  for (const view of VIEW_ORDER) elements[`${view}View`].classList.toggle("hidden", view !== safeName);
  const index = VIEW_ORDER.indexOf(safeName);
  for (const item of elements.progressSteps.querySelectorAll("li")) {
    const itemIndex = VIEW_ORDER.indexOf(item.dataset.step);
    item.classList.toggle("active", itemIndex <= index);
    item.classList.toggle("current", itemIndex === index);
    if (itemIndex === index) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  }
  const params = new URLSearchParams({ view: safeName });
  if (safeName === "results" && currentProfile) params.set("profile", currentProfile);
  history.replaceState(null, "", `?${params.toString()}`);
  updateBbsPath(safeName);
  scrollTo({ top: 0, behavior: "smooth" });
}

function resetUpload() {
  currentImport = null;
  elements.importFiles.value = "";
  elements.uploadError.classList.add("hidden");
  elements.dropZone.classList.remove("hidden");
  elements.loadingCard.classList.add("hidden");
  showView("upload");
}

async function importSelectedFiles(fileList) {
  const files = [...(fileList || [])];
  if (files.length === 0) return;
  const invalid = files.find((file) => !/\.zip$/i.test(file.name));
  if (invalid) {
    showUploadError(`只接受 Meta 官方 ZIP；「${invalid.name}」不是 ZIP 檔。`);
    return;
  }

  elements.uploadError.classList.add("hidden");
  elements.dropZone.classList.add("hidden");
  elements.loadingCard.classList.remove("hidden");
  elements.loadingTitle.textContent = files.length > 1 ? `正在讀取 ${files.length} 個官方 ZIP…` : `正在讀取 ${files[0].name}…`;
  elements.loadingDetail.textContent = "正在本機尋找 Threads 的 followers 與 following 名單。";
  await nextPaint();

  try {
    const entries = await readImportEntries(files);
    const exportDate = newestFileDate(files);
    currentImport = parseMetaEntries(entries, { exportDate });
    if (!currentImport.complete) {
      throw new Error("ZIP 內未同時找到 Threads 的 followers 與 following 名單。請重新匯出，並確認有選取 Threads 資料。");
    }
    renderImportPreview(currentImport);
    showView("confirm");
  } catch (error) {
    currentImport = null;
    elements.loadingCard.classList.add("hidden");
    elements.dropZone.classList.remove("hidden");
    showUploadError(friendlyImportError(error));
  }
}

async function readImportEntries(files) {
  const entries = [];
  const limitError = () => new Error("官方 ZIP 的可讀內容超過 80 MB 安全解析上限。");
  let declaredBytes = 0;
  let relevantBytes = 0;
  for (const file of files) {
    if (file.size > MAX_ARCHIVE_BYTES) throw new Error(`${file.name} 超過 250 MB 安全上限。`);
    let unpacked;
    let declaredLimitHit = false;
    try {
      unpacked = unzipSync(new Uint8Array(await file.arrayBuffer()), {
        filter: (entry) => {
          if (!/\.(json|html?)$/i.test(entry.name)) return false;
          const size = Number(entry.originalSize || 0);
          if (size > MAX_ENTRY_BYTES) return false;
          // Count declared sizes before inflating so a crafted ZIP full of
          // near-limit entries cannot exhaust memory ahead of the post-check.
          if (declaredBytes + size > MAX_RELEVANT_BYTES) {
            declaredLimitHit = true;
            throw limitError();
          }
          declaredBytes += size;
          return true;
        }
      });
    } catch (error) {
      if (declaredLimitHit) throw error;
      throw new Error(`${file.name} 無法解壓；檔案可能損壞或使用密碼加密。請重新從 Meta 下載官方 ZIP。`);
    }
    for (const [name, bytes] of Object.entries(unpacked)) {
      relevantBytes += bytes.length;
      if (bytes.length > MAX_ENTRY_BYTES || relevantBytes > MAX_RELEVANT_BYTES) throw limitError();
      entries.push({ name: `${file.name}/${name}`, text: strFromU8(bytes), lastModified: file.lastModified });
    }
  }
  if (entries.length === 0) throw new Error("ZIP 內找不到 JSON 或 HTML 資料。請確認這是 Meta 官方匯出檔。");
  return entries;
}

function renderImportPreview(result) {
  const inferred = result.profileCandidates[0] || currentProfile || "";
  elements.importProfile.value = inferred;
  elements.profileHelp.textContent = inferred
    ? "我們從官方 ZIP 推測出這個帳號；請再核對一次。"
    : "官方 ZIP 沒有提供可辨識的帳號名稱，請手動輸入。";
  elements.importDate.textContent = formatDate(result.exportDate);
  elements.importFileCount.textContent = `${result.sourceFiles.length.toLocaleString("zh-Hant")} 份`;
  elements.importFollowingCount.textContent = result.following.length.toLocaleString("zh-Hant");
  elements.importFollowersCount.textContent = result.followers.length.toLocaleString("zh-Hant");
  elements.importSourceFiles.replaceChildren(...result.sourceFiles.map((file) => {
    const item = document.createElement("li");
    item.textContent = compactPath(file);
    return item;
  }));
  const samples = [...result.following.slice(0, 4), ...result.followers.slice(0, 4)].map((account) => `@${account.username}`);
  elements.importSamples.textContent = [...new Set(samples)].join("、") || "名單為空";
  const warnings = [...result.warnings];
  elements.importWarning.classList.toggle("hidden", warnings.length === 0);
  elements.importWarning.textContent = warnings.join(" ");
  elements.confirmImport.disabled = false;
  updateConfirmQuestion();
}

function updateConfirmQuestion() {
  const profile = normalizeUsername(elements.importProfile.value);
  elements.confirmQuestion.textContent = profile
    ? `是否讀取帳號 @${profile} 的資料？`
    : "這份資料要存到哪個帳號？";
}

async function confirmOfficialImport() {
  if (!currentImport?.complete) return;
  const profile = normalizeUsername(elements.importProfile.value);
  if (!/^[a-z0-9._]{1,64}$/i.test(profile)) {
    elements.importWarning.textContent = "請輸入正確的 Threads @帳號，只能包含英文字母、數字、句點或底線。";
    elements.importWarning.classList.remove("hidden");
    elements.importProfile.focus();
    return;
  }

  elements.confirmImport.disabled = true;
  const settledAt = new Date().toISOString();
  const capturedAt = currentImport.exportDate || settledAt;
  const makeSnapshot = (accounts) => ({ capturedAt, complete: true, quality: "official", finishReason: "meta-export", total: accounts.length, accounts });
  profiles[profile] = model.setOfficialDataset(profiles[profile] || {}, {
    importedAt: settledAt,
    settledAt,
    exportDate: capturedAt,
    sourceFiles: currentImport.sourceFiles,
    following: makeSnapshot(currentImport.following),
    followers: makeSnapshot(currentImport.followers)
  });
  await chrome.storage.local.set({ tfkProfiles: profiles, tfkActiveProfile: profile });
  currentProfile = profile;
  currentImport = null;
  await selectProfile(profile, false);
  elements.confirmImport.disabled = false;
  showView("results");
  showToast(`@${profile} 已在本機完成結算。`);
}

async function selectProfile(profile, persist = true) {
  if (!profiles[profile]) return;
  currentProfile = profile;
  currentDataset = model.getOfficialDataset(profiles[profile]);
  currentComparison = compareSnapshots(currentDataset?.following, currentDataset?.followers);
  renderResults();
  if (persist) await chrome.storage.local.set({ tfkActiveProfile: profile });
}

function renderResults() {
  const available = availableProfiles();
  elements.profileSelect.replaceChildren(...available.map((profile) => {
    const option = document.createElement("option");
    option.value = profile;
    option.textContent = `@${profile}`;
    return option;
  }));
  elements.profileSelect.value = currentProfile;
  elements.profileSelect.disabled = available.length < 2;
  elements.resultProfile.textContent = `@${currentProfile}`;
  elements.settlementTime.textContent = `結算日期與時間：${formatDate(currentDataset?.settledAt || currentDataset?.importedAt)}`;
  elements.sourceTime.textContent = `官方資料日期：${formatDate(currentDataset?.exportDate)}`;
  elements.followingTotal.textContent = currentComparison.following.length.toLocaleString("zh-Hant");
  elements.followersTotal.textContent = currentComparison.followers.length.toLocaleString("zh-Hant");
  elements.notFollowingBackTotal.textContent = currentComparison.notFollowingBack.length.toLocaleString("zh-Hant");
  elements.mutualTotal.textContent = currentComparison.mutual.length.toLocaleString("zh-Hant");
  for (const [category, element] of Object.entries(countElements)) {
    element.textContent = currentComparison[category].length.toLocaleString("zh-Hant");
  }
  renderAccountList();
}

function renderAccountList() {
  const meta = CATEGORY_META[currentCategory];
  const query = elements.search.value.trim().toLocaleLowerCase();
  const accounts = currentComparison[currentCategory].filter((account) => {
    const haystack = `${account.displayName || ""} @${account.username}`.toLocaleLowerCase();
    return !query || haystack.includes(query);
  });
  elements.listTitle.textContent = meta.label;
  elements.listDescription.textContent = meta.description;
  elements.visibleCount.textContent = `${accounts.length.toLocaleString("zh-Hant")} 個帳號`;
  const fragment = document.createDocumentFragment();
  accounts.forEach((account, index) => fragment.append(createAccountCard(account, index)));
  if (accounts.length === 0) {
    const empty = document.createElement("p");
    empty.className = "list-empty";
    empty.textContent = query ? "找不到符合搜尋條件的帳號。" : "這一組目前沒有帳號。";
    fragment.append(empty);
  }
  elements.accountList.replaceChildren(fragment);
}

function createAccountCard(account, index) {
  const link = document.createElement("a");
  link.className = "account-card";
  link.href = `https://www.threads.com/@${encodeURIComponent(account.username)}`;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const marker = document.createElement("span");
  marker.className = "bbs-only bbs-row-marker";
  marker.textContent = "●";
  const rowIndex = document.createElement("span");
  rowIndex.className = "bbs-only bbs-row-index";
  rowIndex.textContent = String(index + 1).padStart(3, " ");
  const copy = document.createElement("span");
  copy.className = "account-copy";
  const name = document.createElement("strong");
  name.textContent = account.displayName || `@${account.username}`;
  const username = document.createElement("span");
  username.textContent = `@${account.username}`;
  const arrow = document.createElement("span");
  arrow.className = "arrow";
  arrow.textContent = "↗";
  copy.append(name, username);
  link.append(marker, rowIndex, copy, arrow);
  return link;
}

function updateBbsClock() {
  if (!elements.bbsClock) return;
  elements.bbsClock.textContent = new Intl.DateTimeFormat("zh-Hant", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date());
}

function updateBbsPath(view) {
  if (!elements.bbsPath) return;
  const paths = {
    guide: "/主選單/官方資料/下載教學",
    upload: "/主選單/官方資料/上傳 ZIP",
    confirm: "/主選單/官方資料/確認帳號",
    results: `/主選單/互追結算/${currentProfile ? `@${currentProfile}` : "名單"}`
  };
  elements.bbsPath.textContent = paths[view] || paths.guide;
}

function exportHtmlReport() {
  if (!currentProfile || !currentDataset) return;
  const html = makeReportHtml({
    profile: currentProfile,
    followingSnapshot: currentDataset.following,
    followersSnapshot: currentDataset.followers,
    datasetSource: "official",
    datasetLabel: model.sourceLabel(),
    datasetDate: currentDataset.exportDate,
    settledAt: currentDataset.settledAt || currentDataset.importedAt,
    theme: currentTheme
  });
  downloadBlob(new Blob([html], { type: "text/html;charset=utf-8" }), reportFilename("html"));
  showToast("已匯出可離線搜尋的 HTML 備份。");
}

function exportExcelReport() {
  if (!currentProfile || !currentDataset) return;
  const workbook = makeExcelWorkbook({
    profile: currentProfile,
    dataset: currentDataset,
    comparison: currentComparison
  });
  downloadBlob(new Blob([workbook], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), reportFilename("xlsx"));
  showToast("已匯出 Excel 活頁簿，包含摘要與五份分類名單。");
}

async function deleteCurrentProfile() {
  if (!currentProfile) return;
  const confirmed = confirm(`確定刪除 @${currentProfile} 的本機結算嗎？\n\n這不會影響 Threads 上的任何資料。`);
  if (!confirmed) return;
  const deleted = currentProfile;
  delete profiles[currentProfile];
  const available = availableProfiles();
  currentProfile = available[0] || "";
  await chrome.storage.local.set({ tfkProfiles: profiles, tfkActiveProfile: currentProfile });
  if (currentProfile) {
    await selectProfile(currentProfile, false);
    showView("results");
  } else {
    currentDataset = null;
    currentComparison = compareSnapshots(null, null);
    showView("guide");
  }
  showToast(`已刪除 @${deleted} 的本機結算。`);
}

function repairStoredDisplayNames(profileMap) {
  let changed = false;
  for (const profile of Object.values(profileMap || {})) {
    const dataset = model.getOfficialDataset(profile);
    for (const snapshot of [dataset?.following, dataset?.followers]) {
      for (const account of snapshot?.accounts || []) {
        const repaired = repairMetaText(account.displayName).trim();
        if (repaired === account.displayName) continue;
        account.displayName = repaired;
        changed = true;
      }
    }
  }
  return changed;
}

function showUploadError(message) {
  elements.uploadError.textContent = message;
  elements.uploadError.classList.remove("hidden");
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function reportFilename(extension) {
  const safe = normalizeUsername(currentProfile).replace(/[^a-z0-9._-]+/gi, "-") || "threads-user";
  const date = new Date(currentDataset?.settledAt || Date.now()).toISOString().slice(0, 10);
  return `threads-${safe}-settlement-${date}.${extension}`;
}

function compactPath(value) {
  const parts = String(value || "").replaceAll("\\", "/").split("/");
  return parts.slice(-4).join("/");
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  elements.themeSelect.value = theme;
}

function normalizeTheme(value) {
  return ["light", "dark", "win95", "bbs"].includes(value) ? value : "light";
}

function newestFileDate(files) {
  const newest = files.map((file) => Number(file.lastModified || 0)).sort((a, b) => b - a)[0];
  return newest ? new Date(newest).toISOString() : new Date().toISOString();
}

function formatDate(value) {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "日期不明";
  return new Intl.DateTimeFormat("zh-Hant", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function friendlyImportError(error) {
  const message = friendlyError(error);
  if (/invalid zip|unexpected EOF|invalid distance/i.test(message)) return "ZIP 無法讀取；可能損壞或使用密碼加密。請重新從 Meta 下載。";
  return message;
}

function friendlyError(error) {
  return error instanceof Error ? error.message : String(error || "發生未預期的錯誤。");
}

function showToast(message) {
  clearTimeout(toastTimer);
  elements.toast.textContent = message;
  elements.toast.classList.remove("hidden");
  toastTimer = setTimeout(() => elements.toast.classList.add("hidden"), 5000);
}

function nextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
