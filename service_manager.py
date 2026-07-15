import json
import os
import signal
import subprocess
import sys
import time


class ServiceManager:
    def __init__(self, config_path):
        with open(config_path, 'r', encoding='utf-8') as handle:
            config = json.load(handle)

        self.base_dir = os.path.dirname(os.path.abspath(config_path))
        self.restart_delay = float(config.get('restartDelaySeconds', 2))
        self.shutdown_grace = float(config.get('shutdownGraceSeconds', 5))
        self.services = []
        for service in config.get('services', []):
            self.services.append({
                'name': service['name'],
                'command': service['command'],
                'process': None,
                'restart_at': 0.0,
            })

        self.stopping = False

    def start_service(self, service):
        print(f"[manager] starting {service['name']}: {' '.join(service['command'])}", flush=True)
        service['process'] = subprocess.Popen(service['command'], cwd=self.base_dir)
        service['restart_at'] = 0.0

    def stop_all(self):
        self.stopping = True
        for service in self.services:
            process = service.get('process')
            if process and process.poll() is None:
                process.terminate()

        deadline = time.time() + self.shutdown_grace
        for service in self.services:
            process = service.get('process')
            if not process or process.poll() is not None:
                continue

            timeout = max(0.0, deadline - time.time())
            try:
                process.wait(timeout=timeout)
            except subprocess.TimeoutExpired:
                process.kill()

    def run(self):
        for service in self.services:
            self.start_service(service)

        while not self.stopping:
            now = time.time()
            for service in self.services:
                process = service.get('process')
                if process is None:
                    continue

                return_code = process.poll()
                if return_code is None:
                    continue

                if service['restart_at'] == 0.0:
                    service['restart_at'] = now + self.restart_delay
                    print(
                        f"[manager] {service['name']} exited with code {return_code}; restarting in {self.restart_delay:.0f}s",
                        flush=True,
                    )

                if now >= service['restart_at']:
                    self.start_service(service)

            time.sleep(0.5)


def main():
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python service_manager.py <config-path>')

    manager = ServiceManager(sys.argv[1])

    def handle_signal(signum, _frame):
        print(f'[manager] received signal {signum}; stopping services', flush=True)
        manager.stop_all()
        raise SystemExit(0)

    signal.signal(signal.SIGINT, handle_signal)
    signal.signal(signal.SIGTERM, handle_signal)

    try:
        manager.run()
    finally:
        manager.stop_all()


if __name__ == '__main__':
    main()