"use strict";
const el = id => document.getElementById(id);
const outcomes = ["off", "on", "probe"];
let copyVersion = 0;

function hideCopy() {
  copyVersion++;
  el("manual").hidden = true;
  el("manual").value = "";
  el("feedback").textContent = "";
}
function clearNet() {
  el("netResult").textContent = "";
  el("ruleBox").hidden = true;
  el("rule").textContent = "";
}
function values() {
  return outcomes.map(id => el(id).value);
}

function render() {
  clearNet();
  hideCopy();
  const [off, on, probe] = values();
  const result = CastCheck.diagnose(off, on, probe);
  const stages = { skip: -1, button: 0, missing: 1, seen: 2, connect: 2, play: 3, ok: 4 };
  const position = stages[result.focus];
  document.querySelectorAll(".track span").forEach((node, i) => {
    node.className = i < position ? "passed" : i === position ? "current" : "";
  });
  el("state").textContent = position < 0 ? "排查步骤" : on === "skip" ? "关闭代理时的进度" : "开启代理时的进度";
  el("count").textContent = off !== "skip" && on !== "skip" ? "两次对照" : position < 0 ? "等待记录" : "单次记录";
  for (const name of ["title", "why", "note", "extra"]) {
    el(name).textContent = result[name];
    el(name).hidden = !result[name];
  }
  el("steps").replaceChildren(...result.steps.map(step => {
    const item = document.createElement("li");
    item.textContent = step;
    return item;
  }));
  el("copy").hidden = position < 0 && probe === "skip";
}

for (const id of outcomes) {
  const options = id === "probe" ? CastCheck.probes : CastCheck.stages;
  for (const [value, label] of Object.entries(options)) el(id).add(new Option(label, value));
  el(id).addEventListener("change", render);
}

function reset() {
  for (const id of outcomes) el(id).value = "skip";
  for (const box of document.querySelectorAll("details")) box.open = false;
  el("lan").reset();
  render();
}

el("reset").addEventListener("click", reset);
el("example").addEventListener("click", () => {
  reset();
  el("off").value = "seen";
  el("on").value = "missing";
  render();
  if (window.matchMedia("(max-width: 760px)").matches) el("answer").scrollIntoView({ block: "start" });
});

el("copy").addEventListener("click", async () => {
  const version = ++copyVersion;
  const text = CastCheck.report(...values());
  try {
    await navigator.clipboard.writeText(text);
    if (version === copyVersion) el("feedback").textContent = "已复制排查单";
  } catch {
    if (version !== copyVersion) return;
    el("manual").value = text;
    el("manual").hidden = false;
    el("manual").select();
    el("feedback").textContent = "浏览器限制了复制，请手动复制上方文字。";
  }
});
el("lan").addEventListener("input", clearNet);
el("lan").addEventListener("submit", event => {
  event.preventDefault();
  clearNet();
  try {
    const result = CastCheck.compare(el("phone").value, el("screen").value, el("mask").value);
    el("netResult").textContent = result.same
      ? "按这个掩码，两台设备同属 " + result.phoneNet + "。仍需确认设备隔离、应用权限和组播是否可用。"
      : "手机属于 " + result.phoneNet + "，大屏属于 " + result.screenNet + "。请先确认两端都连了同一个家庭主网络，再比较。";
    const rule = CastCheck.ruleFor(result, CastCheck.diagnose(...values()));
    el("rule").textContent = rule;
    el("ruleBox").hidden = !rule;
  } catch (error) {
    el("netResult").textContent = error.message;
  }
});
render();
