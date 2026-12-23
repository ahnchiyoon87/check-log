"""설비 점검 일지 — 점검한 온도와 메모를 남기고, 기준을 넘은 설비를 모아 본다."""
import os
from datetime import datetime, timedelta, timezone

from flask import Flask, jsonify, request

import store

KOREA = timezone(timedelta(hours=9))
MACHINES = {"1호 펌프": 60, "2호 펌프": 60, "냉각기": 30, "공기 압축기": 80}  # 설비: 기준 온도

if "K_SERVICE" in os.environ:                  # Cloud Run이 넣어 주는 값
    WHERE = "Cloud Run"
elif "KUBERNETES_SERVICE_HOST" in os.environ:  # 쿠버네티스가 넣어 주는 값
    WHERE = "쿠버네티스"
else:
    WHERE = "내 PC"

app = Flask(__name__)
app.json.sort_keys = False  # 설비를 위에 적은 차례대로 보여 준다


def refuse(message):
    return jsonify(error=message), 400


@app.get("/")
def home():
    return app.send_static_file("index.html")


@app.get("/api/checks")
def show():
    return jsonify(machines=MACHINES, checks=store.load(), where=WHERE, saved_in=store.SAVED_IN)


@app.post("/api/checks")
def add():
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return refuse("점검 내용을 읽을 수 없습니다.")
    machine, memo = str(body.get("machine")), str(body.get("memo") or "").strip()
    try:
        temp = round(float(body.get("temp")), 1)
    except (TypeError, ValueError):
        return refuse("온도를 숫자로 넣어 주세요.")
    if machine not in MACHINES:
        return refuse("설비를 골라 주세요.")
    if not -50 <= temp <= 200:
        return refuse("온도는 -50도에서 200도 사이로 넣어 주세요.")
    if len(memo) > 60:
        return refuse("메모는 60자까지 넣을 수 있습니다.")
    store.add({"at": datetime.now(KOREA).strftime("%Y-%m-%d %H:%M:%S"), "machine": machine, "temp": temp, "memo": memo, "done": False})
    return jsonify(ok=True), 201


@app.patch("/api/checks/<check_id>")
def change(check_id):
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or not isinstance(body.get("done"), bool):
        return refuse("조치 완료인지 아닌지를 알 수 없습니다.")
    if not store.set_done(check_id, body["done"]):
        return jsonify(error="없는 기록입니다."), 404
    return jsonify(ok=True)


if __name__ == "__main__":
    app.run(port=8080)
