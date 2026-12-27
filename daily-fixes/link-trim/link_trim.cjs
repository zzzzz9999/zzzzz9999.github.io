#!/usr/bin/env node
"use strict";

// Keep the raw URL, separators and values. The URL parser is used only for
// validation and hostname matching, never to serialize the cleaned string.
const fs = require("node:fs");
const { parseArgs } = require("node:util");
const TRACKING = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
  "utm_id", "utm_source_platform", "utm_creative_format", "utm_marketing_tactic",
  "fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid",
]);
const PROTECTED = /^(?:x-amz-.+|x-goog-.+|sig|signature|token|access_token|id_token|auth|authorization|key-pair-id|policy|code|state|expires|hmac|hash|credential|ticket|session|api_key)$/i;
const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]);

function clean(raw, { keep = [], xShare = false } = {}) {
  const bypass = reason => ({ url: raw, removed: [], reason });
  if (!/^https?:\/\/[^/?#]/i.test(raw) || /[\s\\\x00-\x1f\x7f]/u.test(raw) ||
      /%(?![0-9a-f]{2})/i.test(raw)) {
    throw new Error("需要格式正确的完整 HTTP 或 HTTPS 链接");
  }
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error("链接格式不正确");
  }
  if (parsed.username || parsed.password) throw new Error("拒绝处理含登录信息的链接");
  const hashAt = raw.indexOf("#");
  const base = hashAt < 0 ? raw : raw.slice(0, hashAt);
  const fragment = hashAt < 0 ? "" : raw.slice(hashAt);
  const cut = base.indexOf("?");
  if (cut < 0) return bypass("unchanged");
  const query = base.slice(cut + 1);
  // Some applications treat semicolons as an extra query separator.
  if (query.includes(";")) return bypass("ambiguous");

  const fields = query.split("&");
  const names = fields.map(field => {
    try {
      return decodeURIComponent(field.split("=", 1)[0].replace(/\+/g, " ")).toLowerCase();
    } catch {
      throw new Error("参数名无法按 UTF-8 解码");
    }
  });
  if (names.some(key => PROTECTED.test(key))) return bypass("protected");

  const preserve = new Set(keep.map(key => key.toLowerCase()));
  const status = xShare && X_HOSTS.has(parsed.hostname) && !parsed.port &&
    /^\/(?:[a-z0-9_]+|i\/web)\/status\/[0-9]+\/?$/i.test(parsed.pathname);
  const removed = [];
  const rest = fields.filter((field, i) => {
    const key = names[i];
    if (preserve.has(key)) return true;
    if (TRACKING.has(key) || (status && (key === "s" || key === "t"))) {
      removed.push(key);
      return false;
    }
    return true;
  });
  if (!removed.length) return bypass("unchanged");
  const suffix = rest.length ? "?" + rest.join("&") : "";
  return { url: base.slice(0, cut) + suffix + fragment, removed, reason: "cleaned" };
}

function main(args) {
  let options;
  try {
    options = parseArgs({
      args, allowPositionals: true, strict: true,
      options: {
        keep: { type: "string", multiple: true },
        "x-share": { type: "boolean" },
        report: { type: "boolean" },
        help: { type: "boolean", short: "h" },
      },
    });
  } catch {
    throw new Error("命令参数不正确，运行 node link_trim.cjs --help 查看用法");
  }
  const { positionals, values } = options;
  if (values.help || (!positionals.length && process.stdin.isTTY)) {
    console.log([
      "LinkTrim · 离线清理分享链接",
      "node link_trim.cjs [选项] 'https://example.org/?id=7&utm_source=demo'",
      "node link_trim.cjs [选项] < sample.txt",
      "--keep 参数名   保留指定字段，可重复",
      "--x-share       额外清理指定 X / Twitter 帖子链接中的 s 和 t",
      "--report        仅输出行号、处理状态和移除的字段名",
    ].join("\n"));
    return;
  }
  let input = positionals;
  if (!input.length) {
    const data = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(0));
    input = data.split(/\r\n|\n|\r/);
  }
  const output = [];
  for (const [index, line] of input.entries()) {
    if (!line.trim()) continue;
    let result;
    try {
      result = clean(line.trim(), { keep: values.keep, xShare: values["x-share"] });
    } catch (error) {
      throw new Error("第 " + (index + 1) + " 行出错。" + error.message);
    }
    output.push(values.report
      ? JSON.stringify({ line: index + 1, reason: result.reason, removed: result.removed })
      : result.url);
  }
  if (!output.length) throw new Error("未提供链接");
  // Validate the entire batch before emitting even its first URL.
  process.stdout.write(output.join("\n") + "\n");
}

module.exports = { clean };
if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
