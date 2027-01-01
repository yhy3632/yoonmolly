import {
  SITE,
  LINKS,
  FEATURED_SONGS,
  GALLERY,
  ASSET_VERSION,
  songWatchUrl,
  songThumbUrl,
  playlistImage,
  allChannelLinks,
} from "./data.js";
import { I18N, t } from "./i18n.js";
import { initPlayer, setPlayerLang } from "./player.js";
import { initAnalytics } from "./analytics.js";

const LANGS = SITE.langs;
const mobileHero = window.matchMedia("(max-width: 719px)");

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

function langPath(lang) {
  const path = window.location.pathname.replace(/\/index\.html$/, "/");
  const nested = path.endsWith("/en/") || path.endsWith("/ja/") || path.endsWith("/en") || path.endsWith("/ja");
  if (lang === "ko") return nested ? "../" : "./";
  return (nested ? "../" : "") + lang + "/";
}

function langFromPath() {
  const path = window.location.pathname.replace(/\/index\.html$/, "/");
  if (path.endsWith("/en") || path.endsWith("/en/")) return "en";
  if (path.endsWith("/ja") || path.endsWith("/ja/")) return "ja";
  return "ko";
}

function resolveLang() {
  return langFromPath() || readQueryLang() || readStoredLang() || SITE.defaultLang;
}

function setMeta(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

function applyLinks() {
  const map = {
    brunch: LINKS.brunch,
    youtubeKo: LINKS.youtube.ko,
    youtubeEn: LINKS.youtube.en,
    youtubeJa: LINKS.youtube.ja,
    songsKo: LINKS.songs.ko,
    songsEn: LINKS.songs.en,
    songsJa: LINKS.songs.ja,
    instagramYoun: LINKS.instagram.younMolly,
    instagramKakao: LINKS.instagram.mollyKakao,
    webtoon: LINKS.webtoon,
    facebook: LINKS.facebook,
    archive: LINKS.archive,
    sheltieWeb: LINKS.games.sheltieWeb,
    sheltieLatest: LINKS.games.sheltieLatest,
    sheltieApk: LINKS.games.sheltieApk,
    borderWeb: LINKS.games.borderWeb,
    line: LINKS.lineStickers,
  };

  document.querySelectorAll("[data-link]").forEach((el) => {
    const href = map[el.dataset.link] || "";
    if (href) {
      el.setAttribute("href", href);
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
      el.hidden = false;
      el.removeAttribute("aria-disabled");
    } else if (el.matches("a")) {
      el.removeAttribute("href");
      el.removeAttribute("target");
      el.setAttribute("aria-disabled", "true");
    }
  });

  document.querySelectorAll("[data-soon]").forEach((card) => {
    const href = map[card.dataset.soon] || "";
    const live = card.querySelector("[data-live]");
    const placeholder = card.querySelector("[data-placeholder]");
    if (href && live) {
      live.hidden = false;
      live.setAttribute("href", href);
      live.setAttribute("target", "_blank");
      live.setAttribute("rel", "noopener noreferrer");
      if (placeholder) placeholder.hidden = true;
      card.classList.remove("is-soon");
    } else {
      if (live) live.hidden = true;
      if (placeholder) placeholder.hidden = false;
      card.classList.add("is-soon");
    }
  });
}

function versionedSrc(src) {
  if (!src) return src;
  const url = new URL(src, window.location.href);
  if (!url.pathname.includes("/assets/portal_thumbs/") && !url.pathname.includes("/assets/playlists/")) {
    return src;
  }
  url.searchParams.set("v", ASSET_VERSION);
  return src.split("?")[0] + url.search;
}

function applyAssetVersion() {
  document.querySelectorAll("img[src*='assets/portal_thumbs/'], img[src*='assets/playlists/']").forEach((img) => {
    img.src = versionedSrc(img.getAttribute("src"));
  });
}

function applyHero(lang) {
  const mobile = mobileHero.matches;
  const alt = t(lang, mobile ? "heroMobileAlt" : "heroAlt");
  const img = document.querySelector("[data-hero-image]");
  const caption = document.querySelector("[data-hero-caption]");
  if (img) {
    img.alt = alt;
    img.width = 1440;
    img.height = 1800;
  }
  if (caption) caption.textContent = alt;
}

function applyGallery(lang) {
  document.querySelectorAll("[data-gallery-alt]").forEach((img) => {
    const item = GALLERY[Number(img.dataset.galleryAlt)];
    if (item) img.alt = item.alt[lang] || item.alt.ko;
  });
  const caption = document.querySelector("[data-i18n='gallery05Caption']");
  if (caption) caption.textContent = t(lang, "gallery05Caption");
}

function renderSongs(lang) {
  const grid = document.querySelector("[data-song-grid]");
  if (!grid) return;
  grid.replaceChildren();

  FEATURED_SONGS.forEach((song) => {
    const noteKey =
      song.noteKey ||
      (song.lang === "en" ? "songEnNote" : song.lang === "ja" ? "songJaNote" : "songKoNote");
    const link = document.createElement("a");
    link.className = "mv-card";
    link.href = songWatchUrl(song);
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.dataset.songLang = song.lang;

    const thumb = document.createElement("span");
    thumb.className = "mv-thumb";

    const img = document.createElement("img");
    img.src = songThumbUrl(song.id);
    img.alt = song.photoAlt?.[lang] || song.title;
    img.width = 1280;
    img.height = 720;
    img.loading = "lazy";
    img.decoding = "async";
    thumb.append(img);

    const body = document.createElement("span");
    body.className = "mv-body";

    const title = document.createElement("strong");
    title.textContent = song.title;

    const note = document.createElement("span");
    note.className = "mv-note";
    note.textContent = t(lang, noteKey);

    const hint = document.createElement("span");
    hint.className = "sr-only";
    hint.textContent = t(lang, "openNew");

    body.append(title, note);
    link.append(thumb, body, hint);
    grid.append(link);
  });
}

function renderFooterLinks(lang) {
  const nav = document.querySelector("[data-footer-links]");
  if (!nav) return;
  nav.replaceChildren();
  const labels = {
    brunch: "linkBrunch",
    youtubeKo: "linkYoutubeKo",
    youtubeEn: "linkYoutubeEn",
    youtubeJa: "linkYoutubeJa",
    songsKo: "linkSongsKo",
    songsEn: "linkSongsEn",
    songsJa: "linkSongsJa",
    instagramYoun: "linkInstagramYoun",
    instagramKakao: "linkInstagramKakao",
    webtoon: "linkWebtoon",
    facebook: "linkFacebook",
    line: "linkLine",
  };

  allChannelLinks().forEach((item) => {
    const a = document.createElement("a");
    a.href = item.href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = t(lang, labels[item.key]);
    nav.append(a);
  });
}

function currentLang() {
  const lang = document.documentElement.lang;
  return LANGS.includes(lang) ? lang : SITE.defaultLang;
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

function refreshGameGallery(entry, lang = currentLang()) {
  const { gallery, track, slides } = entry;
  if (!track || !slides.length) return;
  const index = activeGameSlide(track, slides);
  const caption = gallery.querySelector("[data-game-caption]");
  const key = slides[index]?.dataset.caption;
  if (caption && key) caption.textContent = t(lang, key);
  gallery.querySelectorAll("[data-gallery-dot]").forEach((dot, dotIndex) => {
    const slideKey = slides[dotIndex]?.dataset.caption;
    dot.setAttribute("aria-current", dotIndex === index ? "true" : "false");
    if (slideKey) dot.setAttribute("aria-label", t(lang, slideKey));
  });
}

function scrollGameGallery(entry, index) {
  const { track, slides } = entry;
  const slide = slides[Math.max(0, Math.min(index, slides.length - 1))];
  if (!track || !slide) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  track.scrollTo({
    left: slide.offsetLeft - track.offsetLeft,
    behavior: reduce ? "auto" : "smooth",
  });
}

function refreshGameGalleries(lang) {
  gameGalleries().forEach((entry) => refreshGameGallery(entry, lang));
}

function initGameGalleries() {
  gameGalleries().forEach((entry) => {
    const { gallery, track, slides } = entry;
    const dots = gallery.querySelector("[data-gallery-dots]");
    if (!track || !slides.length || !dots) return;

    dots.replaceChildren();
    slides.forEach((slide, index) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "game-gallery-dot";
      dot.dataset.galleryDot = String(index);
      dot.addEventListener("click", () => scrollGameGallery(entry, index));
      dots.append(dot);
    });

    gallery.querySelector("[data-gallery-prev]")?.addEventListener("click", () => {
      scrollGameGallery(entry, activeGameSlide(track, slides) - 1);
    });
    gallery.querySelector("[data-gallery-next]")?.addEventListener("click", () => {
      scrollGameGallery(entry, activeGameSlide(track, slides) + 1);
    });
    track.addEventListener("keydown", (event) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        scrollGameGallery(entry, activeGameSlide(track, slides) + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        scrollGameGallery(entry, activeGameSlide(track, slides) - 1);
      }
    });
    track.addEventListener("scroll", () => refreshGameGallery(entry), { passive: true });
    refreshGameGallery(entry);
  });
}

function applyLanguage(lang, { persist = true, updateUrl = true } = {}) {
  const dict = I18N[lang] || I18N.ko;
  document.documentElement.lang = lang;
  document.title = dict.pageTitle || SITE.title;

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
    if (link.dataset.lang === lang) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });

  document.querySelectorAll("[data-match-lang]").forEach((card) => {
    card.classList.toggle("is-match", card.dataset.matchLang === lang);
  });

  const songsCover = document.querySelector("[data-songs-cover]");
  const songsCoverImg = document.querySelector("[data-songs-cover-img]");
  if (songsCover) {
    songsCover.setAttribute("href", LINKS.songs[lang] || LINKS.songs.ko);
  }
  if (songsCoverImg) {
    songsCoverImg.src = playlistImage(lang);
  }

  const gameHome = document.querySelector("[data-game-home]");
  if (gameHome) {
    gameHome.setAttribute("href", LINKS.games.home[lang] || LINKS.games.home.ko);
  }

  setMeta('meta[name="description"]', "content", dict.metaDescription);
  setMeta('meta[property="og:title"]', "content", dict.pageTitle || SITE.title);
  setMeta('meta[property="og:description"]', "content", dict.ogDescription);
  setMeta('meta[property="og:locale"]', "content", lang === "ko" ? "ko_KR" : lang === "ja" ? "ja_JP" : "en_US");
  setMeta('meta[name="twitter:title"]', "content", dict.pageTitle || SITE.title);
  setMeta('meta[name="twitter:description"]', "content", dict.ogDescription);
  setMeta('meta[property="og:image:alt"]', "content", dict.ogImageAlt);

  applyHero(lang);
  applyGallery(lang);
  refreshGameGalleries(lang);
  renderSongs(lang);
  renderFooterLinks(lang);
  setPlayerLang(lang);

  if (persist) storeLang(lang);
  if (updateUrl && langFromPath() !== lang) {
    window.location.assign(langPath(lang) + window.location.hash);
  }
}

function bindLanguageToggle() {
  document.querySelectorAll("[data-lang]").forEach((link) => {
    link.addEventListener("click", () => {
      storeLang(link.dataset.lang);
    });
  });
}

function boot() {
  const queryLang = readQueryLang();
  const pathLang = langFromPath();
  const homePath = window.location.pathname.replace(/\/index\.html$/, "/");
  const onKoreanHome = homePath === "/" || homePath === "/yoonmolly" || homePath === "/yoonmolly/";

  if (queryLang && queryLang !== pathLang) {
    markFirstVisit();
    window.location.replace(langPath(queryLang) + window.location.hash);
    return;
  }
  if (onKoreanHome && !queryLang && !firstVisitSeen() && !readStoredLang() && !isCrawler()) {
    markFirstVisit();
    const detected = browserLang();
    if (detected !== "ko") {
      window.location.replace(langPath(detected) + window.location.hash);
      return;
    }
  }
  markFirstVisit();

  applyAssetVersion();
  applyLinks();
  bindLanguageToggle();
  initGameGalleries();
  initPlayer(pathLang);
  initAnalytics();
  applyLanguage(pathLang, { persist: false, updateUrl: false });
  mobileHero.addEventListener("change", () => {
    applyHero(document.documentElement.lang || SITE.defaultLang);
  });
}

boot();
