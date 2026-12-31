import { track } from "./analytics.js";

const LAST_KEY = "yoon-molly-story-last";
const POS_KEY = "yoon-molly-story-pos";
const MARK_KEY = "yoon-molly-story-marks";

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private mode */
  }
}

function essaySlug() {
  return document.body.dataset.essay || "";
}

function essayId() {
  const id = essaySlug();
  if (!id) return "";
  const lang = document.documentElement.lang;
  return lang === "en" || lang === "ja" ? `${lang}:${id}` : id;
}

function savePosition() {
  const id = essayId();
  if (!id) return;
  const positions = readJson(POS_KEY, {});
  positions[id] = Math.round(window.scrollY);
  writeJson(POS_KEY, positions);
  writeJson(LAST_KEY, { id: essaySlug(), y: positions[id], title: document.body.dataset.essayTitle || "" });
}

function restorePosition() {
  const id = essayId();
  if (!id) return;
  const positions = readJson(POS_KEY, {});
  const y = Number(positions[id] || 0);
  if (y > 40) window.scrollTo(0, y);
}

function updateProgress() {
  const bar = document.querySelector("[data-read-progress]");
  if (!bar) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const ratio = max > 0 ? Math.min(1, window.scrollY / max) : 0;
  bar.style.width = `${Math.round(ratio * 100)}%`;
}

function renderContinue() {
  const box = document.querySelector("[data-continue-story]");
  if (!box) return;
  const last = readJson(LAST_KEY, null);
  if (!last?.id) {
    box.hidden = true;
    return;
  }
  const link = box.querySelector("a");
  if (link) {
    const base = link.dataset.storyBase || "/stories/";
    link.setAttribute("href", `${base}${last.id}/`);
    const label = box.querySelector("[data-continue-title]");
    if (label) label.textContent = last.title || last.id;
  }
  box.hidden = false;
}

function bindBookmark() {
  const button = document.querySelector("[data-bookmark]");
  if (!button) return;
  const id = essayId();
  const marks = new Set(readJson(MARK_KEY, []));
  const paint = () => {
    const on = marks.has(id);
    button.setAttribute("aria-pressed", on ? "true" : "false");
    button.textContent = on ? button.dataset.onLabel : button.dataset.offLabel;
  };
  paint();
  button.addEventListener("click", () => {
    if (marks.has(id)) marks.delete(id);
    else marks.add(id);
    writeJson(MARK_KEY, [...marks]);
    savePosition();
    paint();
    track("essay_bookmark", {
      essay_id: id,
      essay_title: document.body.dataset.essayTitle || "",
      bookmarked: marks.has(id) ? "1" : "0",
    });
  });
}

export function initStoriesPage() {
  renderContinue();
  if (!essayId()) return;
  track("essay_read", {
    essay_id: essayId(),
    essay_title: document.body.dataset.essayTitle || "",
  });
  restorePosition();
  updateProgress();
  bindBookmark();
  let timer = 0;
  window.addEventListener(
    "scroll",
    () => {
      updateProgress();
      window.clearTimeout(timer);
      timer = window.setTimeout(savePosition, 200);
    },
    { passive: true },
  );
  window.addEventListener("pagehide", savePosition);
}
