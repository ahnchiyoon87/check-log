"""점검 기록을 두는 곳 — 지금은 서버 안(메모리)이라, 서버가 꺼지면 새로 적은 기록이 사라진다."""
import csv
import uuid
from pathlib import Path

SAVED_IN = "서버 안 (꺼지면 사라집니다)"

with open(Path(__file__).parent / "sample.csv", encoding="utf-8", newline="") as f:
    checks = [{**row, "temp": float(row["temp"]), "done": row["done"] == "1"} for row in csv.DictReader(f)]


def load():
    return sorted(checks, key=lambda c: c["at"], reverse=True)[:40]


def add(check):
    checks.append({"id": uuid.uuid4().hex, **check})


def finish(check_id):
    for check in checks:
        if check["id"] == check_id:
            check["done"] = True
            return True
    return False
