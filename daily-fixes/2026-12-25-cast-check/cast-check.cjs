#!/usr/bin/env node
"use strict";

const { stages, probes, report, diagnose, compare } = require("./core.js");

function options(entries) {
  return Object.entries(entries).map(([key, label]) => "  " + key.padEnd(10) + label).join("\n");
}

function usage() {
  return [
    "Cast Check · 投屏自查（离线）",
    "  node cast-check.cjs <关代理结果> <开代理结果> [电脑测试结果] [--json]",
    "  node cast-check.cjs net <手机 IPv4> <大屏 IPv4> <共同掩码或前缀> [--json]",
    "",
    "投屏结果（未测填 skip）", options(stages),
    "电脑测试结果（可省略）", options(probes),
    "",
    "  node cast-check.cjs seen missing",
    "  node cast-check.cjs net 192.168.2.7 192.168.3.199 23",
  ].join("\n");
}

function run(args) {
  const json = args.at(-1) === "--json";
  if (json) args = args.slice(0, -1);
  if (!json && (!args.length || (args.length === 1 && ["-h", "--help"].includes(args[0])))) {
    return usage();
  }
  if (args[0] === "net") {
    if (args.length !== 4) throw new Error("请给出手机 IPv4、大屏 IPv4 和共同掩码或前缀。");
    const { same, phoneNet, screenNet } = compare(...args.slice(1));
    if (json) return JSON.stringify({ same, phoneNet, screenNet });
    return same
      ? "同一网段 " + phoneNet + "。仍需验证设备是否互通。"
      : "不在同一网段。手机 " + phoneNet + "，大屏 " + screenNet + "。";
  }
  if (args.length < 2 || args.length > 3) throw new Error("请按顺序输入关代理、开代理的结果。");
  const [off, on, probe = "skip"] = args;
  if (off === "skip" && on === "skip") throw new Error("请至少记录一次投屏结果。");
  if (json) return JSON.stringify(diagnose(off, on, probe));
  return report(off, on, probe);
}

try {
  console.log(run(process.argv.slice(2)));
} catch (error) {
  console.error(error.message + "\n查看用法请运行 node cast-check.cjs --help");
  process.exitCode = 2;
}
