// Cast Check · MIT. Pure functions shared by the web UI and the Node tests.
"use strict";

const CastCheck = (() => {
  const stages = {
    skip: "还没测 / 无法测试",
    button: "没有投屏按钮",
    missing: "列表里找不到设备",
    seen: "找到了，还没试连接",
    connect: "找到了，连不上",
    play: "连上了，播不出来",
    ok: "能正常投屏播放",
  };
  const probes = {
    skip: "没做这项测试",
    both: "开关代理都能打开",
    off: "仅关闭代理能打开",
    on: "仅开启代理能打开",
    neither: "开关代理都打不开",
  };
  const evidence = {
    skip: "",
    both: "两次都能访问电脑。手机浏览器到这台电脑的 HTTP 单播可用，仍需单独检查投屏应用的权限和发现协议。",
    off: "仅关代理时能访问电脑。先检查代理客户端给浏览器的局域网访问策略，再核对它对投屏应用的设置。两款应用的规则可能不同。",
    on: "仅开代理时能访问电脑。检查 Wi-Fi 是否发生切换，在测试页过期前用相同浏览器和完整地址逆序重测。",
    neither: "两次都没打开电脑页面。先核对测试时限、电脑的 Wi-Fi 地址、防火墙及访客网络。此结果无法单独定位投屏故障。",
  };
  const advice = {
    start: ["选一次实测结果", "先在手机里打开一条支持投屏的视频，点播放器里的投屏按钮。",
      ["打开电视或投影仪的投屏接收功能。", "尽量保持同一 Wi-Fi、同一条视频和同一台设备。", "按你实际走到的那一步选结果。没用代理就只填第一项。"]],
    button: ["先找播放器里的投屏入口", "当前还没有进入设备列表，网络测试无法判断这个入口是否可用。",
      ["换一条以前能投的普通视频，展开播放器的更多菜单。", "核对该 App、视频类型和版本是否支持应用内投屏。系统镜像走的是另一条路径。", "出现按钮后点开列表，把新结果填回来。"]],
    discovery: ["先查接收端和本地网络权限", "还没看到目标设备。先确认手机与大屏使用兼容的投屏方式。",
      ["让手机与大屏连到同一个家庭主网络，避开访客 Wi-Fi。打开大屏上的投屏接收页。", "在手机的应用权限里查看本地网络访问。再用另一款支持相同投屏协议的 App 搜索。", "另一款能找到就查原 App 的权限与兼容性。都找不到就查看路由器的设备隔离设置。"]],
    vpnDiscovery: ["先查代理的局域网访问设置", "关掉代理能看到设备，开启后列表里消失了。差异出现在发现阶段。",
      ["保持代理开启。在客户端找「绕过局域网」或「允许访问本地网络」一类的出站选项，在可信家庭网络里一次只改一项。", "保留视频 App 原有的联网方式。重启该 App，重新打开同一视频的设备列表。Mihomo 的 allow-lan 用来给其他设备共享代理，无需为本次排查打开它。", "仍搜不到就用支持相同协议的另一款 App 对照。两款都受影响时，核对客户端是否支持本地组播。只给大屏地址加直连规则无法覆盖组播发现。"]],
    seen: ["已经找到了，接下来试连接", "设备出现在列表里，还缺一次实际连接结果。",
      ["确认名称对应眼前这台大屏。", "点选设备，观察大屏是否弹出确认或配对提示。", "试播一条普通视频，再按实际结果更新选择。"]],
    connect: ["设备可见，先检查配对", "列表可能保留上次发现的设备。先验证这次能否重新建立连接。",
      ["重新打开大屏接收页，刷新手机上的设备列表。", "点选设备，检查大屏的配对提示和已有投屏会话。", "用另一款支持相同协议的 App 重试。若多款都失败，再核对两端的网络和隔离设置。"]],
    vpnConnect: ["检查到大屏的连接路径", "两次都能发现设备。开启代理后才无法建立连接，值得检查发往接收端的流量。",
      ["核对大屏现在的 Wi-Fi 地址，确认选中的是同一台设备，留意配对提示。", "检查代理记录里发往这个地址的连接。若误走代理，可在下方核对网段，按需要生成单设备直连规则。", "重新连接并试播同一视频。无效就撤销改动，再排查配对与客户端策略。"]],
    play: ["已连上，换一条视频试播", "设备发现和连接都已完成。先分清是单条内容受限，还是大屏播放有问题。",
      ["在同一 App 里换一条以前能投的普通视频，保持其他条件不变。", "仅某条失败就查看内容是否允许投屏、格式是否兼容。全部失败就检查大屏自身联网和接收应用。", "部分投屏方式由大屏自行取流。手机能播放时，大屏仍可能无法取流。记录大屏错误提示再排查。"]],
    vpnPlay: ["检查开启代理后的播放环节", "两次都能连接，只有开启代理时播不出来。先别改设备发现设置。",
      ["保留代理，换同一 App 中另一条可投视频。", "检查接收端能否独立联网。某些投屏方式由大屏自行取流，手机的代理未必覆盖大屏。", "对比两次的大屏错误提示。若仅某条内容失败，优先查该内容的投屏支持和格式。"]],
    ok: ["这次能正常投屏", "当前测试已经播出画面。无需为这次结果修改网络设置。",
      ["再断开重连一次，确认同一条视频能稳定播放。", "若问题只偶尔出现，在它复现时重新记录两个结果。"]],
    reverse: ["开启代理时能正常投屏", "这组结果里，故障出现在关闭代理时。保留可用配置，先核实差异。",
      ["用同一视频、同一台设备，调换测试顺序再比一次。", "如果关闭代理后连视频页面都打不开，那一项应选「无法测试」。", "如果只有某条内容受影响，再换一条本地网络可访问的普通视频比较。"]],
  };

  function diagnose(off = "skip", on = "skip", probe = "skip") {
    const known = (options, value) => Object.prototype.hasOwnProperty.call(options, value);
    if (!known(stages, off) || !known(stages, on) || !known(probes, probe)) {
      throw new RangeError("未知的测试结果");
    }
    const focus = on === "skip" ? off : on;
    const both = on !== "skip" && off !== "skip";
    const seen = ["seen", "connect", "play", "ok"].includes(off);
    let key = { skip: "start", missing: "discovery" }[focus] || focus;
    if (on === "missing" && seen) key = "vpnDiscovery";
    if (on === "connect" && ["play", "ok"].includes(off)) key = "vpnConnect";
    if (on === "play" && off === "ok") key = "vpnPlay";
    if (on === "ok" && both && !["seen", "ok"].includes(off)) key = "reverse";
    const [title, why, steps] = advice[key];
    let note = "";
    if (both && off !== on && !key.startsWith("vpn") && key !== "reverse") {
      note = "两次进度不同。这里按开启代理的结果排查，换个顺序再测一次，确认能否复现。";
    } else if (!both && !["start", "ok"].includes(key)) {
      note = "只有一次记录，暂时无法判断代理是否有影响。";
    }
    return { key, title, why, steps, note, extra: evidence[probe], focus };
  }

  function parseIP(raw) {
    const parts = raw.trim().split(".");
    if (parts.length !== 4 || parts.some(x => !/^(0|[1-9]\d{0,2})$/.test(x) || +x > 255)) {
      throw new Error("请填写标准 IPv4 地址，例如 192.168.1.23。");
    }
    return parts.reduce((ip, x) => ip * 256 + Number(x), 0);
  }

  function formatIP(ip) {
    return [24, 16, 8, 0].map(n => (ip >>> n) & 255).join(".");
  }

  function prefixLength(mask) {
    const value = mask.trim();
    if (/^\/?[1-9]\d?$/.test(value)) return Number(value.replace("/", ""));
    const bits = parseIP(value).toString(2).padStart(32, "0");
    if (!/^1+0*$/.test(bits)) throw new Error("子网掩码必须连续，请核对网络详情。");
    return bits.indexOf("0") === -1 ? 32 : bits.indexOf("0");
  }

  function privatePrefix(ip) {
    if ((ip >>> 24) === 10) return 8;
    if ((ip >>> 20) === 0xac1) return 12;
    if ((ip >>> 16) === 0xc0a8) return 16;
    throw new Error("这里只处理家庭网络的私有 IPv4 地址，请核对 Wi-Fi 详情。");
  }

  // The shared mask must be read from the LAN, never inferred from the IP.
  function compare(phone, screen, mask) {
    if (![phone, screen, mask].every(x => x.trim())) throw new Error("请补齐两个地址和实际掩码。");
    const a = parseIP(phone), b = parseIP(screen);
    const min = Math.max(privatePrefix(a), privatePrefix(b));
    const bits = prefixLength(mask);
    if (bits < min || bits > 30) throw new Error("掩码超出此工具支持的家庭私网范围，请核对前缀长度。");
    if (a === b) throw new Error("两个地址相同。请分别查看手机和大屏的 Wi-Fi 地址。");
    const size = 2 ** (32 - bits);
    const network = ip => ip - ip % size;
    if ([a, b].some(ip => ip % size === 0 || ip % size === size - 1)) {
      throw new Error("输入包含网络地址或广播地址，请改填设备地址。");
    }
    const subnet = ip => formatIP(network(ip)) + "/" + bits;
    return { same: network(a) === network(b), phoneNet: subnet(a), screenNet: subnet(b), screen: formatIP(b) };
  }

  function ruleFor(lan, result) {
    if (!lan.same || result.key !== "vpnConnect") return "";
    return "- IP-CIDR," + lan.screen + "/32,DIRECT,no-resolve";
  }

  function report(off, on, probe) {
    const result = diagnose(off, on, probe);
    return ["投屏自查 · 手动记录", "关闭代理 · " + stages[off], "开启代理 · " + stages[on],
      "电脑测试页 · " + probes[probe], result.title, result.why, result.note, result.extra,
      ...result.steps.map((step, i) => (i + 1) + ". " + step)].filter(Boolean).join("\n");
  }
  return { stages, probes, diagnose, compare, ruleFor, report };
})();

if (typeof module !== "undefined") module.exports = CastCheck;
