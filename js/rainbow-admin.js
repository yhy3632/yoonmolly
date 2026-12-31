import { t } from "./i18n.js";
import { voteToken } from "./vote-token.js";

const KEY_STORE = "yoon-molly-rainbow-admin";

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function apiBase() {
  const host = location.hostname;
  if (host === "yoonmolly.com" || host === "www.yoonmolly.com") return "https://molly-portal.apps.grok.bot";
  return "";
}

function readKey() {
  try {
    return sessionStorage.getItem(KEY_STORE) || "";
  } catch {
    return "";
  }
}

function storeKey(value) {
  try {
    sessionStorage.setItem(KEY_STORE, value);
  } catch {
    /* private mode */
  }
}

async function adminFetch(path, options = {}) {
  const response = await fetch(`${apiBase()}${path}`, {
    ...options,
    headers: {
      authorization: `Bearer ${readKey()}`,
      "x-vote-token": await voteToken(),
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "admin request failed");
  return data;
}

function currentTab() {
  return document.querySelector("[data-admin-tab][aria-pressed='true']")?.dataset.adminTab || "letters";
}

function showTab(name) {
  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.adminTab === name ? "true" : "false");
  });
  document.querySelector("[data-admin-letters]").hidden = name !== "letters";
  document.querySelector("[data-admin-comments]").hidden = name !== "comments";
  document.querySelector("[data-admin-requests]").hidden = name !== "requests";
  document.querySelector("[data-admin-breeds]").hidden = name !== "breeds";
}

function renderQueue(letters) {
  const list = document.querySelector("[data-admin-list]");
  const empty = document.querySelector("[data-admin-empty]");
  if (!list) return;
  list.replaceChildren();
  if (empty) empty.hidden = letters.length > 0;
  letters.forEach((letter) => {
    const card = document.createElement("article");
    card.className = "admin-letter";
    const img = document.createElement("img");
    img.alt = letter.petName;
    fetch(`${apiBase()}/api/rainbow-photo?id=${encodeURIComponent(letter.id)}`, { headers: { authorization: `Bearer ${readKey()}` } })
      .then((response) => response.blob())
      .then((blob) => {
        img.src = URL.createObjectURL(blob);
      })
      .catch(() => {});
    const pet = document.createElement("input");
    pet.value = letter.petName;
    pet.setAttribute("aria-label", t(lang(), "rainbowPet"));
    const owner = document.createElement("input");
    owner.value = letter.ownerName || "";
    owner.setAttribute("aria-label", t(lang(), "rainbowOwner"));
    const text = document.createElement("textarea");
    text.value = letter.letter;
    text.rows = 6;
    const meta = document.createElement("p");
    meta.className = "story-meta";
    meta.textContent = `${letter.status} · ${String(letter.createdAt || "").slice(0, 10)}`;
    const actions = document.createElement("div");
    actions.className = "toolbar";
    const save = document.createElement("button");
    save.type = "button";
    save.className = "play-btn secondary";
    save.textContent = t(lang(), "rainbowSave");
    const approve = document.createElement("button");
    approve.type = "button";
    approve.className = "play-btn";
    approve.textContent = t(lang(), "rainbowApprove");
    const reject = document.createElement("button");
    reject.type = "button";
    reject.className = "play-btn secondary";
    reject.textContent = t(lang(), "rainbowReject");
    const payload = () => ({
      petName: pet.value,
      ownerName: owner.value,
      letter: text.value,
    });
    save.addEventListener("click", async () => {
      await adminFetch(`/api/rainbow-admin-letter?id=${encodeURIComponent(letter.id)}`, {
        method: "PATCH",
        body: JSON.stringify(payload()),
      });
      await refresh();
    });
    approve.addEventListener("click", async () => {
      await adminFetch(`/api/rainbow-admin-letter?id=${encodeURIComponent(letter.id)}`, {
        method: "POST",
        body: JSON.stringify({ ...payload(), action: "approve" }),
      });
      await refresh();
    });
    reject.addEventListener("click", async () => {
      await adminFetch(`/api/rainbow-admin-letter?id=${encodeURIComponent(letter.id)}`, {
        method: "POST",
        body: JSON.stringify({ ...payload(), action: "reject" }),
      });
      await refresh();
    });
    actions.append(save, approve, reject);
    card.append(img, meta, pet, owner, text, actions);
    list.append(card);
  });
}

function actionButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function renderComments(comments) {
  const list = document.querySelector("[data-admin-comment-list]");
  const empty = document.querySelector("[data-admin-comment-empty]");
  if (!list) return;
  list.replaceChildren();
  if (empty) empty.hidden = comments.length > 0;
  comments.forEach((comment) => {
    const card = document.createElement("article");
    card.className = "admin-letter";
    const meta = document.createElement("p");
    meta.className = "story-meta";
    meta.textContent = `${comment.item} · ${comment.status} · ${comment.lang} · ${comment.reportCount || 0} · ${comment.holdReason || ""} · ${String(comment.createdAt || "").slice(0, 10)}`;
    const name = document.createElement("p");
    name.textContent = comment.nickname;
    const body = document.createElement("p");
    body.className = "comment-body";
    body.textContent = comment.body;
    const actions = document.createElement("div");
    actions.className = "toolbar";
    const act = (action) => async () => {
      await adminFetch(`/api/admin-comment?id=${encodeURIComponent(comment.id)}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      await refresh();
    };
    actions.append(
      actionButton(t(lang(), "adminCommentApprove"), "play-btn", act("approve")),
      actionButton(t(lang(), "adminCommentHide"), "play-btn secondary", act("hide")),
      actionButton(t(lang(), "adminCommentDelete"), "play-btn secondary", act("delete")),
    );
    card.append(meta, name, body, actions);
    list.append(card);
  });
}

function renderRequests(requests) {
  const list = document.querySelector("[data-admin-request-list]");
  const empty = document.querySelector("[data-admin-request-empty]");
  if (!list) return;
  list.replaceChildren();
  if (empty) empty.hidden = requests.length > 0;
  requests.forEach((request) => {
    const card = document.createElement("article");
    card.className = "admin-letter";
    const meta = document.createElement("p");
    meta.className = "story-meta";
    meta.textContent = `${request.game} · ${request.status} · ${request.lang} · ${request.votes || 0} · ${request.reportCount || 0} · ${request.holdReason || ""}`;
    const name = document.createElement("p");
    name.textContent = request.nickname;
    const body = document.createElement("p");
    body.className = "comment-body";
    body.textContent = request.body;
    const actions = document.createElement("div");
    actions.className = "toolbar";
    const act = (action) => async () => {
      await adminFetch(`/api/admin-game-request?id=${encodeURIComponent(request.id)}`, {
        method: "POST",
        body: JSON.stringify({ action }),
      });
      await refresh();
    };
    actions.append(
      actionButton(t(lang(), "adminCommentApprove"), "play-btn", act("approve")),
      actionButton(t(lang(), "adminCommentHide"), "play-btn secondary", act("hide")),
      actionButton(t(lang(), "adminCommentDelete"), "play-btn secondary", act("delete")),
    );
    card.append(meta, name, body, actions);
    list.append(card);
  });
}

function renderBreeds(votes) {
  const list = document.querySelector("[data-admin-breed-list]");
  const empty = document.querySelector("[data-admin-breed-empty]");
  if (!list) return;
  list.replaceChildren();
  if (empty) empty.hidden = votes.length > 0;
  votes.forEach((vote) => {
    const card = document.createElement("article");
    card.className = "admin-letter";
    const meta = document.createElement("p");
    meta.className = "story-meta";
    meta.textContent = `${vote.breed} · ${vote.otherText || ""} · ${vote.status} · ${vote.lang} · ${vote.voteDay} · ${vote.holdReason || ""}`;
    const merge = document.createElement("input");
    merge.placeholder = "corgi / other text";
    merge.setAttribute("aria-label", t(lang(), "adminBreedMerge"));
    const actions = document.createElement("div");
    actions.className = "toolbar";
    const act = (action, extra = {}) => async () => {
      await adminFetch(`/api/admin-breed-vote?id=${encodeURIComponent(vote.id)}`, {
        method: "POST",
        body: JSON.stringify({ action, ...extra }),
      });
      await refresh();
    };
    actions.append(
      actionButton(t(lang(), "adminCommentApprove"), "play-btn", act("approve")),
      actionButton(t(lang(), "adminCommentHide"), "play-btn secondary", act("hide")),
      actionButton(t(lang(), "adminBreedMerge"), "play-btn secondary", () => act("merge", { mergeInto: merge.value, otherText: merge.value })()),
      actionButton(t(lang(), "adminCommentDelete"), "play-btn secondary", act("delete")),
    );
    card.append(meta, merge, actions);
    list.append(card);
  });
}

async function refresh() {
  const tab = currentTab();
  if (tab === "letters") {
    const status = document.querySelector("[data-admin-filter]")?.value || "pending";
    const data = await adminFetch(`/api/rainbow-admin-letters?status=${encodeURIComponent(status)}`);
    renderQueue(data.letters || []);
    return;
  }
  if (tab === "comments") {
    const status = document.querySelector("[data-admin-comment-filter]")?.value || "pending";
    const data = await adminFetch(`/api/admin-comments?status=${encodeURIComponent(status)}`);
    renderComments(data.comments || []);
    return;
  }
  if (tab === "requests") {
    const status = document.querySelector("[data-admin-request-filter]")?.value || "pending";
    const data = await adminFetch(`/api/admin-game-requests?status=${encodeURIComponent(status)}`);
    renderRequests(data.requests || []);
    return;
  }
  const status = document.querySelector("[data-admin-breed-filter]")?.value || "pending";
  const data = await adminFetch(`/api/admin-breed-votes?status=${encodeURIComponent(status)}`);
  renderBreeds(data.votes || []);
}

export function initRainbowAdmin() {
  const form = document.querySelector("[data-admin-form]");
  const status = document.querySelector("[data-admin-status]");
  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const value = form.querySelector("[data-admin-key]")?.value || "";
    storeKey(value);
    try {
      await refresh();
      status.textContent = "";
      document.querySelector("[data-admin-panel]").hidden = false;
    } catch {
      status.textContent = t(lang(), "rainbowAdminDenied");
    }
  });
  document.querySelector("[data-admin-filter]")?.addEventListener("change", () => {
    refresh().catch(() => {
      status.textContent = t(lang(), "rainbowAdminDenied");
    });
  });
  document.querySelector("[data-admin-comment-filter]")?.addEventListener("change", () => {
    refresh().catch(() => {
      status.textContent = t(lang(), "rainbowAdminDenied");
    });
  });
  document.querySelector("[data-admin-request-filter]")?.addEventListener("change", () => {
    refresh().catch(() => {
      status.textContent = t(lang(), "rainbowAdminDenied");
    });
  });
  document.querySelector("[data-admin-breed-filter]")?.addEventListener("change", () => {
    refresh().catch(() => {
      status.textContent = t(lang(), "rainbowAdminDenied");
    });
  });
  document.querySelectorAll("[data-admin-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      showTab(button.dataset.adminTab);
      refresh().catch(() => {
        status.textContent = t(lang(), "rainbowAdminDenied");
      });
    });
  });
}
