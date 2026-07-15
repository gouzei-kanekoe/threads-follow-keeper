import test from "node:test";
import assert from "node:assert/strict";
import { compareSnapshots, makeReportHtml, normalizeUsername, profileFromUrl } from "../src/core.mjs";

const snapshot = (accounts) => ({
  capturedAt: "2026-07-15T12:00:00.000Z",
  complete: true,
  total: accounts.length,
  accounts
});

test("normalizes usernames and recognizes exact Threads profile URLs", () => {
  assert.equal(normalizeUsername(" @Example.Name "), "example.name");
  assert.equal(profileFromUrl("https://www.threads.com/@Example.Name/"), "Example.Name");
  assert.equal(profileFromUrl("https://www.threads.net/@hello"), "hello");
  assert.equal(profileFromUrl("https://www.threads.com/@hello/post/123"), "");
  assert.equal(profileFromUrl("https://example.com/@hello"), "");
});

test("compares following and followers case-insensitively", () => {
  const following = snapshot([
    { username: "mutual", displayName: "Mutual Friend" },
    { username: "NoReply", displayName: "No Reply" },
    { username: "noreply", displayName: "Duplicate" }
  ]);
  const followers = snapshot([
    { username: "MUTUAL", displayName: "Mutual Friend" },
    { username: "fan_only", displayName: "Fan Only" }
  ]);
  const result = compareSnapshots(following, followers);

  assert.deepEqual(result.notFollowingBack.map((item) => normalizeUsername(item.username)), ["noreply"]);
  assert.deepEqual(result.youDontFollowBack.map((item) => normalizeUsername(item.username)), ["fan_only"]);
  assert.deepEqual(result.mutual.map((item) => normalizeUsername(item.username)), ["mutual"]);
  assert.equal(result.following.length, 2);
  assert.equal(result.followers.length, 2);
});

test("official HTML report contains safe text, settlement time, local notice, and selected theme", () => {
  const following = snapshot([{ username: "safe_user", displayName: "<img src=x onerror=alert(1)>" }]);
  const followers = snapshot([]);
  const html = makeReportHtml({
    profile: "owner",
    followingSnapshot: following,
    followersSnapshot: followers,
    datasetLabel: "Meta 官方 ZIP",
    datasetDate: "2026-07-15T12:00:00.000Z",
    settledAt: "2026-07-15T12:30:00.000Z",
    theme: "bbs"
  });

  assert.match(html, /對方沒回追/);
  assert.match(html, /https:\/\/www\.threads\.com\/@safe_user/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img src=x onerror/);
  assert.match(html, /結算日期與時間/);
  assert.match(html, /Meta 官方 ZIP・資料只在本機處理/);
  assert.match(html, /data-theme="bbs"/);
  assert.match(html, /ThreadsFollowKeeper BBS/);
  assert.match(html, /狀態/);
  assert.match(html, /編號/);
  assert.match(html, /bbs-status/);
  assert.match(html, /bbs-index/);
  assert.match(html, /#0000aa/);
  assert.doesNotMatch(html, /repeating-linear-gradient/);
  assert.doesNotMatch(html, /即時抓取|頁面限流/);
});
