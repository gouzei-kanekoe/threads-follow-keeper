export const CATEGORY_META = {
  notFollowingBack: {
    label: "對方沒回追",
    description: "你有追蹤，但對方目前不在粉絲名單內。"
  },
  youDontFollowBack: {
    label: "你沒回追",
    description: "對方有追蹤你，但你目前沒有追蹤對方。"
  },
  mutual: {
    label: "互相追蹤",
    description: "同時出現在追蹤中與粉絲名單。"
  },
  following: {
    label: "全部追蹤中",
    description: "Meta 官方 ZIP 中的完整追蹤中名單。"
  },
  followers: {
    label: "全部粉絲",
    description: "Meta 官方 ZIP 中的完整粉絲名單。"
  }
};

export function normalizeUsername(value) {
  return String(value || "").trim().replace(/^@+/, "").toLocaleLowerCase("en-US");
}

export function profileFromUrl(value) {
  try {
    const url = new URL(value);
    if (!/(^|\.)threads\.(com|net)$/i.test(url.hostname)) return "";
    const match = url.pathname.match(/^\/@([^/?#]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : "";
  } catch {
    return "";
  }
}

export function compareSnapshots(followingSnapshot, followersSnapshot) {
  const following = uniqueAccounts(followingSnapshot?.accounts || []);
  const followers = uniqueAccounts(followersSnapshot?.accounts || []);
  const followingKeys = new Set(following.map((account) => normalizeUsername(account.username)));
  const followerKeys = new Set(followers.map((account) => normalizeUsername(account.username)));
  const combined = new Map();

  for (const account of [...followers, ...following]) {
    const key = normalizeUsername(account.username);
    combined.set(key, mergeAccount(combined.get(key), account));
  }

  const fromKeys = (keys) => [...keys]
    .map((key) => combined.get(key))
    .filter(Boolean)
    .sort(compareAccounts);

  return {
    notFollowingBack: fromKeys([...followingKeys].filter((key) => !followerKeys.has(key))),
    youDontFollowBack: fromKeys([...followerKeys].filter((key) => !followingKeys.has(key))),
    mutual: fromKeys([...followingKeys].filter((key) => followerKeys.has(key))),
    following: following.sort(compareAccounts),
    followers: followers.sort(compareAccounts)
  };
}

export function makeReportHtml({
  profile,
  followingSnapshot,
  followersSnapshot,
  datasetLabel = "Meta 官方 ZIP",
  datasetDate = "",
  settledAt = new Date().toISOString(),
  generatedAt = new Date().toISOString(),
  theme = "light"
}) {
  const comparison = compareSnapshots(followingSnapshot, followersSnapshot);
  const safeProfile = normalizeUsername(profile) || "threads-user";
  const safeTheme = ["light", "dark", "win95", "bbs"].includes(theme) ? theme : "light";
  const sections = Object.entries(CATEGORY_META).map(([key, meta]) => {
    const accounts = comparison[key];
    return `
      <section class="report-section" data-section="${key}">
        <div class="section-heading">
          <div><p class="eyebrow">${escapeHtml(meta.label)}</p><h2>${accounts.length.toLocaleString("zh-Hant")} 個帳號</h2></div>
          <p>${escapeHtml(meta.description)}</p>
        </div>
        <div class="account-grid">
          <div class="bbs-only bbs-list-header"><span>狀態</span><span>編號</span><span>帳號</span><span>顯示名稱</span></div>
          ${accounts.map((account, index) => accountCardHtml(account, index)).join("\n") || '<p class="empty">這一組目前沒有帳號。</p>'}
        </div>
      </section>`;
  }).join("\n");

  return `<!doctype html>
<html lang="zh-Hant" data-theme="${safeTheme}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>@${escapeHtml(safeProfile)} 的 Threads 互追結算</title>
  <style>
    :root{color-scheme:light;--bg:#f3f1eb;--panel:#fff;--panel2:#f8f7f3;--ink:#191918;--muted:#6c6a64;--line:#d7d3c9;--accent:#1a1a19;--accentInk:#fff;--radius:17px;--font:Inter,system-ui,-apple-system,"Noto Sans TC",sans-serif;--mono:Consolas,"Noto Sans Mono CJK TC",monospace}
    :root[data-theme="dark"]{color-scheme:dark;--bg:#151515;--panel:#222;--panel2:#1b1b1b;--ink:#f4f3ef;--muted:#aaa69f;--line:#414141;--accent:#f3f1eb;--accentInk:#171717}
    :root[data-theme="win95"]{--bg:#008080;--panel:#c0c0c0;--panel2:#fff;--ink:#000;--muted:#333;--line:#808080;--accent:#000080;--accentInk:#fff;--radius:0;--font:"MS Sans Serif",Tahoma,sans-serif}
    :root[data-theme="bbs"]{color-scheme:dark;--bg:#000;--panel:#000;--panel2:#000044;--ink:#c8c8c8;--muted:#8b8b8b;--line:#555;--accent:#00ffff;--accentInk:#000;--radius:0;--font:"Noto Sans Mono CJK TC","Microsoft JhengHei UI","Cascadia Mono",Consolas,monospace}
    *{box-sizing:border-box}.bbs-only{display:none}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 var(--font)}a{color:inherit}.shell{width:min(1140px,calc(100% - 32px));margin:auto;padding:54px 0 80px}
    .eyebrow{margin:0;color:var(--muted);font:800 11px/1.4 var(--mono);letter-spacing:.12em;text-transform:uppercase}h1{margin:8px 0 14px;font-size:clamp(38px,7vw,72px);line-height:.98;letter-spacing:-.055em}h2{letter-spacing:-.03em}
    .meta{margin:0;color:var(--muted)}.privacy{display:inline-block;margin:18px 0 0;padding:8px 11px;border:1px solid var(--line);border-radius:999px;background:var(--panel);font-size:12px;font-weight:750}
    .summary{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin-top:34px}.summary article{display:grid;padding:18px;border:1px solid var(--line);border-radius:var(--radius);background:var(--panel)}.summary span,.summary small{color:var(--muted)}.summary strong{margin:4px 0;font-size:36px;line-height:1}
    .toolbar{position:sticky;top:0;z-index:3;display:grid;grid-template-columns:minmax(220px,1fr) auto;gap:12px;margin-top:24px;padding:14px 0;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(12px)}
    input,select{width:100%;padding:12px 15px;border:1px solid var(--line);border-radius:999px;outline:none;background:var(--panel);color:var(--ink);font:inherit}select{width:auto;padding-right:38px}input:focus,select:focus{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}
    .report-section{margin-top:36px;scroll-margin-top:88px}.section-heading{display:flex;align-items:end;justify-content:space-between;gap:20px;padding-bottom:12px;border-bottom:1px solid var(--line)}.section-heading h2{margin:3px 0 0;font-size:25px}.section-heading>p{max-width:430px;margin:0;color:var(--muted)}
    .account-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:9px;padding-top:14px}.account{display:flex;min-width:0;align-items:center;justify-content:space-between;gap:14px;padding:14px;border:1px solid var(--line);border-radius:var(--radius);background:var(--panel);text-decoration:none}.account:hover{border-color:var(--accent);transform:translateY(-1px)}.account-copy{display:grid;min-width:0}.display-name,.username{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.display-name{font-weight:760}.username{color:var(--muted);font-size:12px}.arrow{color:var(--muted)}.empty{color:var(--muted)}.hidden{display:none!important}
    footer{margin-top:70px;padding-top:18px;border-top:1px solid var(--line);color:var(--muted)}
    :root[data-theme="win95"] .summary article,:root[data-theme="win95"] .account,:root[data-theme="win95"] input,:root[data-theme="win95"] select{border-top:2px solid #fff;border-left:2px solid #fff;border-right:2px solid #404040;border-bottom:2px solid #404040}
    :root[data-theme="bbs"] .bbs-only{display:block}:root[data-theme="bbs"] body{background:#000;font-size:14px;line-height:1.4}:root[data-theme="bbs"] .shell{width:min(1120px,calc(100% - 16px));padding:0 0 54px}
    :root[data-theme="bbs"] .bbs-sitebar,:root[data-theme="bbs"] .bbs-path,:root[data-theme="bbs"] .bbs-commandbar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 8px;background:#0000aa;color:#fff;font-size:12px}:root[data-theme="bbs"] .bbs-sitebar strong,:root[data-theme="bbs"] .bbs-path span:last-child{color:#ffff00}:root[data-theme="bbs"] .bbs-sitebar span,:root[data-theme="bbs"] .bbs-path span:first-child{color:#00ffff}
    :root[data-theme="bbs"] header{padding:12px 8px;border-bottom:1px solid #555}:root[data-theme="bbs"] .eyebrow{color:#00ff00;letter-spacing:0}:root[data-theme="bbs"] .eyebrow:before{content:"※ ";color:#ffff00}:root[data-theme="bbs"] h1{margin:6px 0;color:#fff;font-size:clamp(28px,5vw,42px);line-height:1.2;letter-spacing:0;text-shadow:none}:root[data-theme="bbs"] .meta{color:#c8c8c8}:root[data-theme="bbs"] .privacy{margin:8px 0 0;padding:0;border:0;border-radius:0;background:#000;color:#00ff00}
    :root[data-theme="bbs"] .summary{grid-template-columns:repeat(4,1fr);gap:0;margin:0;border-bottom:1px solid #555}:root[data-theme="bbs"] .summary article{padding:7px 9px;border:0;border-right:1px solid #555;border-radius:0;background:#000}:root[data-theme="bbs"] .summary article:last-child{border-right:0}:root[data-theme="bbs"] .summary span{color:#00ffff}:root[data-theme="bbs"] .summary small{color:#8b8b8b}:root[data-theme="bbs"] .summary strong{margin:2px 0;color:#ffff00;font-size:22px}
    :root[data-theme="bbs"] .toolbar{position:static;grid-template-columns:minmax(220px,1fr) auto;gap:6px;margin:0;padding:7px 8px;border-bottom:1px solid #555;background:#000;backdrop-filter:none}:root[data-theme="bbs"] input,:root[data-theme="bbs"] select{padding:5px 8px;border:1px solid #777;border-radius:0;background:#000;color:#fff;box-shadow:none}
    :root[data-theme="bbs"] .report-section{margin-top:12px;scroll-margin-top:0}:root[data-theme="bbs"] .section-heading{padding:5px 8px;border-top:1px solid #555;border-bottom:1px solid #555}:root[data-theme="bbs"] .section-heading h2{margin:0;color:#ffff00;font-size:15px}:root[data-theme="bbs"] .section-heading>p{color:#c8c8c8;font-size:12px}
    :root[data-theme="bbs"] .account-grid{display:block;padding:0}:root[data-theme="bbs"] .bbs-list-header,:root[data-theme="bbs"] .account{display:grid;grid-template-columns:4ch 6ch minmax(14ch,24ch) minmax(0,1fr);gap:1ch;align-items:center;padding:5px 7px}:root[data-theme="bbs"] .bbs-list-header{background:#0000aa;color:#fff;font-size:12px}:root[data-theme="bbs"] .bbs-list-header span:nth-child(-n+2){color:#ffff00}
    :root[data-theme="bbs"] .account{min-height:31px;border:0;border-bottom:1px solid #222;border-radius:0;background:#000;color:#c8c8c8}:root[data-theme="bbs"] .account:hover,:root[data-theme="bbs"] .account:focus{background:#0000aa;color:#fff;outline:0;transform:none}:root[data-theme="bbs"] .bbs-status{grid-column:1;color:#00ff00;text-align:center}:root[data-theme="bbs"] .bbs-index{grid-column:2;color:#ffff00;font:12px/1 var(--mono);white-space:pre}:root[data-theme="bbs"] .account-copy{display:contents}:root[data-theme="bbs"] .username{grid-column:3;grid-row:1;color:#00ffff}:root[data-theme="bbs"] .display-name{grid-column:4;grid-row:1;color:#fff;font-weight:500}:root[data-theme="bbs"] .arrow{display:none}:root[data-theme="bbs"] .empty{padding:24px 8px;color:#8b8b8b}
    :root[data-theme="bbs"] footer{margin-top:12px;padding:8px;border-top:1px solid #555;color:#8b8b8b}:root[data-theme="bbs"] .bbs-commandbar{margin-top:12px}
    @media(max-width:720px){.shell{width:min(100% - 22px,1140px);padding-top:34px}.summary{grid-template-columns:1fr 1fr}.toolbar{grid-template-columns:1fr}.section-heading{display:block}.section-heading>p{margin-top:6px}.account-grid{grid-template-columns:1fr}:root[data-theme="bbs"] .shell{width:calc(100% - 8px);padding-top:0}:root[data-theme="bbs"] .bbs-path span:last-child{display:none}:root[data-theme="bbs"] .summary{grid-template-columns:1fr 1fr}:root[data-theme="bbs"] .summary article:nth-child(2){border-right:0}:root[data-theme="bbs"] .summary article:nth-child(-n+2){border-bottom:1px solid #555}:root[data-theme="bbs"] .bbs-list-header,:root[data-theme="bbs"] .account{grid-template-columns:3ch 4ch minmax(9ch,14ch) minmax(0,1fr);gap:.5ch;padding-right:4px;padding-left:4px}:root[data-theme="bbs"] .username,:root[data-theme="bbs"] .display-name{font-size:11px}:root[data-theme="bbs"] .bbs-commandbar{overflow-x:auto;justify-content:flex-start;white-space:nowrap}}
  </style>
</head>
<body>
  <main class="shell">
    <div class="bbs-only bbs-sitebar"><strong>ThreadsFollowKeeper BBS</strong><span>guest・離線備份</span></div>
    <div class="bbs-only bbs-path"><span>/主選單/互追結算/@${escapeHtml(safeProfile)}</span><span>READ ONLY</span></div>
    <header>
      <p class="eyebrow">THREADS FOLLOW SETTLEMENT</p>
      <h1>@${escapeHtml(safeProfile)}<br>互追結算</h1>
      <p class="meta">結算日期與時間：${escapeHtml(formatDate(settledAt))}<br>官方資料日期：${escapeHtml(formatDate(datasetDate))}<br>匯出時間：${escapeHtml(formatDate(generatedAt))}</p>
      <p class="privacy">${escapeHtml(datasetLabel)}・資料只在本機處理</p>
    </header>
    <section class="summary">
      <article><span>追蹤中</span><strong>${comparison.following.length.toLocaleString("zh-Hant")}</strong><small>官方名單</small></article>
      <article><span>粉絲</span><strong>${comparison.followers.length.toLocaleString("zh-Hant")}</strong><small>官方名單</small></article>
      <article><span>對方沒回追</span><strong>${comparison.notFollowingBack.length.toLocaleString("zh-Hant")}</strong><small>你有追蹤對方</small></article>
      <article><span>互相追蹤</span><strong>${comparison.mutual.length.toLocaleString("zh-Hant")}</strong><small>雙向關係</small></article>
    </section>
    <div class="toolbar">
      <input id="search" type="search" placeholder="搜尋名稱或 @帳號" autocomplete="off">
      <select id="section-filter" aria-label="顯示分類"><option value="all">顯示全部分類</option>${Object.entries(CATEGORY_META).map(([key, meta]) => `<option value="${key}">${escapeHtml(meta.label)}</option>`).join("")}</select>
    </div>
    ${sections}
    <div class="bbs-only bbs-commandbar"><span>a-e 分類</span><span>/ 搜尋</span><span>Enter 開啟帳號</span></div>
    <footer>這是離線 HTML 備份。帳號連結會開啟 Threads；本檔案不會自動上傳任何資料。</footer>
  </main>
  <script>
    (()=>{const input=document.querySelector('#search');const filter=document.querySelector('#section-filter');const apply=()=>{const query=input.value.trim().toLocaleLowerCase();document.querySelectorAll('.report-section').forEach(section=>{section.classList.toggle('hidden',filter.value!=='all'&&filter.value!==section.dataset.section);section.querySelectorAll('.account').forEach(card=>card.classList.toggle('hidden',Boolean(query)&&!card.dataset.search.includes(query)))})};input.addEventListener('input',apply);filter.addEventListener('change',apply)})();
  </script>
</body>
</html>`;
}

function uniqueAccounts(accounts) {
  const result = new Map();
  for (const account of accounts) {
    const key = normalizeUsername(account?.username);
    if (!key) continue;
    result.set(key, mergeAccount(result.get(key), account));
  }
  return [...result.values()];
}

function mergeAccount(previous, next) {
  const username = String(next?.username || previous?.username || "").trim().replace(/^@+/, "");
  const nextDisplay = cleanDisplayName(next?.displayName, username);
  const previousDisplay = cleanDisplayName(previous?.displayName, username);
  return {
    username,
    displayName: nextDisplay || previousDisplay || "",
    url: `https://www.threads.com/@${encodeURIComponent(username)}`
  };
}

function cleanDisplayName(value, username) {
  const displayName = String(value || "").trim();
  return normalizeUsername(displayName) === normalizeUsername(username) ? "" : displayName;
}

function compareAccounts(a, b) {
  return (a.displayName || a.username).localeCompare(b.displayName || b.username, "zh-Hant", { numeric: true, sensitivity: "base" });
}

function accountCardHtml(account, index) {
  const displayName = account.displayName || `@${account.username}`;
  const search = `${displayName} @${account.username}`.toLocaleLowerCase();
  return `<a class="account" data-search="${escapeHtml(search)}" href="https://www.threads.com/@${encodeURIComponent(account.username)}" target="_blank" rel="noopener noreferrer"><span class="bbs-only bbs-status" aria-hidden="true">●</span><span class="bbs-only bbs-index" aria-hidden="true">${String(index + 1).padStart(3, " ")}</span><span class="account-copy"><span class="display-name">${escapeHtml(displayName)}</span><span class="username">@${escapeHtml(account.username)}</span></span><span class="arrow" aria-hidden="true">↗</span></a>`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDate(value) {
  const date = new Date(value || 0);
  if (Number.isNaN(date.getTime())) return "日期不明";
  return new Intl.DateTimeFormat("zh-Hant", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
