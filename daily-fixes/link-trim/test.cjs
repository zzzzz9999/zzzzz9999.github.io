"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { clean } = require("./link_trim.cjs");

function cli(args, input) {
  return spawnSync(process.execPath, [require.resolve("./link_trim.cjs"), ...args],
    { encoding: "utf8", input, timeout: 5000 });
}

test("preserve exact encoding, duplicates, order, case, empty flags and fragment", () => {
  const raw = "https://Example.org/p?q=A%20B&utm_source=c&tag=%2f&tag=A+B&flag&empty=#x?gclid=y";
  const result = clean(raw);
  assert.equal(result.url, raw.replace("&utm_source=c", ""));
  assert.deepEqual(result.removed, ["utm_source"]);
  assert.equal(clean(result.url).url, result.url);
});

test("remove query marker when all fields were dropped", () => {
  assert.equal(clean("https://example.org?GCLID=1&utm_%73ource=two#x").url,
    "https://example.org#x");
});

test("keep is explicit and unknown fields survive", () => {
  const url = "https://example.org/?utm_source=A&utm_id=7&ref=home&lang=zh&utm_nonstandard=1";
  assert.equal(clean(url, { keep: ["UTM_ID"] }).url, url.replace("utm_source=A&", ""));
});

test("timestamps and search parameters stay unless x-share matches a post", () => {
  const url = "https://x.com/demo/status/123?t=abc&s=19&lang=zh";
  assert.equal(clean(url).url, url);
  assert.equal(clean(url, { xShare: true }).url, "https://x.com/demo/status/123?lang=zh");
  for (const raw of ["https://x.com/search?s=1", "https://x.com.example.org/a/status/456?t=5",
    "https://example.org/watch?t=14&s=ab"]) {
    assert.equal(clean(raw, { xShare: true }).url, raw);
  }
});

test("do not rewrite protected or ambiguous queries, or parse a nested URL", () => {
  for (const entry of ["X-Amz-Signature=x", "t%6Fken=abc", "state=demo", "a=1;b=2"]) {
    const raw = "https://example.org/a?fbclid=1&" + entry;
    assert.equal(clean(raw).url, raw);
  }
  const nested = "https://example.org/?to=https%3A%2F%2Fexample.com%2F%3Futm_medium%3Dfoo";
  assert.equal(clean(nested + "&utm_id=1").url, nested);
});

test("reject malformed URLs, credentials and other schemes", () => {
  for (const raw of ["ftp://example.org", "https://", "https://user:p@example.org",
    "https://example.org/%xy", "https://example.org/?%FF=1", "invalid", "https://e.org/a b"]) {
    assert.throws(() => clean(raw));
  }
});

test("batch report contains no input URL or field values", () => {
  const result = cli(["--report"], "\ufeffhttps://example.org/?gclid=abc\r\n\r\nhttps://example.org/?sig=xyz&utm_id=1");
  assert.equal(result.status, 0);
  assert.doesNotMatch(result.stdout, /abc|xyz|example/);
  assert.deepEqual(result.stdout.trim().split("\n").map(s => JSON.parse(s)), [
    { line: 1, reason: "cleaned", removed: ["gclid"] },
    { line: 3, reason: "protected", removed: [] },
  ]);
});

test("an invalid line prevents all output and identifies only the line", () => {
  const result = cli([], "https://example.org\nnot-a-private-url\n");
  assert.equal(result.status, 2);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /第 2 行/);
  assert.doesNotMatch(result.stderr, /not-a-private-url/);
});

test("command accepts a list and multiple keep flags", () => {
  const result = cli(["--keep", "fbclid", "--keep", "utm_id",
    "https://example.org/?utm_source=C&fbclid=A&utm_id=B", "https://example.org/p?gclid=123"], "");
  assert.equal(result.status, 0);
  assert.equal(result.stdout, "https://example.org/?fbclid=A&utm_id=B\nhttps://example.org/p\n");
});
