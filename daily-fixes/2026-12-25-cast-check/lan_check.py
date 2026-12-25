"""Three-minute, read-only HTTP check for a trusted home Wi-Fi. Python 3.9+."""
import argparse
import ipaddress
import secrets
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PRIVATE = [ipaddress.IPv4Network(net) for net in
           ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")]


def home_ip(text):
    address = ipaddress.IPv4Address(text)
    if not any(address in network for network in PRIVATE):
        raise ValueError("需要 Wi-Fi 私有 IPv4 地址")
    return str(address)


class CheckServer(ThreadingHTTPServer):
    def verify_request(self, request, client_address):
        try:
            home_ip(client_address[0])
        except ValueError:
            return False
        return True


class CheckPage(BaseHTTPRequestHandler):
    timeout = 3
    server_version = "CastCheck"
    sys_version = ""

    def log_message(self, *args):
        pass  # No IP addresses or request data in the console.

    def do_GET(self):
        if self.path != "/" or self.headers.get("Host") != self.server.expected_host:
            self.send_error(404)
            return
        code = f"{secrets.randbelow(1_000_000):06d}"
        page = f"""<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>投屏自查 · 本地连通测试</title>
<style>body{{margin:12vh auto;max-width:25rem;padding:24px;
font:18px/1.7 system-ui;color:#163933;background:#edf6f0}}
strong{{font:700 46px monospace;letter-spacing:.08em}}a{{color:#007052}}</style>
<h1>已打开电脑测试页</h1><strong>{code}</strong>
<p>核对电脑刚显示的六位数字。切换代理后点下方重测，每次都要看到电脑给出新记录。</p>
<a href="/">重新测试</a><p>仅验证此浏览器到这台电脑的 HTTP 连接。</p></html>"""
        payload = page.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy",
                         "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(payload)
        print("收到测试请求，核对码", code, flush=True)


def main():
    parser = argparse.ArgumentParser(description="在自己的可信家庭 Wi-Fi 临时启动测试页。")
    parser.add_argument("address", help="电脑的 Wi-Fi 私有 IPv4 地址")
    args = parser.parse_args()
    try:
        ip = home_ip(args.address)
        server = CheckServer((ip, 0), CheckPage)
    except (OSError, ValueError):
        parser.error("请填写本机有效的 Wi-Fi 私有 IPv4 地址，并检查本机能否监听。")
    with server:
        server.expected_host = f"{ip}:{server.server_port}"
        server.timeout = 0.4
        print(f"手机浏览器打开 http://{server.expected_host}/", flush=True)
        print("有效期 3 分钟。每次核对手机和电脑上新出现的数字。按 Ctrl+C 可提前结束。", flush=True)
        deadline = time.monotonic() + 180
        try:
            while time.monotonic() < deadline:
                server.handle_request()
        except KeyboardInterrupt:
            pass
    print("测试已结束。")


if __name__ == "__main__":
    main()
