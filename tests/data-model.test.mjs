import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const code = await readFile(join(root, "src", "data-model.js"), "utf8");
const context = vm.createContext({ URL, encodeURIComponent });
vm.runInContext(code, context);
const model = context.TFKDataModel;

const snapshot = (count) => ({
  capturedAt: "2026-07-15T12:00:00.000Z",
  complete: true,
  accounts: Array.from({ length: count }, (_, index) => ({ username: `user_${index}`, displayName: "" }))
});

test("migrates a previous official dataset and drops page-capture data", () => {
  const legacy = {
    owner: {
      schemaVersion: 2,
      datasets: {
        official: { exportDate: "2026-07-15T10:00:00.000Z", following: snapshot(3), followers: snapshot(2) },
        live: { following: snapshot(9), followers: snapshot(8) }
      },
      pendingLive: { following: snapshot(1) }
    },
    live_only: { schemaVersion: 2, datasets: { live: { following: snapshot(4), followers: snapshot(4) } } }
  };
  const result = model.migrateProfiles(legacy);

  assert.equal(result.changed, true);
  assert.equal(result.profiles.owner.schemaVersion, 3);
  assert.equal(result.profiles.owner.official.following.accounts.length, 3);
  assert.equal(result.profiles.owner.official.followers.accounts.length, 2);
  assert.equal(result.profiles.owner.live, undefined);
  assert.equal(result.profiles.live_only, undefined);
});

test("stores only a normalized official dataset with settlement time", () => {
  const saved = model.setOfficialDataset({}, {
    importedAt: "2026-07-15T12:30:00.000Z",
    settledAt: "2026-07-15T12:31:00.000Z",
    exportDate: "2026-07-15T10:00:00.000Z",
    sourceFiles: ["followers.json", "following.json"],
    following: snapshot(4),
    followers: snapshot(3)
  });
  const official = model.getOfficialDataset(saved);

  assert.equal(saved.schemaVersion, 3);
  assert.equal(official.source, "official");
  assert.equal(official.settledAt, "2026-07-15T12:31:00.000Z");
  assert.equal(official.following.accounts.length, 4);
  assert.equal(official.following.quality, "official");
  assert.equal(model.sourceLabel(), "Meta 官方 ZIP");
});
