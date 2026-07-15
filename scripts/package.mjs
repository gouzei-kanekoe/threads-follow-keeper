import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync, zipSync } from "fflate";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root, "dist");
const release = join(root, "release");
const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const manifest = JSON.parse(await readFile(join(dist, "manifest.json"), "utf8"));

if (packageJson.version !== manifest.version) {
  throw new Error(`Version mismatch: package.json=${packageJson.version}, manifest=${manifest.version}`);
}

const archiveName = `threads-follow-keeper-v${manifest.version}.zip`;
const archivePath = join(release, archiveName);
const checksumPath = `${archivePath}.sha256`;
const archiveRoot = "threads-follow-keeper";
const fixedTimestamp = new Date("2026-01-01T00:00:00.000Z");
const distFiles = await listFiles(dist);

if (!distFiles.includes("manifest.json")) throw new Error("dist/manifest.json is missing");
if (distFiles.some((path) => /(^|\/)(src|scripts|tests|node_modules)(\/|$)/.test(path))) {
  throw new Error("Release package contains a development-only directory");
}

const entries = {};
for (const path of distFiles) {
  const data = new Uint8Array(await readFile(join(dist, ...path.split("/"))));
  entries[`${archiveRoot}/${path}`] = [data, { mtime: fixedTimestamp }];
}

const archive = zipSync(entries, { level: 9 });
const unpacked = unzipSync(archive);
const actualPaths = Object.keys(unpacked).sort();
const expectedPaths = distFiles.map((path) => `${archiveRoot}/${path}`).sort();
if (JSON.stringify(actualPaths) !== JSON.stringify(expectedPaths)) {
  throw new Error("Release ZIP contents do not match dist");
}

await mkdir(release, { recursive: true });
await writeFile(archivePath, archive);
const checksum = createHash("sha256").update(archive).digest("hex");
await writeFile(checksumPath, `${checksum}  ${archiveName}\n`, "utf8");

console.log(`Release package: ${archivePath}`);
console.log(`SHA-256: ${checksum}`);

async function listFiles(directory) {
  const paths = [];
  await visit(directory);
  return paths.sort();

  async function visit(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const absolute = join(current, entry.name);
      if (entry.isDirectory()) {
        await visit(absolute);
      } else if (entry.isFile()) {
        paths.push(relative(directory, absolute).split(sep).join("/"));
      }
    }
  }
}
