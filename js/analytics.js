const HOSTS = new Set(["yoonmolly.com", "www.yoonmolly.com"]);
const SECTION_ALIAS = {
  stories: "brunch",
  instagram: "sns",
  facebook: "sns",
  channels: "sns",
  game: "games",
};

function canTrack() {
  return HOSTS.has(location.hostname) && typeof window.gtag === "function";
}

function clip(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 99);
}

function pageLang() {
  const lang = document.documentElement.lang;
  return lang === "en" || lang === "ja" ? lang : "ko";
}

export function track(name, params = {}) {
  if (!canTrack()) return;
  window.gtag("event", name, { page_lang: pageLang(), ...params });
}

function sectionName(el) {
  if (el.closest(".site-header, .lang, .jump, .skip, .menu, .bottom-nav, .more-sheet, .install-banner")) return "nav";
  if (el.closest("[data-player], [data-song-player]")) return "songs";
  if (el.closest(".site-footer")) return "footer";
  const section = el.closest("section, article, main");
  if (!section) return "page";
  if (section.classList.contains("hero")) return "hero";
  const id = section.id || section.dataset.page || "";
  if (SECTION_ALIAS[id]) return SECTION_ALIAS[id];
  if (id) return clip(id);
  const heading = section.querySelector("h1, h2");
  return clip(heading?.textContent || "page");
}

function linkType(el, href) {
  if (el.closest(".site-header, .lang, .jump, .skip, .menu, .bottom-nav, .more-sheet, .install-banner") || el.hasAttribute("data-lang")) return "nav";
  if (!href) return "internal";
  let url;
  try {
    url = new URL(href, location.href);
  } catch {
    return "internal";
  }
  const host = url.hostname.replace(/^www\./, "");
  if (host === "brunch.co.kr" || host.endsWith(".brunch.co.kr")) return "brunch";
  if (host === "instagram.com" || host.endsWith(".instagram.com")) return "instagram";
  if (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.com" || host === "fb.me") {
    return "facebook";
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) return "tiktok";
  if (host === "music.apple.com" || host.endsWith(".music.apple.com") || host === "open.spotify.com" || host.endsWith(".spotify.com")) {
    return "music";
  }
  if (host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com")) {
    const path = url.pathname;
    if (host === "youtu.be" || host === "music.youtube.com" || path.startsWith("/watch") || path.startsWith("/playlist") || path.startsWith("/shorts") || path.startsWith("/embed")) {
      return "music";
    }
    return "youtube";
  }
  if (url.origin === location.origin) return "internal";
  return "outbound";
}

function controlText(el) {
  const labeled = el.getAttribute("aria-label");
  if (labeled) return clip(labeled);
  const title = el.querySelector("strong");
  if (title?.textContent) return clip(title.textContent);
  return clip(el.textContent || el.getAttribute("title") || "");
}

function controlUrl(el) {
  if (el.tagName !== "A") return "";
  return clip(el.href || el.getAttribute("href") || "");
}

function onClick(event) {
  const el = event.target?.closest?.("a, button");
  if (!el || el.disabled) return;

  const href = el.tagName === "A" ? el.href || el.getAttribute("href") || "" : "";
  track("portal_click", {
    link_text: controlText(el),
    link_url: controlUrl(el),
    section: sectionName(el),
    link_type: linkType(el, href),
    transport_type: "beacon",
  });

  const channel = el.closest("[data-channel]");
  if (channel) {
    track("outbound_channel", {
      platform: clip(channel.getAttribute("data-channel")),
      link_url: controlUrl(channel),
      transport_type: "beacon",
    });
  }

  const nextLang = el.dataset?.lang;
  if (nextLang && nextLang !== pageLang()) {
    track("language_switch", {
      from_lang: pageLang(),
      to_lang: clip(nextLang),
      transport_type: "beacon",
    });
  }
}

function onSongPlay() {
  queueMicrotask(() => {
    const title =
      document.querySelector("[data-song-title]")?.textContent ||
      document.querySelector("[data-player-title]")?.textContent ||
      "";
    track("song_play", { song_title: clip(title) });
  });
}

export function initAnalytics() {
  document.addEventListener("click", onClick, true);
  document.querySelector("[data-player-audio]")?.addEventListener("play", onSongPlay);
  document.querySelector("[data-song-audio]")?.addEventListener("play", onSongPlay);
}
