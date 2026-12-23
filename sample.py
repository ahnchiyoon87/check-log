"""처음 켰을 때 보이는 예시 기록 — sample.csv의 「며칠 전」을 오늘에 맞춘 날짜로 바꾼다."""
import csv
from datetime import datetime, timedelta, timezone
from pathlib import Path

KOREA = timezone(timedelta(hours=9))


def load():
    today = datetime.now(KOREA)
    with open(Path(__file__).parent / "sample.csv", encoding="utf-8", newline="") as f:
        return [{
            "id": f"sample-{number:02d}",
            "at": f"{today - timedelta(days=int(row['days_ago'])):%Y-%m-%d} {row['time']}:00",
            "machine": row["machine"],
            "temp": float(row["temp"]),
            "memo": row["memo"],
            "done": row["done"] == "1",
        } for number, row in enumerate(csv.DictReader(f), 1)]
