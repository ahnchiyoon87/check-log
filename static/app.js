const $ = id => document.getElementById(id);
const MEMOS = ["이상 없음", "소음이 큼", "진동이 심함", "기름이 샘"];
const NEAR = 0.95;                       // 기준 온도의 95%부터 「기준에 가까움」
const PAGE = 10;                         // 기록을 한 번에 보여 주는 줄 수
let data = null, filter = "전체", shown = PAGE, fresh = null;

/* ---------- 작은 도구 ---------- */
function el(tag, options = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(options)) key.startsWith("on") ? node.addEventListener(key.slice(2), value) : key in node ? node[key] = value : node.setAttribute(key, value);
  node.append(...children.filter(child => child !== null && child !== undefined));
  return node;
}
function svg(tag, attributes) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const key in attributes) node.setAttribute(key, attributes[key]);
  return node;
}
const day = at => new Date(at.replace(" ", "T"));
const clock = at => at.slice(11, 16);
const date = at => day(at).toLocaleDateString("ko-KR", { month: "long", day: "numeric", weekday: "long" });
function when(at) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - day(at).setHours(0, 0, 0, 0)) / 864e5);
  return (days === 0 ? "오늘" : days === 1 ? "어제" : date(at).replace(/ .요일$/, "")) + " " + clock(at);
}
function judge(machine, temp) {
  const limit = data.machines[machine];
  return temp > limit ? "over" : temp >= limit * NEAR ? "near" : "good";
}
const waiting = check => judge(check.machine, check.temp) === "over" && !check.done;
const LABEL = { good: "정상", near: "기준에 가까움", over: "기준 넘음" };
const tag = (kind, text = LABEL[kind]) => el("span", { className: "tag " + kind }, text);

/* ---------- 서버와 주고받기 ---------- */
async function call(path, method, body) {
  const response = await fetch("/api/checks" + path, method && { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.error);
  return answer;
}
async function refresh() {
  try { data = await call(""); $("broken").hidden = true; }
  catch { $("broken").hidden = false; if (!data) $("headline").textContent = "기록을 불러오지 못했습니다"; return; }
  draw();
}
async function mark(check, done) {
  try { await call("/" + check.id, "PATCH", { done }); }
  catch { return toast("저장하지 못했습니다. 다시 눌러 주세요."); }
  toast(done ? `${check.machine} 조치를 마쳤습니다` : "조치 완료를 되돌렸습니다", done && ["되돌리기", () => mark(check, false)]);
  refresh();
}

/* ---------- 화면 그리기 ---------- */
function show(name) { filter = name; shown = PAGE; draw(); }
function draw() {
  const { checks, machines } = data, todo = checks.filter(waiting);
  $("where").textContent = data.where; $("saved").textContent = data.saved_in; $("env").hidden = false;

  $("headline").className = "";
  $("headline").replaceChildren(...todo.length ? ["조치할 것이 ", el("b", {}, todo.length + "건"), " 있습니다"] : ["지금 조치할 것이 없습니다"]);
  $("latest").textContent = checks.length ? `마지막 점검은 ${when(checks[0].at)}, ${checks[0].machine}입니다.` : "아직 점검 기록이 없습니다.";
  $("alerts").replaceChildren(...todo.map(check => el("li", {},
    el("strong", {}, check.temp.toFixed(1), el("small", {}, "°C")),
    el("div", {}, el("h3", {}, check.machine), el("p", {}, `기준 ${machines[check.machine]}°C보다 ${(check.temp - machines[check.machine]).toFixed(1)}°C 높음 · ${when(check.at)}${check.memo ? " · " + check.memo : ""}`)),
    el("button", { className: "button", onclick: event => { event.target.disabled = true; mark(check, true).finally(() => event.target.disabled = false); } }, "조치 완료"))));

  $("machines").replaceChildren(...Object.keys(machines).map(machine));
  $("filters").replaceChildren(...["전체", "조치할 것", ...Object.keys(machines)].map(name =>
    el("button", { type: "button", "aria-pressed": name === filter, onclick: () => show(name) }, name)));
  log();
  if (!$("choices").children.length) choices();
}

function machine(name) {
  const list = data.checks.filter(check => check.machine === name), last = list[0], limit = data.machines[name];
  const kind = last && judge(name, last.temp);
  return el("article", { className: "machine" },
    el("header", {}, el("h3", {}, name), last ? (kind === "over" && last.done ? tag("", "조치 완료") : tag(kind)) : tag("", "기록 없음")),
    el("p", { className: "value" }, last ? last.temp.toFixed(1) : "–", el("small", {}, "°C")),
    el("p", { className: "when" }, last ? when(last.at) : "첫 점검을 남겨 보세요"),
    chart(list.slice(0, 8).reverse(), limit),
    el("footer", {}, el("button", { type: "button", onclick: () => { show(name); $("history").scrollIntoView(); } }, "기록 보기"), el("button", { type: "button", onclick: () => open(name) }, "점검하기")));
}

function chart(list, limit) {
  const box = el("div", { className: "chart" }), W = 240, H = 84, temps = list.map(check => check.temp);
  const high = Math.max(limit, ...temps), low = Math.min(limit, ...temps), gap = (high - low) * 0.14 || 4;
  const x = i => list.length > 1 ? 7 + i * (W - 14) / (list.length - 1) : W / 2, y = t => 14 + (high + gap - t) / (high - low + 2 * gap) * (H - 20);
  const art = svg("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", role: "img", "aria-label": `최근 ${list.length}번의 온도, 기준 ${limit}도` });
  const line = list.map((check, i) => `${x(i)},${y(check.temp)}`).join(" ");
  if (list.length > 1) art.append(svg("polygon", { points: `${x(0)},${H} ${line} ${x(list.length - 1)},${H}`, fill: "#edf2fb", opacity: .8 }));
  art.append(svg("line", { x1: 0, x2: W, y1: y(limit), y2: y(limit), stroke: "#a9b3c3", "stroke-dasharray": "3 4", "vector-effect": "non-scaling-stroke" }));
  art.append(svg("polyline", { points: line, fill: "none", stroke: "#2f62c4", "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
  box.append(art, el("span", { className: "limit", style: `position:absolute;left:4px;top:${y(limit) / H * 100}%;transform:translateY(-105%);font-size:12px;color:var(--soft)` }, `기준 ${limit}°C`));
  list.forEach((check, i) => {
    const hot = check.temp > limit, end = i === list.length - 1;
    box.append(el("span", { style: `position:absolute;left:${x(i) / W * 100}%;top:${y(check.temp) / H * 100}%;width:${hot || end ? 10 : 6}px;height:${hot || end ? 10 : 6}px;border-radius:50%;border:2px solid #fff;box-sizing:content-box;transform:translate(-50%,-50%);background:${hot ? "var(--red)" : "var(--blue)"}` }));
  });
  const tip = el("div", { className: "tip", hidden: true });
  box.append(tip);
  box.onpointermove = event => {
    if (!list.length) return;
    const area = box.getBoundingClientRect(), near = list.reduce((best, _, i) => Math.abs(x(i) / W - (event.clientX - area.left) / area.width) < Math.abs(x(best) / W - (event.clientX - area.left) / area.width) ? i : best, 0);
    tip.textContent = `${list[near].temp.toFixed(1)}°C · ${when(list[near].at)}`; tip.hidden = false;
    tip.style.left = Math.min(78, Math.max(22, x(near) / W * 100)) + "%"; tip.style.top = `calc(${y(list[near].temp) / H * 100}% - 12px)`;
  };
  box.onpointerleave = () => tip.hidden = true;
  return box;
}

function log() {
  const list = data.checks.filter(check => filter === "전체" || (filter === "조치할 것" ? waiting(check) : check.machine === filter)), out = [];
  let today = "";
  for (const check of list.slice(0, shown)) {
    if (date(check.at) !== today) out.push(el("p", { className: "day" }, today = date(check.at)));
    const kind = judge(check.machine, check.temp), limit = data.machines[check.machine];
    out.push(el("div", { className: "row" + (fresh === check.at + check.machine ? " new" : "") },
      el("time", {}, clock(check.at)), el("b", {}, check.machine),
      el("span", { className: "deg" }, el("b", {}, check.temp.toFixed(1) + "°C"), kind === "over" ? el("small", {}, "+" + (check.temp - limit).toFixed(1)) : null),
      el("span", { className: "memo" }, check.memo),
      el("span", { className: "state" }, check.done ? el("button", { className: "undo", type: "button", onclick: () => mark(check, false) }, "되돌리기") : null, check.done ? tag("", "조치 완료") : kind === "good" ? el("span", { className: "plain" }, "정상") : tag(kind))));
  }
  if (list.length > shown) out.push(el("button", { className: "button more", type: "button", onclick: () => { shown += PAGE; log(); } }, `기록 ${list.length - shown}개 더 보기`));
  $("log").replaceChildren(...out.length ? out : [el("div", { className: "empty" }, filter === "조치할 것" ? "조치할 것이 없습니다." : "아직 기록이 없습니다.")]);
}

/* ---------- 점검 기록하기 ---------- */
function choices() {
  $("choices").append(...Object.entries(data.machines).map(([name, limit]) =>
    el("label", {}, el("input", { type: "radio", name: "machine", value: name, onchange: tell }), name, el("small", {}, `기준 ${limit}°C`))));
  $("chips").append(...MEMOS.map(memo => el("button", { type: "button", onclick: () => $("memo").value = memo }, memo)));
}
const picked = () => document.querySelector("[name=machine]:checked")?.value;
function open(name) {
  if (!data) return;
  $("form").reset(); $("error").textContent = "";
  if (name) document.querySelector(`[name=machine][value="${name}"]`).checked = true;
  tell(); $("sheet").showModal();
  (name ? $("temp") : document.querySelector("[name=machine]")).focus();
}
function tell() {
  $("error").textContent = "";
  const name = picked(), temp = $("temp").valueAsNumber;
  if (!name || Number.isNaN(temp)) { $("judge").textContent = name ? `${name}의 기준은 ${data.machines[name]}°C입니다` : ""; $("judge").className = "judge"; return; }
  const kind = judge(name, temp), gap = Math.abs(temp - data.machines[name]).toFixed(1);
  $("judge").className = "judge " + kind;
  $("judge").textContent = kind === "over" ? `기준보다 ${gap}°C 높습니다. 조치할 것에 올라갑니다` : kind === "near" ? `기준까지 ${gap}°C 남았습니다` : "정상입니다";
}
$("temp").oninput = tell;
document.querySelectorAll("[data-step]").forEach(button => button.onclick = () => {
  const name = picked(), last = name && data.checks.find(check => check.machine === name);
  const now = $("temp").valueAsNumber;
  $("temp").value = (Number.isNaN(now) ? last ? last.temp : 20 : now + Number(button.dataset.step)).toFixed(1); tell();
});
$("form").onsubmit = async event => {
  event.preventDefault();
  if (!picked()) return $("error").textContent = "설비를 골라 주세요.";
  if (Number.isNaN($("temp").valueAsNumber)) { $("error").textContent = "온도를 넣어 주세요."; return $("temp").focus(); }
  $("save").disabled = true;
  try {
    const name = picked();
    await call("", "POST", { machine: name, temp: $("temp").value, memo: $("memo").value });
    $("sheet").close(); filter = "전체"; shown = PAGE; await refresh();
    fresh = data.checks[0].at + data.checks[0].machine; log(); toast(`${name} 점검을 저장했습니다`);
  } catch (error) { $("error").textContent = error instanceof TypeError ? "서버와 연결이 끊겼습니다. 다시 저장해 주세요." : error.message; }
  finally { $("save").disabled = false; }
};
document.querySelectorAll("[data-open]").forEach(button => button.onclick = () => open());
$("close").onclick = () => $("sheet").close();
$("sheet").onclick = event => { if (event.target === $("sheet")) $("sheet").close(); };

/* ---------- 아래쪽 알림 ---------- */
let timer;
function toast(text, action) {
  const [message, button] = $("toast").children;
  message.textContent = text; button.textContent = action ? action[0] : ""; button.onclick = () => { $("toast").classList.remove("on"); action[1](); };
  $("toast").classList.add("on"); clearTimeout(timer); timer = setTimeout(() => $("toast").classList.remove("on"), action ? 6000 : 3000);
}

$("retry").onclick = refresh;
refresh();
