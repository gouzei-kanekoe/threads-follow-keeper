import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";
import { kindFromContent, kindFromPath, parseMetaEntries, parseMetaHtml, parseMetaJson, repairMetaText } from "../src/meta-import.mjs";

const relation = (username, title = "") => ({
  title,
  string_list_data: [{ href: `https://www.threads.com/@${username}`, value: username, timestamp: 1 }]
});

test("recognizes split Meta follower and following filenames", () => {
  assert.equal(kindFromPath("threads/connections/followers_and_following/followers_1.json"), "followers");
  assert.equal(kindFromPath("threads/connections/followers_and_following/following.json"), "following");
  assert.equal(kindFromPath("threads/posts.json"), "");
});

test("recognizes following from the Meta JSON root key when the filename is generic", () => {
  assert.equal(kindFromContent('{"relationships_following":[]}'), "following");
  assert.equal(kindFromContent('{"text_post_app_followers":[]}'), "followers");
});

test("parses common Meta JSON relation structures and deduplicates usernames", () => {
  const payload = JSON.stringify({ relationships_following: [relation("Alice", "Alice A"), relation("alice")] });
  const accounts = parseMetaJson(payload);
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].username, "alice");
  assert.equal(accounts[0].displayName, "Alice A");
});

test("repairs Meta display names decoded as Windows-1252 without changing normal names", () => {
  const original = "測試用戶 📚 DEMO";
  const mojibake = new TextDecoder("windows-1252").decode(new TextEncoder().encode(original));
  const doubleMojibake = new TextDecoder("windows-1252").decode(new TextEncoder().encode(mojibake));
  assert.equal(repairMetaText(mojibake), original);
  assert.equal(repairMetaText(doubleMojibake), original);
  assert.equal(repairMetaText("José / 日本語"), "José / 日本語");

  const payload = JSON.stringify({ relationships_following: [relation("demo.user.0613", mojibake)] });
  const [account] = parseMetaJson(payload);
  assert.equal(account.displayName, original);
});

test("parses Threads links from Meta HTML exports", () => {
  const html = '<main><a href="https://www.threads.net/@bob">Bob B</a><a href="https://example.com/no">No</a></main>';
  const accounts = parseMetaHtml(html);
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].username, "bob");
  assert.equal(accounts[0].displayName, "Bob B");
});

test("parses a synthetic official ZIP as two authoritative lists", () => {
  const zip = zipSync({
    "threads/connections/followers_and_following/followers_1.json": strToU8(JSON.stringify([relation("alice"), relation("bob")])),
    "threads/connections/followers_and_following/following.json": strToU8(JSON.stringify({ relationships_following: [relation("bob"), relation("carol")] })),
    "threads/personal_information/profile_information.json": strToU8(JSON.stringify({ profile: { username: "archive_owner" } }))
  });
  const files = unzipSync(zip);
  const entries = Object.entries(files).map(([name, bytes]) => ({ name, text: strFromU8(bytes) }));
  const result = parseMetaEntries(entries, { exportDate: "2026-07-15T12:00:00.000Z" });

  assert.equal(result.complete, true);
  assert.equal(result.followers.length, 2);
  assert.equal(result.following.length, 2);
  assert.deepEqual(result.followers.map((account) => account.username).sort(), ["alice", "bob"]);
  assert.deepEqual(result.following.map((account) => account.username).sort(), ["bob", "carol"]);
  assert.deepEqual(result.profileCandidates, ["archive_owner"]);
});

test("does not confuse Instagram relationship files with Threads data", () => {
  const instagram = JSON.stringify([{
    title: "ig_only",
    string_list_data: [{ href: "https://www.instagram.com/ig_only/", value: "ig_only" }]
  }]);
  const result = parseMetaEntries([{ name: "connections/followers_and_following/followers_1.json", text: instagram }]);
  assert.equal(result.followers.length, 0);
});

test("reports an incomplete import when either relationship file is missing", () => {
  const result = parseMetaEntries([{ name: "threads/followers_1.json", text: JSON.stringify([relation("alice")]) }]);
  assert.equal(result.complete, false);
  assert.equal(result.recognized.followers.length, 1);
  assert.equal(result.recognized.following.length, 0);
});
