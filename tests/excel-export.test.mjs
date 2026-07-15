import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { makeExcelWorkbook } from "../dist/excel-export.mjs";
import { compareSnapshots } from "../src/core.mjs";

const snapshot = (accounts) => ({
  capturedAt: "2026-07-15T12:00:00.000Z",
  complete: true,
  total: accounts.length,
  accounts
});

test("creates a readable Excel workbook with summary and five relationship sheets", () => {
  const following = snapshot([
    { username: "mutual", displayName: "Mutual & Friend", url: "https://www.threads.com/@mutual" },
    { username: "no_reply", displayName: "No <Reply>", url: "https://www.threads.com/@no_reply" }
  ]);
  const followers = snapshot([
    { username: "mutual", displayName: "Mutual & Friend", url: "https://www.threads.com/@mutual" },
    { username: "fan_only", displayName: "Fan Only", url: "https://www.threads.com/@fan_only" }
  ]);
  const bytes = makeExcelWorkbook({
    profile: "owner",
    dataset: {
      settledAt: "2026-07-15T12:30:00.000Z",
      exportDate: "2026-07-15T12:00:00.000Z"
    },
    comparison: compareSnapshots(following, followers)
  });
  const files = unzipSync(bytes);

  assert.ok(files["[Content_Types].xml"]);
  assert.ok(files["xl/workbook.xml"]);
  assert.ok(files["xl/styles.xml"]);
  for (let index = 1; index <= 6; index += 1) assert.ok(files[`xl/worksheets/sheet${index}.xml`]);

  const workbook = strFromU8(files["xl/workbook.xml"]);
  const followingSheet = strFromU8(files["xl/worksheets/sheet5.xml"]);
  assert.match(workbook, /結算摘要/);
  assert.match(workbook, /全部追蹤中/);
  assert.match(workbook, /全部粉絲/);
  assert.match(followingSheet, /Mutual &amp; Friend/);
  assert.match(followingSheet, /No &lt;Reply&gt;/);
  assert.match(followingSheet, /https:\/\/www\.threads\.com\/@no_reply/);
});
