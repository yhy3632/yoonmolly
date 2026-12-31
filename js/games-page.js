import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { voteToken } from "./vote-token.js";

const VOTE_KEY = "yoon-molly-breed-vote";
const REQUEST_VOTE_KEY = "yoon-molly-game-request-votes";
const BREEDS = [
  ["corgi", "breedCorgi"],
  ["pomeranian", "breedPomeranian"],
  ["maltese", "breedMaltese"],
  ["poodle", "breedPoodle"],
  ["shiba", "breedShiba"],
  ["golden", "breedGolden"],
  ["jindo", "breedJindo"],
  ["bichon", "breedBichon"],
  ["dachshund", "breedDachshund"],
];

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

function seoulDay() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function votedToday() {
  try {
    return localStorage.getItem(VOTE_KEY) === seoulDay();
  } catch {
    return false;
  }
}

function markVoted() {
  try {
    localStorage.setItem(VOTE_KEY, seoulDay());
  } catch {
    /* private mode */
  }
}

function requestVotes() {
  try {
    return new Set(JSON.parse(localStorage.getItem(REQUEST_VOTE_KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function rememberRequestVote(id) {
  const ids = requestVotes();
  ids.add(id);
  try {
    localStorage.setItem(REQUEST_VOTE_KEY, JSON.stringify([...ids]));
  } catch {
    /* private mode */
  }
}

function breedLabel(row) {
  if (row.breed === "other") return row.otherText || t(lang(), "breedOther");
  const found = BREEDS.find(([id]) => id === row.breed);
  return found ? t(lang(), found[1]) : row.breed;
}

function paintResults(data) {
  const chart = document.querySelector("[data-breed-chart]");
  const total = document.querySelector("[data-breed-total]");
  if (!chart) return;
  chart.replaceChildren();
  if (total) total.textContent = fill("breedVoteTotal", data.total || 0);
  (data.results || []).forEach((row) => {
    const line = document.createElement("div");
    line.className = "breed-bar";
    const name = document.createElement("span");
    name.className = "breed-bar-name";
    name.textContent = breedLabel(row);
    const track = document.createElement("span");
    track.className = "breed-bar-track";
    const fillBar = document.createElement("span");
    fillBar.className = "breed-bar-fill";
    fillBar.style.width = `${Math.max(row.percent || 0, row.count ? 4 : 0)}%`;
    track.append(fillBar);
    const meta = document.createElement("span");
    meta.className = "breed-bar-meta";
    meta.textContent = `${row.percent || 0}% · ${row.count || 0}`;
    line.append(name, track, meta);
    chart.append(line);
  });
}

async function loadResults() {
  const response = await fetch(`${apiBase()}/api/breed-votes`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "results failed");
  paintResults(data);
}

function renderRequest(request) {
  const card = document.createElement("article");
  card.className = "request-card";
  const meta = document.createElement("p");
  meta.className = "comment-meta";
  const game = document.createElement("strong");
  game.textContent = request.game === "border" ? t(lang(), "gameRequestBorder") : t(lang(), "gameRequestSheltie");
  const name = document.createElement("span");
  name.textContent = request.nickname;
  const tag = document.createElement("span");
  tag.className = "comment-lang";
  tag.textContent = String(request.lang || "ko").toUpperCase();
  meta.append(game, name, tag);
  const body = document.createElement("p");
  body.className = "comment-body";
  body.textContent = request.body;
  const actions = document.createElement("div");
  actions.className = "toolbar";
  const votes = document.createElement("span");
  votes.dataset.requestVotes = request.id;
  votes.textContent = fill("gameRequestVotes", request.votes || 0);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "play-btn secondary";
  const already = requestVotes().has(request.id);
  button.textContent = already ? t(lang(), "gameRequestVoted") : t(lang(), "gameRequestMeToo");
  button.disabled = already;
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      const response = await fetch(`${apiBase()}/api/game-request-vote?id=${encodeURIComponent(request.id)}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({}),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "vote failed");
      rememberRequestVote(request.id);
      votes.textContent = fill("gameRequestVotes", data.votes || 0);
      button.textContent = t(lang(), "gameRequestVoted");
    } catch {
      button.disabled = false;
    }
  });
  actions.append(votes, button);
  card.append(meta, body, actions);
  return card;
}

async function loadRequests() {
  const list = document.querySelector("[data-request-list]");
  const empty = document.querySelector("[data-request-empty]");
  const game = document.querySelector("[data-request-filter]")?.value || "all";
  if (!list) return;
  const response = await fetch(`${apiBase()}/api/game-requests?game=${encodeURIComponent(game)}`, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "requests failed");
  list.replaceChildren();
  (data.requests || []).forEach((request) => list.append(renderRequest(request)));
  if (empty) empty.hidden = (data.requests || []).length > 0;
}

function syncVoteForm() {
  const form = document.querySelector("[data-breed-form]");
  const status = document.querySelector("[data-breed-status]");
  if (!form) return;
  const locked = votedToday();
  form.querySelectorAll("input, button").forEach((el) => {
    if (el.matches("[data-breed-website]")) return;
    el.disabled = locked;
  });
  if (locked && status && !status.textContent) status.textContent = t(lang(), "breedVoteDone");
}

export function initGamesPage() {
  const requestForm = document.querySelector("[data-request-form]");
  const requestStatus = document.querySelector("[data-request-status]");
  requestForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const game = requestForm.querySelector("[data-request-game]")?.value || "";
    const nickname = requestForm.querySelector("[data-request-nick]")?.value || "";
    const body = requestForm.querySelector("[data-request-body]")?.value || "";
    const website = requestForm.querySelector("[data-request-website]")?.value || "";
    if (requestStatus) requestStatus.textContent = t(lang(), "gameRequestSending");
    try {
      const response = await fetch(`${apiBase()}/api/game-requests`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({ game, nickname, body, lang: lang(), website }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "request failed");
      requestForm.querySelector("[data-request-body]").value = "";
      if (!data.pending) await loadRequests();
      if (requestStatus) requestStatus.textContent = data.pending ? t(lang(), "gameRequestHeld") : t(lang(), "gameRequestPosted");
      track("game_request", { game });
    } catch {
      if (requestStatus) requestStatus.textContent = t(lang(), "gameRequestError");
    }
  });
  document.querySelector("[data-request-filter]")?.addEventListener("change", () => {
    loadRequests().catch(() => {});
  });

  const breedForm = document.querySelector("[data-breed-form]");
  const breedStatus = document.querySelector("[data-breed-status]");
  const otherWrap = document.querySelector("[data-breed-other-wrap]");
  breedForm?.addEventListener("change", () => {
    const picked = breedForm.querySelector("input[name='breed']:checked")?.value;
    if (otherWrap) otherWrap.hidden = picked !== "other";
  });
  breedForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (votedToday()) {
      if (breedStatus) breedStatus.textContent = t(lang(), "breedVoteAgain");
      return;
    }
    const breed = breedForm.querySelector("input[name='breed']:checked")?.value || "";
    const otherText = breedForm.querySelector("[data-breed-other]")?.value || "";
    const website = breedForm.querySelector("[data-breed-website]")?.value || "";
    try {
      const response = await fetch(`${apiBase()}/api/breed-votes`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({ breed, otherText, lang: lang(), website }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 429) {
        markVoted();
        syncVoteForm();
        if (breedStatus) breedStatus.textContent = t(lang(), "breedVoteAgain");
        return;
      }
      if (!response.ok) throw new Error(data.error || "vote failed");
      markVoted();
      syncVoteForm();
      if (breedStatus) {
        breedStatus.textContent = data.pending ? t(lang(), "breedVotePending") : t(lang(), "breedVoteDone");
      }
      track("breed_vote", { breed });
      await loadResults();
    } catch {
      if (breedStatus) breedStatus.textContent = t(lang(), "breedVoteError");
    }
  });

  syncVoteForm();
  loadRequests().catch(() => {});
  loadResults().catch(() => {});
}
