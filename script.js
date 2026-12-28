const API_URL = "https://mental-health-score-predictor-enwg.onrender.com/predict";

const $ = (id) => document.getElementById(id);
const form = $("form");
const parts = [
  ["Sleep_Hours_Per_Night", "Sleep", "#7c8cf8"],
  ["Study_Hours", "Study", "#4fd1c5"],
  ["Avg_Daily_Usage_Hours", "Social media", "#e58fb1"],
  ["Physical_Activity_Hours", "Activity", "#e9c46a"],
];

const arcs = parts.map(([, , color]) => {
  const arc = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  Object.entries({ cx: 60, cy: 60, r: 50, pathLength: 24 }).forEach(([k, v]) => arc.setAttribute(k, v));
  arc.style.stroke = color;
  $("dial").append(arc);
  return arc;
});

function drawDay() {
  const hours = parts.map(([name]) => Number(form.elements[name].value));
  const total = hours.reduce((a, b) => a + b, 0);
  const scale = 24 / Math.max(total, 24);
  let start = 0;
  $("legend").innerHTML = "";

  parts.forEach(([name, label, color], i) => {
    const input = form.elements[name];
    input.parentElement.style.setProperty("--c", color);
    input.parentElement.querySelector("output").textContent = `${hours[i]} h`;
    arcs[i].style.strokeDasharray = `${hours[i] * scale} 24`;
    arcs[i].style.strokeDashoffset = -start;
    start += hours[i] * scale;

    const li = document.createElement("li");
    li.textContent = label;
    li.style.setProperty("--c", color);
    $("legend").append(li);
  });

  $("stats").innerHTML = parts.map(([, label], i) =>
    `<div class="card"><span>${label}</span><strong>${hours[i]} h</strong></div>`).join("");
  $("free").textContent = `${Math.abs(24 - total)} h`;
  $("freeText").textContent = total > 24 ? "over 24 hours" : "left in your day";
}

let current = 0;      // score on screen
let previous = null;  // last prediction, for comparison
let live = false;     // auto-update after the first prediction
let requestId = 0;
let scores = [];
let timer;
let frame;

function countTo(target) {
  cancelAnimationFrame(frame);
  const from = current;
  const began = performance.now();
  const step = (now) => {
    const t = Math.min((now - began) / 900, 1);
    current = from + (target - from) * (1 - (1 - t) ** 3);
    $("score").textContent = current.toFixed(2);
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

async function predict() {
  if (!form.reportValidity()) return;
  const id = ++requestId;
  const data = Object.fromEntries(new FormData(form));
  ["Age", "Daily_Unlocks", ...parts.map((p) => p[0])].forEach((k) => (data[k] = Number(data[k])));
  document.querySelector(".gauge").classList.add("loading");

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error(`The server rejected the request (${response.status}). Check your entries.`);
    const score = (await response.json()).predicted_mental_health_score;
    if (id !== requestId) return; // a newer request replaced this one

    const change = previous === null ? null : score - previous;
    $("delta").textContent = change === null ? ""
      : Math.abs(change) < 0.005 ? "No change"
      : `${change > 0 ? "▲ +" : "▼ −"}${Math.abs(change).toFixed(2)} from last result`;
    previous = score;
    live = true;
    $("ring").style.strokeDasharray = `${score} 10`;
    countTo(score);
    scores = [...scores, score].slice(-7);
    $("history").innerHTML = scores.map((s) =>
      `<div class="bar"><span>${s.toFixed(1)}</span><i style="height:${s * 10}px"></i></div>`).join("");
    $("message").textContent = "Now change a habit to see how the estimate moves.";
  } catch (error) {
    if (id !== requestId) return;
    cancelAnimationFrame(frame);
    live = false;
    previous = null;
    current = 0;
    $("score").textContent = "–";
    $("delta").textContent = "";
    $("ring").style.strokeDasharray = "0 10";
    $("message").textContent = error instanceof TypeError
      ? "Can’t reach the server. Start it with: uvicorn main:app --reload"
      : error.message;
  }
  document.querySelector(".gauge").classList.remove("loading");
}

form.addEventListener("input", () => {
  drawDay();
  if (!live) return;
  clearTimeout(timer);
  timer = setTimeout(() => { if (form.checkValidity()) predict(); }, 400);
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(timer);
  predict();
  if (form.checkValidity()) show("result");
});

function show(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.toggle("active", s.id === id));
  document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.go === id));
  window.scrollTo(0, 0);
}
document.querySelectorAll("nav button").forEach((b) => b.addEventListener("click", () => show(b.dataset.go)));

$("today").textContent = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
drawDay();
