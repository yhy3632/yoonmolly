import { fromRoot } from "./paths.js";

const cache = new Map();

export async function loadLyrics(id) {
  if (cache.has(id)) return cache.get(id);
  const pending = fetch(fromRoot(`data/lyrics/${id}.json`))
    .then((response) => (response.ok ? response.json() : []))
    .then((rows) => (Array.isArray(rows) ? rows.filter((row) => row && row.line) : []))
    .catch(() => []);
  cache.set(id, pending);
  return pending;
}

export function renderLyrics(container, lines, missingText) {
  if (!container) return;
  container.replaceChildren();
  container.classList.add("lyric-lines");
  if (!lines.length) {
    const empty = document.createElement("p");
    empty.className = "lyric-missing";
    empty.textContent = missingText;
    container.append(empty);
    return;
  }
  lines.forEach((row, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "lyric-line";
    button.dataset.lyricIndex = String(index);
    button.dataset.lyricTime = String(row.t);
    button.textContent = row.line;
    container.append(button);
  });
}

export function activeLyricIndex(lines, time) {
  let current = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (time + 0.05 >= Number(lines[index].t)) current = index;
    else break;
  }
  return current;
}

export function paintLyrics(container, lines, time, { scroll = true } = {}) {
  if (!container || !lines.length) return -1;
  const current = activeLyricIndex(lines, time);
  container.querySelectorAll(".lyric-line").forEach((line, index) => {
    const on = index === current;
    line.classList.toggle("is-current", on);
    if (on) line.setAttribute("aria-current", "true");
    else line.removeAttribute("aria-current");
  });
  if (!scroll) return current;
  const active = container.querySelector(".lyric-line.is-current");
  if (active) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    active.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }
  return current;
}

export function bindLyricSeek(container, audio) {
  container?.addEventListener("click", (event) => {
    const line = event.target.closest(".lyric-line");
    if (!line || !audio) return;
    const time = Number(line.dataset.lyricTime);
    if (!Number.isFinite(time)) return;
    audio.currentTime = time;
    if (audio.paused) audio.play().catch(() => {});
  });
}
