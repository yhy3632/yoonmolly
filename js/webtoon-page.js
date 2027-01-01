import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { fromRoot } from "./paths.js";

const LAST_KEY = "yoon-molly-webtoon-last";
const SORT_KEY = "yoon-molly-webtoon-sort";

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function readLast() {
  try {
    return localStorage.getItem(LAST_KEY) || "";
  } catch {
    return "";
  }
}

function storeLast(id) {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    /* private mode */
  }
}

function titleOf(episode) {
  return episode.title?.[lang()] || episode.title?.ko || episode.id;
}

function labelOf(episode) {
  if (episode.bonus || episode.ep == null) return t(lang(), "webtoonBonus");
  return String(episode.ep ?? episode.number ?? "");
}

function editionOf(episode) {
  const panels = episode.panels || {};
  const wanted = panels[lang()] || [];
  if (wanted.length) return { panels: wanted, fallback: false };
  const korean = panels.ko || [];
  return { panels: korean, fallback: lang() !== "ko" && korean.length > 0 };
}

function imageSrc(path) {
  return fromRoot(String(path || "").replace(/^\//, ""));
}

async function loadManifest() {
  const response = await fetch(fromRoot("data/webtoon.json"));
  if (!response.ok) throw new Error("webtoon manifest missing");
  return response.json();
}

function orderedEpisodes(manifest) {
  const episodes = [...(manifest.episodes || [])];
  if (localStorage.getItem(SORT_KEY) === "newest") episodes.reverse();
  return episodes;
}

function renderList(manifest) {
  const list = document.querySelector("[data-episode-list]");
  if (!list) return;
  const episodes = orderedEpisodes(manifest);
  const newestFirst = localStorage.getItem(SORT_KEY) === "newest";
  const sortBtn = document.querySelector("[data-sort-toggle]");
  if (sortBtn) {
    sortBtn.setAttribute("aria-pressed", newestFirst ? "true" : "false");
    sortBtn.textContent = newestFirst ? t(lang(), "sortNewest") : t(lang(), "sortOldest");
  }

  const empty = document.querySelector("[data-webtoon-empty]");
  if (empty) empty.hidden = episodes.length > 0;
  list.replaceChildren();

  const base = document.querySelector("[data-episode-base]")?.getAttribute("href") || (lang() === "ko" ? "/webtoon/" : `/${lang()}/webtoon/`);
  episodes.forEach((episode) => {
    const link = document.createElement("a");
    link.className = "episode-card";
    link.href = `${base}${episode.id}/`;
    const img = document.createElement("img");
    img.src = imageSrc(episode.thumbnail || manifest.cover);
    img.alt = `${labelOf(episode)} · ${titleOf(episode)}`;
    img.width = 160;
    img.height = 160;
    img.loading = "lazy";
    const body = document.createElement("span");
    body.className = "episode-body";
    const num = document.createElement("span");
    num.className = "episode-num";
    num.textContent = labelOf(episode);
    const title = document.createElement("strong");
    title.textContent = titleOf(episode);
    const date = document.createElement("span");
    date.className = "episode-date";
    date.textContent = episode.date || "";
    body.append(num, title, date);
    link.append(img, body);
    link.addEventListener("click", () => {
      track("webtoon_episode_open", {
        episode_id: episode.id,
        episode_title: titleOf(episode),
      });
    });
    list.append(link);
  });

  const cont = document.querySelector("[data-continue-webtoon]");
  const last = readLast();
  const found = (manifest.episodes || []).find((episode) => episode.id === last);
  if (cont) {
    cont.hidden = !found;
    const link = cont.querySelector("a");
    if (found && link) {
      link.href = `${base}${found.id}/`;
      const label = cont.querySelector("[data-continue-title]");
      if (label) label.textContent = titleOf(found);
    }
  }
}

function renderReader(manifest) {
  const root = document.querySelector("[data-webtoon-reader]");
  if (!root) return;
  const id = document.body.dataset.episode;
  const episodes = [...(manifest.episodes || [])];
  const index = episodes.findIndex((episode) => episode.id === id);
  const episode = episodes[index];
  if (!episode) return;
  storeLast(episode.id);
  track("webtoon_episode_open", {
    episode_id: episode.id,
    episode_title: titleOf(episode),
  });

  const heading = document.querySelector("[data-episode-title]");
  if (heading) heading.textContent = `${labelOf(episode)} · ${titleOf(episode)}`;
  const edition = editionOf(episode);
  const note = document.querySelector("[data-edition-note]");
  if (note) {
    note.hidden = !edition.fallback;
    note.textContent = edition.fallback ? t(lang(), "webtoonFallback") : "";
  }
  const panels = root.querySelector("[data-panels]");
  panels.replaceChildren();
  edition.panels.forEach((src, panelIndex) => {
    const img = document.createElement("img");
    img.src = imageSrc(src);
    img.alt = `${labelOf(episode)} · ${titleOf(episode)}, ${panelIndex + 1}`;
    img.loading = panelIndex < 2 ? "eager" : "lazy";
    panels.append(img);
  });

  const prev = document.querySelector("[data-episode-prev]");
  const next = document.querySelector("[data-episode-next]");
  const listHref = document.querySelector("[data-episode-list-link]")?.getAttribute("href") || "../";
  if (prev) {
    if (index > 0) {
      prev.href = `${listHref}${episodes[index - 1].id}/`;
      prev.hidden = false;
    } else prev.hidden = true;
  }
  if (next) {
    if (index < episodes.length - 1) {
      next.href = `${listHref}${episodes[index + 1].id}/`;
      next.hidden = false;
    } else next.hidden = true;
  }
  const jump = document.querySelector("[data-episode-jump]");
  if (jump) {
    jump.replaceChildren();
    episodes.forEach((item) => {
      const option = document.createElement("option");
      option.value = `${listHref}${item.id}/`;
      option.textContent = `${labelOf(item)} · ${titleOf(item)}`;
      if (item.id === episode.id) option.selected = true;
      jump.append(option);
    });
    jump.onchange = () => {
      location.assign(jump.value);
    };
  }
}

export async function initWebtoonPage() {
  const manifest = await loadManifest();
  renderList(manifest);
  renderReader(manifest);
  document.querySelector("[data-sort-toggle]")?.addEventListener("click", () => {
    const next = localStorage.getItem(SORT_KEY) === "newest" ? "oldest" : "newest";
    localStorage.setItem(SORT_KEY, next);
    renderList(manifest);
  });
}
