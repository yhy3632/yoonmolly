import { t } from "./i18n.js";
import { fromRoot, langFromPath } from "./paths.js";
import { track } from "./analytics.js";
import { closeOverlay, overlayIs, pushOverlay } from "./overlay-history.js";

const VISIT_KEY = "yoonmolly-visits";
const DISMISS_KEY = "yoonmolly-install-dismissed";
const SESSION_KEY = "yoonmolly-visit-counted";

let deferredPrompt = null;
let installTracked = false;
let banner = null;
let readyToShow = false;

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function isIos() {
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function dismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberDismiss() {
  try {
    localStorage.setItem(DISMISS_KEY, "1");
  } catch {
    /* private mode */
  }
}

function recordVisit() {
  try {
    if (sessionStorage.getItem(SESSION_KEY) === "1") {
      return Number(localStorage.getItem(VISIT_KEY) || "1");
    }
    sessionStorage.setItem(SESSION_KEY, "1");
    const next = Number(localStorage.getItem(VISIT_KEY) || "0") + 1;
    localStorage.setItem(VISIT_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

function trackInstall(method) {
  if (installTracked) return;
  installTracked = true;
  track("pwa_install", { outcome: "accepted", method });
}

function lang() {
  return langFromPath();
}

function ensureBanner() {
  if (banner) return banner;
  banner = document.createElement("aside");
  banner.className = "install-banner";
  banner.dataset.installBanner = "";
  banner.hidden = true;
  banner.setAttribute("role", "dialog");
  banner.setAttribute("aria-live", "polite");
  banner.innerHTML = `
    <img src="${fromRoot("assets/icons/molly-hero-face-192.png")}?v=face-20270101" alt="" width="48" height="48" />
    <div class="install-copy">
      <strong data-install-title></strong>
      <p data-install-body></p>
    </div>
    <div class="install-actions">
      <button type="button" class="install-add" data-install-action></button>
      <button type="button" class="install-close" data-install-dismiss></button>
    </div>
  `;
  document.body.append(banner);
  banner.querySelector("[data-install-dismiss]").addEventListener("click", () => {
    rememberDismiss();
    if (!closeOverlay("install")) hideBanner();
  });
  banner.querySelector("[data-install-action]").addEventListener("click", () => {
    promptInstall();
  });
  return banner;
}

function fillBanner(mode) {
  const node = ensureBanner();
  const code = lang();
  node.querySelector("[data-install-title]").textContent = t(code, "installTitle");
  node.querySelector("[data-install-dismiss]").textContent = t(code, "installDismiss");
  const action = node.querySelector("[data-install-action]");
  if (mode === "ios") {
    node.querySelector("[data-install-body]").textContent = t(code, "installIosGuide");
    action.hidden = true;
  } else if (mode === "prompt") {
    node.querySelector("[data-install-body]").textContent = t(code, "installBody");
    action.hidden = false;
    action.textContent = t(code, "installAction");
  } else {
    node.querySelector("[data-install-body]").textContent = t(code, "installManualGuide");
    action.hidden = true;
  }
}

function showBanner(mode) {
  if (isStandalone()) return;
  fillBanner(mode);
  const node = ensureBanner();
  const opening = node.hidden;
  node.hidden = false;
  if (opening && !overlayIs("install")) pushOverlay("install");
}

function hideBanner() {
  if (banner) banner.hidden = true;
}

function openInstall() {
  if (isStandalone()) return;
  const sheet = document.querySelector("[data-more-sheet]");
  const toggle = document.querySelector("[data-more-toggle]");
  if (sheet) sheet.hidden = true;
  if (toggle) toggle.setAttribute("aria-expanded", "false");
  if (isIos()) showBanner("ios");
  else if (deferredPrompt) showBanner("prompt");
  else showBanner("manual");
}

async function promptInstall() {
  if (isIos() || !deferredPrompt) {
    showBanner(isIos() ? "ios" : "manual");
    return;
  }
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  if (choice?.outcome === "accepted") trackInstall("prompt");
  hideBanner();
}

function registerWorker() {
  if (!("serviceWorker" in navigator)) return;
  const swUrl = fromRoot("sw.js");
  navigator.serviceWorker.register(swUrl).catch(() => {});
}

export function initInstall() {
  if (document.body.dataset.page === "rainbow-admin") return;
  registerWorker();
  if (isStandalone()) {
    document.querySelectorAll("[data-install-open]").forEach((el) => {
      el.hidden = true;
    });
    return;
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (banner && !banner.hidden && !isIos()) showBanner("prompt");
    else maybeShow();
  });
  window.addEventListener("popstate", () => {
    if (!banner) return;
    if (overlayIs("install")) {
      banner.hidden = false;
      return;
    }
    if (!banner.hidden) hideBanner();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !banner || banner.hidden) return;
    rememberDismiss();
    if (!closeOverlay("install")) hideBanner();
  });
  window.addEventListener("appinstalled", () => {
    trackInstall("appinstalled");
    hideBanner();
    document.querySelectorAll("[data-install-open]").forEach((el) => {
      el.hidden = true;
    });
  });

  document.querySelectorAll("[data-install-open]").forEach((button) => {
    button.addEventListener("click", () => openInstall());
  });

  if (dismissed()) return;
  const visits = recordVisit();
  const reveal = () => {
    readyToShow = true;
    maybeShow();
  };
  if (visits >= 2) window.setTimeout(reveal, 800);
  else window.setTimeout(reveal, 30000);
}

function maybeShow() {
  if (!readyToShow || dismissed() || isStandalone()) return;
  if (isIos()) showBanner("ios");
  else if (deferredPrompt) showBanner("prompt");
}
