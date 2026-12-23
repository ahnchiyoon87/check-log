"""점검 기록을 두는 곳 — 지금은 서버 안(메모리)이라, 서버가 꺼지면 새로 적은 기록이 사라진다."""
import uuid

import sample

SAVED_IN = "서버 안 (꺼지면 사라집니다)"

checks = sample.load()


def load():
    return sorted(checks, key=lambda check: check["at"], reverse=True)[:50]


def add(check):
    checks.append({"id": uuid.uuid4().hex, **check})


def set_done(check_id, done):
    for check in checks:
        if check["id"] == check_id:
            check["done"] = done
            return True
    return False
