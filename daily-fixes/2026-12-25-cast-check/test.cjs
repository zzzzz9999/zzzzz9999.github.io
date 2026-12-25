"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { stages, probes, diagnose, compare, ruleFor, report } = require("./core.js");

test("All 245 record combinations return complete, usable guidance", () => {
  let cases = 0;
  for (const off of Object.keys(stages)) {
    for (const on of Object.keys(stages)) {
      for (const probe of Object.keys(probes)) {
        const r = diagnose(off, on, probe);
        assert.ok(r.title && r.why && r.steps.length >= 2);
        assert.equal(Boolean(r.extra), probe !== "skip");
        assert.equal(r.focus, on === "skip" ? off : on);
        assert.ok(!report(off, on, probe).includes("undefined"));
        cases++;
      }
    }
  }
  assert.equal(cases, 245);
  assert.throws(() => diagnose("toString", "ok"), RangeError);
});

test("Discovery, pairing, playback and incomplete records stay separate", () => {
  for (const [off, on, expected] of [
    ["skip", "skip", "start"], ["skip", "button", "button"],
    ["seen", "missing", "vpnDiscovery"], ["ok", "missing", "vpnDiscovery"],
    ["missing", "missing", "discovery"], ["skip", "missing", "discovery"],
    ["ok", "connect", "vpnConnect"], ["seen", "connect", "connect"],
    ["ok", "play", "vpnPlay"], ["play", "skip", "play"],
    ["missing", "ok", "reverse"], ["ok", "ok", "ok"], ["seen", "skip", "seen"],
  ]) assert.equal(diagnose(off, on).key, expected);
});

test("A computer HTTP check never changes a casting observation", () => {
  for (const probe of Object.keys(probes)) {
    assert.equal(diagnose("seen", "missing", probe).key, "vpnDiscovery");
  }
  assert.match(diagnose("seen", "missing", "both").extra, /单播/);
  assert.match(diagnose("skip", "missing").note, /无法判断/);
});

test("Real prefix matters, including non-octet boundaries", () => {
  const a = "192.168.2.7", b = "192.168.3.199";
  assert.equal(compare(a, b, "255.255.254.0").same, true);
  assert.equal(compare(a, b, "/23").screenNet, "192.168.2.0/23");
  assert.equal(compare(a, b, "24").same, false);
  assert.equal(compare(a, "192.168.2.199", "25").same, false);
  assert.equal(compare("172.16.0.1", "172.31.255.254", "12").same, true);
  assert.equal(compare("10.0.0.1", "10.0.0.2", "30").same, true);
});

test("Malformed, duplicate, public, network and broadcast addresses fail closed", () => {
  for (const ip of ["", "192.168.1.256", "192.168.1.-1", "192.168.01.1", "192.168.1.1/24",
    "192.168.1.0", "192.168.1.255", "192.168.1.2", "8.8.8.8", "172.32.0.1", "172.15.0.1",
    "169.254.8.1", "192.168.1.9\n- MATCH,DIRECT", "::1"]) {
    assert.throws(() => compare("192.168.1.2", ip, "24"));
  }
  for (const mask of ["", "0", "15", "/31", "32", "254.0.255.0", "255.255.255.256", "24x"]) {
    assert.throws(() => compare("192.168.1.2", "192.168.1.3", mask));
  }
});

test("Only one same-subnet receiver on a demonstrated connection regression gets a rule", () => {
  const yes = compare("192.168.1.2", "192.168.1.3", "24");
  const no = compare("192.168.1.2", "192.168.2.3", "24");
  assert.equal(ruleFor(yes, diagnose("ok", "connect")), "- IP-CIDR,192.168.1.3/32,DIRECT,no-resolve");
  assert.equal(ruleFor(no, diagnose("ok", "connect")), "");
  for (const on of ["skip", "missing", "seen", "play", "ok", "button"]) {
    assert.equal(ruleFor(yes, diagnose("ok", on)), "");
  }
  assert.ok(!report("ok", "connect", "both").includes("192.168."));
});
