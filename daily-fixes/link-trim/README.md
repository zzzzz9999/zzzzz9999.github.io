# LinkTrim

分享视频时想去掉推广参数，又要保留从第 90 秒开始播放的设置。LinkTrim 只移除清单里的字段，保留其他参数的值、原始编码、重复项、顺序和页面锚点。

一个离线命令行工具，也能作为 CommonJS 模块使用。Node.js 20+，无需安装第三方依赖，不会访问输入的网址。

## 快速开始

下载 [link_trim.cjs](./link_trim.cjs) 和 [sample.txt](./sample.txt)，在同一目录运行。

```sh
node link_trim.cjs "https://example.org/watch?v=12&utm_source=chat&t=90#part2"
```

输出为 `https://example.org/watch?v=12&t=90#part2`。直接传参时用引号包住完整链接。

### 批量处理

每行一个完整 HTTP 或 HTTPS 链接，UTF-8 编码。可先用 `--report` 查看处理情况，再将结果写入**新的文件名**。重定向可能覆盖目标文件，请勿让输入输出指向同一路径。

```sh
# macOS / Linux
node link_trim.cjs --report < sample.txt
node link_trim.cjs < sample.txt > cleaned.txt
```

```powershell
# PowerShell
Get-Content -Encoding utf8 sample.txt | node link_trim.cjs | Set-Content -Encoding utf8 cleaned.txt
```

从剪贴板读取并在终端预览，保留原剪贴板内容。

```sh
# macOS
pbpaste | node link_trim.cjs
```

```powershell
# PowerShell
Get-Clipboard | node link_trim.cjs
```

### 规则与例外

- 默认移除常见的 `utm_source`、`utm_campaign`、`gclid`、`fbclid` 等字段，完整清单见源码中的 `TRACKING`。字段名忽略大小写。使用 `--keep utm_source` 可保留指定参数，此选项可重复。
- 默认保留 `s` 和 `t`。指定 `--x-share` 时，才会额外移除指定 X 或 Twitter 域名下形如 `/用户名/status/数字` 或 `/i/web/status/数字` 的帖子链接中的这两个参数。不会修改其他站点的视频时间戳。
- 遇到 `sig`、`token`、`state` 等保留字段，或参数串包含未编码的分号，整条原样返回。不会展开短链，也不会递归清理嵌套链接。
- 跳过空行。发现无效链接时整批停止，退出码为 2，标准输出为空。报告模式只写行号、状态和移除的字段名。
- 普通输出可能包含私人参数。请勿处理或转发登录、支付、找回密码等敏感链接。公开分享前，请检查清理后的目标地址与需要保留的功能。

### 嵌入其他脚本

```js
const { clean } = require("./link_trim.cjs");
const result = clean("https://example.org/?utm_source=test&lang=zh");
console.log(result.url); // https://example.org/?lang=zh
```

运行 `node --test test.cjs` 检查行为。项目采用 [MIT 许可](../LICENSE)。
