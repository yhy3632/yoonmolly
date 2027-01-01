import { SITE, LINKS, GALLERY } from "./data.js";
import { I18N, t } from "./i18n.js";
import { initAnalytics } from "./analytics.js";
import { langFromPath, pageHref, sectionFromPath } from "./paths.js";
import { initStoriesPage } from "./stories-page.js";
import { initWebtoonPage } from "./webtoon-page.js";
import { initSongsPage } from "./songs-page.js";
import { initMvPage } from "./mv-page.js";
import { initRainbowPage } from "./rainbow-page.js";
import { initRainbowAdmin } from "./rainbow-admin.js";
import { initCommentsPage } from "./comments-page.js";
import { initGamesPage } from "./games-page.js";
import { initInstall } from "./install.js";
import { closeOverlay, overlayIs, pushOverlay } from "./overlay-history.js";

const LANGS = SITE.langs;

function isLang(value) {
  return LANGS.includes(value);
}

function readQueryLang() {
  const value = new URLSearchParams(window.location.search).get("lang");
  return isLang(value) ? value : null;
}

const FIRST_VISIT_KEY = "yoon-molly-first-visit";

function readStoredLang() {
  try {
    const value = localStorage.getItem(SITE.storageKey);
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

function storeLang(lang) {
  try {
    localStorage.setItem(SITE.storageKey, lang);
  } catch {
    /* private mode */
  }
}

function firstVisitSeen() {
  try {
    return localStorage.getItem(FIRST_VISIT_KEY) === "1";
  } catch {
    return true;
  }
}

function markFirstVisit() {
  try {
    localStorage.setItem(FIRST_VISIT_KEY, "1");
  } catch {
    /* private mode */
  }
}

function isCrawler() {
  const ua = navigator.userAgent || "";
  return /bot|yeti|naver|daum|spider|crawl|slurp|bingpreview|facebookexternalhit|embedly|quora|pinterest|redditbot|applebot|yandex|baidu|duckduck|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|claudebot|anthropic|google-inspectiontool|mediapartners/i.test(ua);
}

function browserLang() {
  const list = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const item of list) {
    const code = String(item).toLowerCase();
    if (code === "ko" || code.startsWith("ko-")) return "ko";
    if (code === "ja" || code.startsWith("ja-")) return "ja";
    if (code === "en" || code.startsWith("en-")) return "en";
  }
  return "ko";
}

function applyLanguage(lang) {
  const dict = I18N[lang] || I18N.ko;
  document.documentElement.lang = lang;
  if (document.body.dataset.page === "home" || !document.body.dataset.lockTitle) {
    if (dict.pageTitle && document.body.dataset.page === "home") document.title = dict.pageTitle;
  }

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key] != null) el.textContent = dict[key];
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.dataset.i18nAria;
    if (dict[key] != null) el.setAttribute("aria-label", dict[key]);
  });
  document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
    const key = el.dataset.i18nAlt;
    if (dict[key] != null) el.setAttribute("alt", dict[key]);
  });
  document.querySelectorAll("[data-lang]").forEach((link) => {
    const section = sectionFromPath();
    const storySlug = location.pathname.match(/\/stories\/([^/]+)\/?$/);
    const webtoonEpisode = location.pathname.match(/\/webtoon\/([^/]+)\/?$/);
    const rainbowAdmin = /\/rainbow-bridge\/admin\/?$/.test(location.pathname);
    const targetSection = storySlug
      ? `stories/${storySlug[1]}`
      : webtoonEpisode
        ? `webtoon/${webtoonEpisode[1]}`
        : rainbowAdmin
          ? "rainbow-bridge/admin"
          : section;
    link.href = pageHref(link.dataset.lang, targetSection);
    if (link.dataset.lang === lang) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.querySelectorAll("[data-gallery-alt]").forEach((img) => {
    const item = GALLERY[Number(img.dataset.galleryAlt)];
    if (item) img.alt = item.alt[lang] || item.alt.ko;
  });
  const gameHome = document.querySelector("[data-game-home]");
  if (gameHome) gameHome.href = LINKS.games.home[lang] || LINKS.games.home.ko;
}

function softenBottomLabels() {
  if (document.documentElement.lang !== "ja") return;
  const breaks = {
    ウェブトゥーン: "ウェブ<wbr>トゥーン",
    もっと見る: "もっと<wbr>見る",
  };
  document.querySelectorAll(".bottom-nav span").forEach((span) => {
    const next = breaks[span.textContent.trim()];
    if (next) span.innerHTML = next;
  });
}

function markCurrentNav() {
  const section = sectionFromPath();
  const current = section === "rainbow-bridge" ? "rainbow" : section || "home";
  document.querySelectorAll(".bottom-nav [data-nav], .more-sheet [data-nav], .menu [data-nav]").forEach((el) => {
    if (el.dataset.nav === current) el.setAttribute("aria-current", "page");
    else el.removeAttribute("aria-current");
  });
  const more = document.querySelector("[data-more-toggle]");
  if (!more) return;
  if (current === "mv" || current === "games" || current === "rainbow") more.setAttribute("aria-current", "page");
  else more.removeAttribute("aria-current");
}

function bindMoreNav() {
  const toggle = document.querySelector("[data-more-toggle]");
  const sheet = document.querySelector("[data-more-sheet]");
  if (!toggle || !sheet) return;
  const close = () => {
    sheet.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
  };
  const requestClose = () => {
    if (!closeOverlay("more")) close();
  };
  toggle.addEventListener("click", () => {
    const open = sheet.hidden;
    if (open) {
      sheet.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      if (!overlayIs("more")) pushOverlay("more");
    } else {
      requestClose();
    }
  });
  document.addEventListener("click", (event) => {
    if (sheet.hidden) return;
    if (event.target.closest("[data-more-sheet], [data-more-toggle]")) return;
    requestClose();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !sheet.hidden) requestClose();
  });
  window.addEventListener("popstate", () => {
    if (overlayIs("more")) {
      sheet.hidden = false;
      toggle.setAttribute("aria-expanded", "true");
      return;
    }
    close();
  });
}

function bindLanguage() {
  document.querySelectorAll("[data-lang]").forEach((link) => {
    link.addEventListener("click", () => storeLang(link.dataset.lang));
  });
}

function gameGalleries() {
  return [...document.querySelectorAll("[data-game-gallery]")].map((gallery) => {
    const track = gallery.querySelector(".game-gallery-track");
    const slides = [...gallery.querySelectorAll(".game-shot")];
    return { gallery, track, slides };
  });
}

function activeGameSlide(track, slides) {
  const left = track.scrollLeft;
  let best = 0;
  let bestDist = Infinity;
  slides.forEach((slide, index) => {
    const dist = Math.abs(slide.offsetLeft - track.offsetLeft - left);
    if (dist < bestDist) {
      bestDist = dist;
      best = index;
    }
  });
  return best;
}

function refreshGameGallery(entry) {
  const lang = document.documentElement.lang || "ko";
  const { gallery, track, slides } = entry;
  if (!track || !slides.length) return;
  const index = activeGameSlide(track, slides);
  const caption = gallery.querySelector("[data-game-caption]");
  const key = slides[index]?.dataset.caption;
  if (caption && key) caption.textContent = t(lang, key);
  gallery.querySelectorAll("[data-gallery-dot]").forEach((dot, dotIndex) => {
    dot.setAttribute("aria-current", dotIndex === index ? "true" : "false");
  });
}

function scrollGameGallery(entry, index) {
  const { track, slides } = entry;
  const slide = slides[Math.max(0, Math.min(index, slides.length - 1))];
  if (!track || !slide) return;
  track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: "smooth" });
}

function initGameGalleries() {
  gameGalleries().forEach((entry) => {
    const { gallery, track, slides } = entry;
    const dots = gallery.querySelector("[data-gallery-dots]");
    if (!track || !slides.length || !dots) return;
    dots.replaceChildren();
    slides.forEach((_slide, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "game-gallery-dot";
      dot.addEventListener("click", () => scrollGameGallery(entry, index));
      dots.append(dot);
    });
    gallery.querySelector("[data-gallery-prev]")?.addEventListener("click", () => {
      scrollGameGallery(entry, activeGameSlide(track, slides) - 1);
    });
    gallery.querySelector("[data-gallery-next]")?.addEventListener("click", () => {
      scrollGameGallery(entry, activeGameSlide(track, slides) + 1);
    });
    track.addEventListener("scroll", () => refreshGameGallery(entry), { passive: true });
    refreshGameGallery(entry);
  });
}

function boot() {
  if (window.top !== window.self) {
    try {
      window.top.location.replace(window.location.href);
    } catch {
      document.documentElement.replaceChildren();
    }
    return;
  }
  const queryLang = readQueryLang();
  const pathLang = langFromPath();
  const section = sectionFromPath();
  const onKoreanHome = (location.pathname === "/" || location.pathname === "/index.html") && !section;

  if (queryLang && queryLang !== pathLang) {
    markFirstVisit();
    location.replace(pageHref(queryLang, section));
    return;
  }
  // An opened URL stays put. Browser language may choose a home only on the
  // first visit to "/", and never for crawlers or after a saved switcher choice.
  if (onKoreanHome && !queryLang && !firstVisitSeen() && !readStoredLang() && !isCrawler()) {
    markFirstVisit();
    const detected = browserLang();
    if (detected !== "ko") {
      location.replace(pageHref(detected));
      return;
    }
  }
  markFirstVisit();

  bindLanguage();
  bindMoreNav();
  initAnalytics();
  applyLanguage(pathLang);
  softenBottomLabels();
  markCurrentNav();

  const page = document.body.dataset.page;
  if (page === "stories" || page === "story") initStoriesPage();
  if (page === "webtoon" || page === "webtoon-episode") initWebtoonPage();
  if (page === "songs") initSongsPage();
  if (page === "mv") initMvPage();
  if (page === "story" || page === "webtoon-episode" || page === "mv") initCommentsPage();
  if (page === "games") {
    initGameGalleries();
    initGamesPage();
  }
  if (page === "rainbow-bridge") initRainbowPage();
  if (page === "rainbow-admin") initRainbowAdmin();
  initInstall();
}

boot();
