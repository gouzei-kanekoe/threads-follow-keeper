const THREADS_HOST = /(^|\.)threads\.(com|net)$/i;
const INSTAGRAM_HOST = /(^|\.)instagram\.com$/i;
const USERNAME_PATTERN = /^[a-z0-9._]{1,64}$/i;
const MOJIBAKE_HINT = /(?:Ã.|Â.|â[^\s]|ð[^\s]|ã[^\s]|å[^\s]|æ[^\s]|ç[^\s]|è[^\s]|é[^\s]|ï[^\s])/u;
const WINDOWS_1252_REVERSE = new Map([
  [0x20ac, 0x80], [0x201a, 0x82], [0x0192, 0x83], [0x201e, 0x84],
  [0x2026, 0x85], [0x2020, 0x86], [0x2021, 0x87], [0x02c6, 0x88],
  [0x2030, 0x89], [0x0160, 0x8a], [0x2039, 0x8b], [0x0152, 0x8c],
  [0x017d, 0x8e], [0x2018, 0x91], [0x2019, 0x92], [0x201c, 0x93],
  [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
  [0x02dc, 0x98], [0x2122, 0x99], [0x0161, 0x9a], [0x203a, 0x9b],
  [0x0153, 0x9c], [0x017e, 0x9e], [0x0178, 0x9f]
]);

export function parseMetaEntries(entries, options = {}) {
  const sourceEntries = Array.isArray(entries) ? entries : [];
  const groups = { following: new Map(), followers: new Map() };
  const recognized = { following: [], followers: [] };
  const ignored = [];
  const warnings = [];

  for (const entry of sourceEntries) {
    const name = String(entry?.name || "");
    const text = String(entry?.text || "");
    const kind = kindFromPath(name) || kindFromContent(text);
    if (!kind) {
      ignored.push(name);
      continue;
    }
    const isThreadsPath = /(?:^|[\\/])threads?(?:[\\/]|_|-)/i.test(name) || /threads/i.test(name);
    const hasThreadsUrl = /https?:\\?\/\\?\/(?:www\\?\.)?threads\\?\.(?:com|net)\\?\/@?/i.test(text);
    if (!isThreadsPath && !hasThreadsUrl) {
      ignored.push(name);
      continue;
    }
    let accounts = [];
    try {
      accounts = /\.html?$/i.test(name)
        ? parseMetaHtml(text, { allowInstagram: isThreadsPath })
        : parseMetaJson(text, { allowInstagram: isThreadsPath });
    } catch (error) {
      warnings.push(`${name}：${friendlyParseError(error)}`);
      continue;
    }
    recognized[kind].push(name);
    for (const account of accounts) mergeAccount(groups[kind], account);
  }

  const following = [...groups.following.values()];
  const followers = [...groups.followers.values()];
  const exportDate = options.exportDate || newestEntryDate(sourceEntries) || new Date().toISOString();
  const profileCandidates = inferProfileCandidates(sourceEntries, following, followers);
  return {
    following,
    followers,
    recognized,
    sourceFiles: [...recognized.following, ...recognized.followers],
    ignored,
    warnings,
    exportDate,
    profileCandidates,
    complete: recognized.following.length > 0 && recognized.followers.length > 0
  };
}

export function parseMetaJson(text, options = {}) {
  const payload = JSON.parse(String(text || ""));
  const records = [];
  visit(payload, (node) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    const list = Array.isArray(node.string_list_data) ? node.string_list_data : null;
    if (list) {
      for (const item of list) records.push(recordToAccount(node, item, options));
      return;
    }
    if (typeof node.username === "string") records.push(recordToAccount(node, node, options));
  });
  return uniqueValid(records);
}

export function parseMetaHtml(text, options = {}) {
  const accounts = [];
  const html = String(text || "");
  const anchorPattern = /<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = anchorPattern.exec(html)) !== null) {
    const href = decodeEntities(match[2]);
    const label = decodeEntities(stripTags(match[3])).trim();
    accounts.push(accountFromValues(href, label, label, options));
  }
  return uniqueValid(accounts);
}

export function kindFromPath(value) {
  const normalized = String(value || "").replaceAll("\\", "/").toLocaleLowerCase("en-US");
  const basename = normalized.split("/").at(-1) || "";
  if (/^following(?:_\d+)?\.(json|html?)$/.test(basename) || /(?:^|[_-])following(?:[_-]|\.)/.test(basename)) return "following";
  if (/^followers?(?:_\d+)?\.(json|html?)$/.test(basename) || /(?:^|[_-])followers?(?:[_-]|\.)/.test(basename)) return "followers";
  return "";
}

export function kindFromContent(value) {
  const text = String(value || "").slice(0, 20000).toLocaleLowerCase("en-US");
  if (/relationships_following|text_post_app_following|threads_following/.test(text)) return "following";
  if (/text_post_app_followers|threads_followers|"followers"\s*:/.test(text)) return "followers";
  return "";
}

function recordToAccount(container, item, options) {
  const href = item?.href || container?.href || "";
  const value = item?.value || item?.username || container?.username || container?.title || "";
  const displayName = container?.full_name || container?.fullName || container?.name || container?.title || "";
  return accountFromValues(href, value, displayName, options);
}

function accountFromValues(href, value, displayName, options) {
  const fromHref = usernameFromUrl(href, options);
  if (href && looksLikeRejectedProfileUrl(href, options)) return null;
  const plain = cleanUsername(value);
  const username = fromHref || plain;
  if (!username) return null;
  const cleanDisplay = repairMetaText(displayName).trim();
  return {
    username,
    displayName: cleanUsername(cleanDisplay) === username.toLocaleLowerCase("en-US") ? "" : cleanDisplay,
    url: `https://www.threads.com/@${encodeURIComponent(username)}`
  };
}

// Meta exports sometimes contain display names whose UTF-8 bytes were decoded
// as Windows-1252. Recover those bytes locally, while leaving normal Unicode
// and ordinary accented names untouched when they are not valid UTF-8 bytes.
export function repairMetaText(value) {
  let current = String(value || "");
  for (let pass = 0; pass < 3 && MOJIBAKE_HINT.test(current); pass += 1) {
    const bytes = windows1252Bytes(current);
    if (!bytes) break;
    let decoded;
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      break;
    }
    if (!decoded || decoded === current) break;
    current = decoded;
  }
  return current;
}

function windows1252Bytes(value) {
  const bytes = [];
  for (const character of String(value || "")) {
    const codePoint = character.codePointAt(0);
    if (codePoint <= 0xff) {
      bytes.push(codePoint);
      continue;
    }
    const mapped = WINDOWS_1252_REVERSE.get(codePoint);
    if (mapped === undefined) return null;
    bytes.push(mapped);
  }
  return Uint8Array.from(bytes);
}

function looksLikeRejectedProfileUrl(value, options) {
  try {
    const url = new URL(String(value || ""));
    if (THREADS_HOST.test(url.hostname)) return false;
    if (options.allowInstagram && INSTAGRAM_HOST.test(url.hostname)) return false;
    return /^https?:$/i.test(url.protocol);
  } catch {
    return false;
  }
}

function usernameFromUrl(value, options = {}) {
  try {
    const url = new URL(String(value || ""));
    if (THREADS_HOST.test(url.hostname)) {
      const match = url.pathname.match(/^\/@([^/?#]+)\/?$/);
      return match ? cleanUsername(decodeURIComponent(match[1])) : "";
    }
    if (options.allowInstagram && INSTAGRAM_HOST.test(url.hostname)) {
      const match = url.pathname.match(/^\/([^/?#]+)\/?$/);
      return match ? cleanUsername(decodeURIComponent(match[1])) : "";
    }
  } catch {}
  return "";
}

function cleanUsername(value) {
  const username = String(value || "").trim().replace(/^@+/, "").toLocaleLowerCase("en-US");
  return USERNAME_PATTERN.test(username) ? username : "";
}

function uniqueValid(accounts) {
  const result = new Map();
  for (const account of accounts) mergeAccount(result, account);
  return [...result.values()];
}

function mergeAccount(map, account) {
  if (!account?.username) return;
  const key = cleanUsername(account.username);
  if (!key) return;
  const previous = map.get(key);
  map.set(key, {
    username: previous?.username || key,
    displayName: account.displayName || previous?.displayName || "",
    url: `https://www.threads.com/@${encodeURIComponent(previous?.username || key)}`
  });
}

function visit(value, callback, seen = new Set()) {
  if (!value || typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  callback(value);
  if (Array.isArray(value)) {
    for (const item of value) visit(item, callback, seen);
  } else {
    for (const child of Object.values(value)) visit(child, callback, seen);
  }
}

function inferProfileCandidates(entries, following, followers) {
  const candidates = new Set();
  const relationUsers = new Set([...following, ...followers].map((account) => account.username));
  const addCandidate = (value) => {
    const candidate = cleanUsername(value);
    if (candidate && !relationUsers.has(candidate)) candidates.add(candidate);
  };

  for (const entry of entries) {
    const name = String(entry?.name || "");
    const pathMatch = name.match(/(?:^|[\\/])@?([a-z0-9._]{2,64})(?:[\\/])threads?(?:[\\/]|$)/i);
    if (pathMatch) addCandidate(pathMatch[1]);

    const archiveMatch = name.match(/(?:^|[\\/])threads[-_ ]+@?([a-z0-9._]{2,64})(?=[-_ ]+(?:19|20)\d{2}|\.zip(?:[\\/]|$))/i);
    if (archiveMatch) addCandidate(archiveMatch[1]);

    if (!/threads/i.test(name) || !/(?:profile|personal|account)[-_ ]?(?:information|info|details?)/i.test(name) || !/\.json$/i.test(name)) continue;
    try {
      const payload = JSON.parse(String(entry?.text || ""));
      visit(payload, (node) => {
        if (!node || typeof node !== "object" || Array.isArray(node)) return;
        for (const [key, value] of Object.entries(node)) {
          if (!/(?:user[_ -]?name|handle|profile[_ -]?name)/i.test(key)) continue;
          if (typeof value === "string") addCandidate(value);
          else if (value && typeof value.value === "string") addCandidate(value.value);
        }
      });
    } catch {}
  }
  return [...candidates];
}

function newestEntryDate(entries) {
  const values = entries
    .map((entry) => new Date(entry?.lastModified || entry?.date || 0))
    .filter((date) => Number.isFinite(date.getTime()) && date.getTime() > 0)
    .sort((a, b) => b - a);
  return values[0]?.toISOString() || "";
}

function stripTags(value) {
  return String(value || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
}

function decodeEntities(value) {
  // &amp; must decode last so "&amp;lt;" stays "&lt;" instead of becoming "<".
  return String(value || "")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

function friendlyParseError(error) {
  return error instanceof SyntaxError ? "JSON 格式無法解析" : String(error?.message || error || "無法解析");
}
