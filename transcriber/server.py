"""아이폰 녹음 앱이 보낸 소리를 이 PC에서 텍스트로 바꿔 준다.

POST /transcripts        본문에 소리 파일을 담아 보내면 {"id": ...}를 돌려준다.
GET  /transcripts/<id>   {"status": "pending" | "done" | "error", "text": ...}

변환이 오래 걸려도 연결이 끊기지 않도록 접수와 결과 조회를 나눴다.
소리와 텍스트는 메모리에만 두고 PC에 저장하지 않는다.
"""

import hashlib
import io
import json
import os
import queue
import threading
import traceback
from collections import OrderedDict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("TRANSCRIBER_PORT", "8300"))
MODEL = os.environ.get("TRANSCRIBER_MODEL", "large-v3-turbo")
MAX_UPLOAD_BYTES = 50 * 1024 * 1024
MAX_JOBS = 500


def load_transcribe():
    from faster_whisper import WhisperModel

    model = WhisperModel(MODEL, device="cpu", compute_type="int8")

    def transcribe(audio: bytes) -> str:
        # vad_filter: 말이 없는 구간에서 없는 문장을 지어내는 것을 줄인다.
        segments, _ = model.transcribe(
            io.BytesIO(audio),
            language="ko",
            vad_filter=True,
            condition_on_previous_text=False,
        )
        return " ".join(segment.text.strip() for segment in segments).strip()

    return transcribe


class Jobs:
    """들어온 순서대로 하나씩 변환한다. 같은 소리를 다시 보내면 앞의 결과를 쓴다."""

    def __init__(self, transcribe):
        self._transcribe = transcribe
        self._lock = threading.Lock()
        self._results = OrderedDict()
        self._queue = queue.Queue()
        threading.Thread(target=self._work, daemon=True).start()

    def submit(self, audio: bytes) -> str:
        job_id = hashlib.sha256(audio).hexdigest()
        with self._lock:
            known = self._results.get(job_id)
            if known is None or known["status"] == "error":
                self._results[job_id] = {"status": "pending"}
                self._queue.put((job_id, audio))
                self._forget_old()
        return job_id

    def get(self, job_id: str):
        with self._lock:
            return self._results.get(job_id)

    def _forget_old(self):
        finished = [key for key, value in self._results.items() if value["status"] != "pending"]
        for key in finished[: max(0, len(self._results) - MAX_JOBS)]:
            del self._results[key]

    def _work(self):
        while True:
            job_id, audio = self._queue.get()
            try:
                result = {"status": "done", "text": self._transcribe(audio)}
            except Exception:
                traceback.print_exc()
                result = {"status": "error"}
            with self._lock:
                self._results[job_id] = result


def make_handler(jobs: Jobs):
    class Handler(BaseHTTPRequestHandler):
        timeout = 60

        def do_POST(self):
            if self.path != "/transcripts":
                return self._reply(404, {"error": "not found"})
            try:
                length = int(self.headers.get("Content-Length", ""))
            except ValueError:
                return self._reply(411, {"error": "length required"})
            if not 0 < length <= MAX_UPLOAD_BYTES:
                return self._reply(413, {"error": "bad size"})
            audio = self.rfile.read(length)
            if len(audio) != length:
                return self._reply(400, {"error": "incomplete upload"})
            self._reply(202, {"id": jobs.submit(audio)})

        def do_GET(self):
            prefix = "/transcripts/"
            result = jobs.get(self.path[len(prefix):]) if self.path.startswith(prefix) else None
            if result is None:
                return self._reply(404, {"error": "not found"})
            self._reply(200, result)

        def _reply(self, status: int, body: dict):
            data = json.dumps(body, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    return Handler


class Server(ThreadingHTTPServer):
    # Windows에서는 이 값이 켜져 있으면 같은 포트에 두 번 실행돼도 오류가 나지 않는다.
    allow_reuse_address = os.name != "nt"


def main():
    print(f"모델을 준비하는 중입니다: {MODEL} (처음에는 내려받느라 오래 걸립니다)", flush=True)
    jobs = Jobs(load_transcribe())
    server = Server(("0.0.0.0", PORT), make_handler(jobs))
    print(f"준비됐습니다. 포트 {PORT}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
