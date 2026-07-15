import { access, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");
const required = [
  "manifest.json",
  "data-model.js",
  "meta-import.mjs",
  "popup.html",
  "popup.css",
  "popup.js",
  "dashboard.html",
  "dashboard.css",
  "dashboard.js",
  "core.mjs",
  "excel-export.mjs",
  "vendor/fflate.mjs",
  "vendor/fflate-LICENSE.txt",
  "icons/icon-16.png",
  "icons/icon-32.png",
  "icons/icon-48.png",
  "icons/icon-128.png"
];

await Promise.all(required.map((file) => access(join(dist, file))));

const manifest = JSON.parse(await readFile(join(dist, "manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) throw new Error("manifest_version must be 3");
if (manifest.version !== "2.0.0") throw new Error("manifest version must be 2.0.0");
if (manifest.content_scripts) throw new Error("official-ZIP-only build must not inject content scripts");
if (manifest.background) throw new Error("official-ZIP-only build does not need a background worker");
if (manifest.host_permissions?.length) throw new Error("official-ZIP-only build must not request host permissions");
if (manifest.permissions?.some((permission) => ["activeTab", "scripting", "debugger"].includes(permission))) {
  throw new Error("page-reading permissions must not be requested");
}
const allowedPermissions = new Set(["storage", "unlimitedStorage"]);
if (manifest.permissions?.some((permission) => !allowedPermissions.has(permission))) {
  throw new Error("unexpected extension permission requested");
}

const executableFiles = [
  "popup.js",
  "dashboard.js",
  "core.mjs",
  "meta-import.mjs",
  "data-model.js",
  "excel-export.mjs"
];
const networkApis = [
  /\bfetch\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bWebSocket\b/,
  /\bEventSource\b/,
  /\bsendBeacon\s*\(/,
  /chrome\.storage\.sync\b/
];
for (const file of executableFiles) {
  const code = await readFile(join(dist, file), "utf8");
  if (networkApis.some((pattern) => pattern.test(code))) {
    throw new Error(`${file} contains a forbidden network or cloud-storage API`);
  }
}

for (const file of ["popup.html", "dashboard.html"]) {
  const html = await readFile(join(dist, file), "utf8");
  if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(html)) throw new Error(`${file} contains an inline script`);
}

const popup = await readFile(join(dist, "popup.html"), "utf8");
for (const id of ["start-import", "open-results", "theme-select"]) {
  if (!popup.includes(`id="${id}"`)) throw new Error(`popup control is missing: ${id}`);
}
if ((popup.match(/<button\b/g) || []).length !== 2) throw new Error("popup must contain exactly two main buttons");
if (!popup.includes("PTT／DISP BBS") || !popup.includes("ThreadsFollowKeeper BBS")) {
  throw new Error("popup BBS station chrome is missing");
}

const dashboard = await readFile(join(dist, "dashboard.html"), "utf8");
for (const id of ["guide-view", "upload-view", "confirm-view", "results-view", "export-html", "export-excel"]) {
  if (!dashboard.includes(`id="${id}"`)) throw new Error(`dashboard flow control is missing: ${id}`);
}
for (const marker of ["PTT／DISP BBS", "bbs-path", "bbs-list-header", "bbs-commandbar"]) {
  if (!dashboard.includes(marker)) throw new Error(`dashboard BBS marker is missing: ${marker}`);
}

const dashboardCss = await readFile(join(dist, "dashboard.css"), "utf8");
if (!dashboardCss.includes("#0000aa") || !dashboardCss.includes("grid-template-columns: 4ch 6ch")) {
  throw new Error("dashboard BBS board-list layout is missing");
}
if (/data-theme="bbs"[^}]*repeating-linear-gradient/s.test(dashboardCss)) {
  throw new Error("generic scanline styling must not be used for the BBS theme");
}

console.log("Extension package checks passed.");
