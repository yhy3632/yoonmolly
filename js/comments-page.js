import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { voteToken } from "./vote-token.js";

const REPORT_KEY = "yoon-molly-comment-reports";

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function apiBase() {
  const host = location.hostname;
  if (host === "yoonmolly.com" || host === "www.yoonmolly.com") return "https://molly-portal.apps.grok.bot";
  return "";
}

function fill(key, count) {
  return t(lang(), key).replace("{count}", String(count));
}

function reportedIds() {
  try {
    return new Set(JSON.parse(localStorage.getItem(REPORT_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function rememberReport(id) {
  const ids = reportedIds();
  ids.add(id);
  try {
    localStorage.setItem(REPORT_KEY, JSON.stringify([...ids]));
  } catch {
    /* private mode */
  }
}

function itemForPage() {
  const page = document.body.dataset.page;
  if (page === "webtoon-episode" && document.body.dataset.episode) return `webtoon-${document.body.dataset.episode}`;
  if (page === "story" && document.body.dataset.essay) return `story-${document.body.dataset.essay}`;
  return "";
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

let activeItem = "";
let nextBefore = null;
let loading = false;

function root() {
  return document.querySelector("[data-comments]");
}

function setStatus(message) {
  const status = root()?.querySelector("[data-comment-status]");
  if (status) status.textContent = message || "";
}

function paintCount(count) {
  const label = root()?.querySelector("[data-comment-count]");
  if (label) label.textContent = fill("commentsCount", count);
}

function renderComment(comment) {
  const card = document.createElement("article");
  card.className = "comment-card";
  card.dataset.commentId = comment.id;
  const head = document.createElement("p");
  head.className = "comment-meta";
  const name = document.createElement("strong");
  name.textContent = comment.nickname;
  const tag = document.createElement("span");
  tag.className = "comment-lang";
  tag.textContent = String(comment.lang || "ko").toUpperCase();
  const when = document.createElement("time");
  when.dateTime = comment.createdAt || "";
  when.textContent = formatDate(comment.createdAt);
  head.append(name, tag, when);
  const body = document.createElement("p");
  body.className = "comment-body";
  body.textContent = comment.body;
  const report = document.createElement("button");
  report.type = "button";
  report.className = "comment-report";
  const already = reportedIds().has(comment.id);
  report.textContent = already ? t(lang(), "commentsReported") : t(lang(), "commentsReport");
  report.disabled = already;
  report.addEventListener("click", async () => {
    report.disabled = true;
    try {
      const response = await fetch(`${apiBase()}/api/comment-report?id=${encodeURIComponent(comment.id)}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({}),
      });
      if (!response.ok) throw new Error("report failed");
      rememberReport(comment.id);
      report.textContent = t(lang(), "commentsReported");
      const data = await response.json().catch(() => ({}));
      if (data.hidden) card.remove();
    } catch {
      report.disabled = false;
    }
  });
  card.append(head, body, report);
  return card;
}

async function loadComments({ reset = false } = {}) {
  const box = root();
  if (!box || !activeItem || loading) return;
  loading = true;
  const list = box.querySelector("[data-comment-list]");
  const empty = box.querySelector("[data-comment-empty]");
  const more = box.querySelector("[data-comment-more]");
  if (reset) {
    nextBefore = null;
    list.replaceChildren();
  }
  try {
    const params = new URLSearchParams({ item: activeItem, limit: "20" });
    if (nextBefore) params.set("before", nextBefore);
    const response = await fetch(`${apiBase()}/api/comments?${params}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "load failed");
    paintCount(data.count || 0);
    (data.comments || []).forEach((comment) => list.append(renderComment(comment)));
    nextBefore = data.nextBefore || null;
    if (empty) empty.hidden = (data.count || 0) > 0 || list.children.length > 0;
    if (more) more.hidden = !nextBefore;
  } catch {
    setStatus(t(lang(), "commentsError"));
  } finally {
    loading = false;
  }
}

export function setCommentItem(item) {
  const box = root();
  if (!box) return;
  activeItem = item || "";
  box.hidden = false;
  const pick = box.querySelector("[data-comment-pick]");
  const panel = box.querySelector("[data-comment-panel]");
  if (!activeItem) {
    if (pick) pick.hidden = false;
    if (panel) panel.hidden = true;
    return;
  }
  if (pick) pick.hidden = true;
  if (panel) panel.hidden = false;
  box.dataset.commentItem = activeItem;
  loadComments({ reset: true });
}

export function initCommentsPage() {
  const box = root();
  if (!box) return;
  const form = box.querySelector("[data-comment-form]");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!activeItem) return;
    const nickname = form.querySelector("[data-comment-nick]")?.value || "";
    const body = form.querySelector("[data-comment-body]")?.value || "";
    const website = form.querySelector("[data-comment-website]")?.value || "";
    if ([...nickname.trim()].length < 1 || [...nickname.trim()].length > 20) {
      setStatus(t(lang(), "commentsNeedNick"));
      return;
    }
    if ([...body.trim()].length < 1 || [...body.trim()].length > 500) {
      setStatus(t(lang(), "commentsNeedBody"));
      return;
    }
    setStatus(t(lang(), "commentsSending"));
    const button = form.querySelector("button[type='submit']");
    if (button) button.disabled = true;
    try {
      const response = await fetch(`${apiBase()}/api/comments`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({ item: activeItem, nickname, body, lang: lang(), website }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 429) {
        setStatus(t(lang(), "commentsRate"));
        return;
      }
      if (response.status === 400 && data.error === "links are not allowed") {
        setStatus(t(lang(), "commentsLink"));
        return;
      }
      if (!response.ok) throw new Error(data.error || "post failed");
      form.querySelector("[data-comment-body]").value = "";
      if (data.pending) {
        setStatus(t(lang(), "commentsHeld"));
      } else {
        await loadComments({ reset: true });
        setStatus(t(lang(), "commentsPosted"));
      }
      track("comment_post", { item_id: activeItem });
    } catch {
      setStatus(t(lang(), "commentsError"));
    } finally {
      if (button) button.disabled = false;
    }
  });
  box.querySelector("[data-comment-more]")?.addEventListener("click", () => loadComments());
  const sentinel = box.querySelector("[data-comment-more]");
  if (sentinel && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && nextBefore) loadComments();
    }, { rootMargin: "120px" });
    observer.observe(sentinel);
  }
  const initial = box.dataset.commentItem || itemForPage();
  setCommentItem(initial);
}
