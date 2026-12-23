"""점검 기록을 두는 곳 — 구글의 데이터베이스(Firestore)라, 서버가 꺼졌다 켜져도 남는다."""
import csv
from pathlib import Path

from google.cloud import firestore

SAVED_IN = "데이터베이스 (꺼져도 남습니다)"

checks = firestore.Client().collection("checks")

if not next(checks.limit(1).stream(), None):  # 처음 한 번만 예시 기록을 넣는다
    with open(Path(__file__).parent / "sample.csv", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            checks.document(row.pop("id")).set({**row, "temp": float(row["temp"]), "done": row["done"] == "1"})


def load():
    newest = checks.order_by("at", direction=firestore.Query.DESCENDING).limit(40)
    return [{"id": doc.id, **doc.to_dict()} for doc in newest.stream()]


def add(check):
    checks.add(check)


def finish(check_id):
    doc = checks.document(check_id)
    if not doc.get().exists:
        return False
    doc.update({"done": True})
    return True
