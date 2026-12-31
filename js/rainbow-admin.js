import { t } from "./i18n.js";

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
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "admin request failed");
  return data;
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

async function refresh() {
  const status = document.querySelector("[data-admin-filter]")?.value || "pending";
  const data = await adminFetch(`/api/rainbow-admin-letters?status=${encodeURIComponent(status)}`);
  renderQueue(data.letters || []);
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
}
