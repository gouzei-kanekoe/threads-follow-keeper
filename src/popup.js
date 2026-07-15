const elements = {
  themeSelect: document.querySelector("#theme-select"),
  bbsClock: document.querySelector("#bbs-clock"),
  statusTitle: document.querySelector("#status-title"),
  statusDetail: document.querySelector("#status-detail"),
  startImport: document.querySelector("#start-import"),
  openResults: document.querySelector("#open-results"),
  resultHint: document.querySelector("#result-hint"),
  notice: document.querySelector("#notice")
};

let latestProfile = "";

elements.startImport.addEventListener("click", () => openDashboard("guide"));
elements.openResults.addEventListener("click", () => openDashboard("results"));
elements.themeSelect.addEventListener("change", async () => {
  const theme = normalizeTheme(elements.themeSelect.value);
  applyTheme(theme);
  await chrome.storage.local.set({ tfkTheme: theme });
});

initialize().catch((error) => {
  elements.notice.textContent = error instanceof Error ? error.message : String(error || "無法讀取本機資料。");
});

async function initialize() {
  updateBbsClock();
  setInterval(updateBbsClock, 30_000);
  const stored = await chrome.storage.local.get(["tfkProfiles", "tfkActiveProfile", "tfkTheme"]);
  applyTheme(normalizeTheme(stored.tfkTheme));
  const migration = TFKDataModel.migrateProfiles(stored.tfkProfiles || {});
  if (migration.changed) await chrome.storage.local.set({ tfkProfiles: migration.profiles });

  const officialProfiles = Object.entries(migration.profiles)
    .filter(([, profile]) => Boolean(TFKDataModel.getOfficialDataset(profile)))
    .sort((left, right) => {
      const leftDate = TFKDataModel.getOfficialDataset(left[1])?.settledAt || "";
      const rightDate = TFKDataModel.getOfficialDataset(right[1])?.settledAt || "";
      return rightDate.localeCompare(leftDate);
    });

  latestProfile = officialProfiles.some(([profile]) => profile === stored.tfkActiveProfile)
    ? stored.tfkActiveProfile
    : officialProfiles[0]?.[0] || "";

  if (!latestProfile) {
    elements.statusTitle.textContent = "尚未建立結算";
    elements.statusDetail.textContent = "先下載 Meta 官方 Threads ZIP";
    elements.openResults.disabled = true;
    elements.resultHint.textContent = "首次使用，尚無資料";
    return;
  }

  const dataset = TFKDataModel.getOfficialDataset(migration.profiles[latestProfile]);
  elements.statusTitle.textContent = `已儲存 @${latestProfile}`;
  elements.statusDetail.textContent = `結算於 ${formatDate(dataset?.settledAt || dataset?.importedAt)}`;
  elements.openResults.disabled = false;
  elements.resultHint.textContent = `開啟 @${latestProfile} 的本機結果`;
}

function updateBbsClock() {
  if (!elements.bbsClock) return;
  elements.bbsClock.textContent = new Intl.DateTimeFormat("zh-Hant", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(new Date());
}

function openDashboard(view) {
  const params = new URLSearchParams({ view });
  if (view === "results" && latestProfile) params.set("profile", latestProfile);
  chrome.tabs.create({ url: chrome.runtime.getURL(`dashboard.html?${params.toString()}`) });
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  elements.themeSelect.value = theme;
}

function normalizeTheme(value) {
  return ["light", "dark", "win95", "bbs"].includes(value) ? value : "light";
}

function formatDate(value) {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "日期不明";
  return new Intl.DateTimeFormat("zh-Hant", { dateStyle: "short", timeStyle: "short" }).format(date);
}
