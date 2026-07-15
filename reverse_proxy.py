import json
import http.client
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse


BACKEND_HOST = '127.0.0.1'
BACKEND_PORT = 8000
PROXY_HOST = '0.0.0.0'
PROXY_PORT = 8080
HOP_BY_HOP_HEADERS = {
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'te',
    'trailers',
    'transfer-encoding',
    'upgrade',
}
PROXY_MANAGED_RESPONSE_HEADERS = {'content-length', 'server', 'date'}


def get_forwarded_proto(request_headers):
    forwarded_proto = request_headers.get('X-Forwarded-Proto')
    if forwarded_proto:
        return forwarded_proto.split(',')[0].strip()

    forwarded_header = request_headers.get('Forwarded', '')
    for part in forwarded_header.split(';'):
        key, _, value = part.partition('=')
        if key.strip().lower() == 'proto' and value:
            return value.strip().strip('"')

    host = request_headers.get('Host', '')
    if host.endswith('.app.github.dev'):
        return 'https'

    return 'http'


def get_forwarded_host(request_headers):
    forwarded_host = request_headers.get('X-Forwarded-Host')
    if forwarded_host:
        return forwarded_host.split(',')[0].strip()

    return request_headers.get('Host', f'{BACKEND_HOST}:{BACKEND_PORT}')


def build_forwarded_for(existing_value, client_ip):
    if not existing_value:
        return client_ip

    return f'{existing_value}, {client_ip}'


def format_forwarded_for(client_ip):
    if ':' in client_ip and not client_ip.startswith('['):
        return f'"[{client_ip}]"'

    return client_ip


def build_forwarded_header(existing_value, client_ip, forwarded_host, forwarded_proto):
    entry = f'for={format_forwarded_for(client_ip)};host="{forwarded_host}";proto={forwarded_proto}'
    if not existing_value:
        return entry

    return f'{existing_value}, {entry}'


class ReverseProxyHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self):
        self._proxy_request()

    def do_POST(self):
        self._proxy_request()

    def do_PUT(self):
        self._proxy_request()

    def do_DELETE(self):
        self._proxy_request()

    def do_OPTIONS(self):
        self._proxy_request()

    def do_HEAD(self):
        self._proxy_request()

    def send_json(self, payload, status=200):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)

    def build_upstream_headers(self):
        forwarded_proto = get_forwarded_proto(self.headers)
        forwarded_host = get_forwarded_host(self.headers)

        headers = {
            key: value
            for key, value in self.headers.items()
            if key.lower() not in HOP_BY_HOP_HEADERS and key.lower() != 'host'
        }
        headers['Host'] = forwarded_host
        headers['X-Forwarded-Host'] = forwarded_host
        headers['X-Forwarded-Proto'] = forwarded_proto
        headers['X-Forwarded-Port'] = '443' if forwarded_proto == 'https' else str(PROXY_PORT)
        headers['X-Forwarded-For'] = build_forwarded_for(headers.get('X-Forwarded-For'), self.client_address[0])
        headers['Forwarded'] = build_forwarded_header(
            headers.get('Forwarded'),
            self.client_address[0],
            forwarded_host,
            forwarded_proto,
        )
        return headers

    def handle_health_check(self):
        headers = self.build_upstream_headers()
        connection = http.client.HTTPConnection(BACKEND_HOST, BACKEND_PORT, timeout=10)

        try:
            connection.request('GET', '/health', headers=headers)
            response = connection.getresponse()
            response_body = response.read()
            backend_payload = json.loads(response_body.decode('utf-8')) if response_body else {}
            status = 200 if response.status == 200 else 503
            self.send_json({
                'status': 'ok' if response.status == 200 else 'degraded',
                'service': 'proxy',
                'port': PROXY_PORT,
                'backend': {
                    'statusCode': response.status,
                    'payload': backend_payload,
                },
            }, status=status)
        except Exception as error:
            self.send_json({
                'status': 'error',
                'service': 'proxy',
                'port': PROXY_PORT,
                'backend': {
                    'statusCode': 502,
                    'message': str(error),
                },
            }, status=502)
        finally:
            connection.close()

    def _proxy_request(self):
        parsed_path = urlparse(self.path)
        if parsed_path.path == '/health':
            self.handle_health_check()
            return

        content_length = int(self.headers.get('Content-Length', '0'))
        body = self.rfile.read(content_length) if content_length else None
        headers = self.build_upstream_headers()

        connection = http.client.HTTPConnection(BACKEND_HOST, BACKEND_PORT, timeout=30)
        try:
            connection.request(self.command, self.path, body=body, headers=headers)
            response = connection.getresponse()
            response_body = response.read()

            self.send_response(response.status, response.reason)
            for key, value in response.getheaders():
                if key.lower() in HOP_BY_HOP_HEADERS or key.lower() in PROXY_MANAGED_RESPONSE_HEADERS:
                    continue
                self.send_header(key, value)

            self.send_header('Content-Length', str(len(response_body)))
            self.end_headers()

            if self.command != 'HEAD':
                self.wfile.write(response_body)
        except Exception as error:
            message = f'Reverse proxy error: {error}'.encode('utf-8')
            self.send_response(502, 'Bad Gateway')
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(message)))
            self.end_headers()
            self.wfile.write(message)
        finally:
            connection.close()


if __name__ == '__main__':
    server = ThreadingHTTPServer((PROXY_HOST, PROXY_PORT), ReverseProxyHandler)
    print(f'Reverse proxy running on http://{PROXY_HOST}:{PROXY_PORT} -> http://{BACKEND_HOST}:{BACKEND_PORT}')
    server.serve_forever()