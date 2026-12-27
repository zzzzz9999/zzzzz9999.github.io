"""Run with python3 -m unittest -v test_lan.py. Only loopback is used."""
import http.client
import threading
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch

from lan_check import CheckPage, CheckServer, home_ip


class LoopbackTestServer(CheckServer):
    def verify_request(self, request, client_address):
        return client_address[0] == "127.0.0.1"

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.handled.set()


class TestCheck(unittest.TestCase):
    def test_network_scope(self):
        for ip in ["127.0.0.1", "0.0.0.0", "8.8.8.8", "172.32.0.1", "169.254.1.2", "::1", "bad"]:
            with self.assertRaises(ValueError):
                home_ip(ip)
            self.assertFalse(CheckServer.verify_request(None, None, (ip, 8080)))
        for ip in ["10.2.3.4", "192.168.0.2", "172.16.0.1", "172.31.255.254"]:
            self.assertEqual(home_ip(ip), ip)
            self.assertTrue(CheckServer.verify_request(None, None, (ip, 8080)))

    def setUp(self):
        self.server = LoopbackTestServer(("127.0.0.1", 0), CheckPage)
        self.server.handled = threading.Event()
        self.server.expected_host = f"127.0.0.1:{self.server.server_port}"
        self.thread = threading.Thread(target=self.server.serve_forever, args=(0.01,))
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()

    def get(self, path="/", host=None, method="GET"):
        self.server.handled.clear()
        conn = http.client.HTTPConnection(*self.server.server_address, timeout=3)
        try:
            conn.request(method, path, headers={"Host": host or self.server.expected_host})
            res = conn.getresponse()
            body = res.read().decode("utf-8")
            # The server prints the code after sending the body. Keep stdout
            # redirected until this request's handler has actually finished.
            self.assertTrue(self.server.handled.wait(3), "request handler did not finish")
            return res.status, res.headers, body
        finally:
            conn.close()

    def test_fresh_codes_match_terminal_without_client_addresses(self):
        with patch("lan_check.secrets.randbelow", side_effect=[3456, 876543]), redirect_stdout(StringIO()) as out:
            for code in ("003456", "876543"):
                status, headers, body = self.get()
                self.assertEqual(status, 200)
                self.assertEqual(headers["Cache-Control"], "no-store")
                self.assertIn(code, body)
        self.assertIn("003456", out.getvalue())
        self.assertIn("876543", out.getvalue())
        self.assertNotIn("127.0.0.1", out.getvalue())

    def test_no_file_access_or_other_hosts(self):
        self.assertEqual(self.get("/lan_check.py")[0], 404)
        self.assertEqual(self.get("/?secret")[0], 404)
        self.assertEqual(self.get(host="example.org")[0], 404)
        self.assertEqual(self.get(method="POST")[0], 501)


if __name__ == "__main__":
    unittest.main()
