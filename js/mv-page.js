import { FEATURED_SONGS, songThumbUrl } from "./data.js";
import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { fromRoot } from "./paths.js";
import { closeOverlay, overlayIs, pushOverlay } from "./overlay-history.js";
import { setCommentItem } from "./comments-page.js";

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function orderedSongs() {
  const preferred = lang();
  return FEATURED_SONGS.filter((song) => song.lang === "ko" || song.lang === preferred).sort((a, b) => {
    const aScore = a.lang === preferred ? 0 : 1;
    const bScore = b.lang === preferred ? 0 : 1;
    return aScore - bScore;
  });
}

function loadYouTube() {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    if (!document.querySelector("script[src='https://www.youtube.com/iframe_api']")) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      document.head.append(script);
    }
  });
}

export function initMvPage() {
  const grid = document.querySelector("[data-mv-grid]");
  const stage = document.querySelector("[data-mv-stage]");
  if (!grid || !stage) return;

  let filterLang = "all";
  let filterSong = "all";
  let queue = [];
  let index = 0;
  let autoplayNext = true;
  let shuffle = false;
  let player = null;
  let playingId = "";

  function revealPlayer() {
    const header = document.querySelector(".site-header");
    const offset = Math.round((header?.getBoundingClientRect().height || 68) + 8);
    stage.style.scrollMarginTop = `${offset}px`;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    stage.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  function paintPlaying() {
    grid.querySelectorAll(".mv-card").forEach((card) => {
      const on = Boolean(playingId) && card.dataset.mvId === playingId;
      card.classList.toggle("is-playing", on);
      if (on) card.setAttribute("aria-current", "true");
      else card.removeAttribute("aria-current");
      let badge = card.querySelector(".now-playing");
      if (on && !badge) {
        badge = document.createElement("span");
        badge.className = "now-playing";
        badge.textContent = t(lang(), "nowPlaying");
        card.querySelector(".mv-body")?.append(badge);
      } else if (!on) {
        badge?.remove();
      }
    });
  }

  function visibleSongs() {
    return orderedSongs().filter((song) => {
      if (filterLang !== "all" && song.lang !== filterLang) return false;
      if (filterSong !== "all" && song.id !== filterSong) return false;
      return true;
    });
  }

  function renderFilters() {
    const songSelect = document.querySelector("[data-mv-song]");
    if (songSelect && songSelect.options.length <= 1) {
      orderedSongs().forEach((song) => {
        const option = document.createElement("option");
        option.value = song.id;
        option.textContent = song.title;
        songSelect.append(option);
      });
    }
  }

  function renderGrid() {
    grid.replaceChildren();
    visibleSongs().forEach((song) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "mv-card";
      button.dataset.mvId = song.id;
      const thumb = document.createElement("span");
      thumb.className = "mv-thumb";
      const img = document.createElement("img");
      img.src = fromRoot(`/assets/portal_thumbs/${song.id}.jpg`);
      img.alt = song.photoAlt?.[lang()] || song.title;
      img.width = 1280;
      img.height = 720;
      img.loading = "lazy";
      thumb.append(img);
      const body = document.createElement("span");
      body.className = "mv-body";
      const title = document.createElement("strong");
      title.textContent = song.title;
      const note = document.createElement("span");
      note.className = "mv-note";
      note.textContent = t(lang(), song.lang === "en" ? "songEnNote" : song.lang === "ja" ? "songJaNote" : "songKoNote");
      body.append(title, note);
      button.append(thumb, body);
      button.addEventListener("click", () => playSong(song.id, { reveal: true }));
      grid.append(button);
    });
    paintPlaying();
  }

  function buildQueue(startId) {
    queue = visibleSongs().map((song) => song.id);
    if (shuffle) {
      for (let i = queue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    index = Math.max(0, queue.indexOf(startId));
  }

  async function playSong(id, { reveal = false } = {}) {
    const song = FEATURED_SONGS.find((item) => item.id === id);
    if (!song) return;
    buildQueue(id);
    const opening = stage.hidden;
    stage.hidden = false;
    playingId = song.id;
    paintPlaying();
    setCommentItem(`mv-${song.id}`);
    if (opening && !overlayIs("mv")) pushOverlay("mv");
    const title = stage.querySelector("[data-mv-now]");
    if (title) title.textContent = song.title;
    if (reveal) revealPlayer();
    track("mv_play", { video_id: song.id, video_title: song.title });
    await loadYouTube();
    if (player?.loadVideoById) {
      player.loadVideoById(song.id);
      return;
    }
    stage.querySelector("[data-mv-frame]").innerHTML = '<div id="mv-player"></div>';
    player = new window.YT.Player("mv-player", {
      videoId: song.id,
      playerVars: { autoplay: 1, rel: 0, playsinline: 1 },
      events: {
        onStateChange(event) {
          if (event.data === window.YT.PlayerState.ENDED && autoplayNext) playNext();
        },
      },
    });
  }

  function playNext() {
    if (!queue.length) return;
    index = (index + 1) % queue.length;
    playSong(queue[index]);
  }

  renderFilters();
  renderGrid();

  document.querySelector("[data-mv-lang]")?.addEventListener("change", (event) => {
    filterLang = event.target.value;
    renderGrid();
  });
  document.querySelector("[data-mv-song]")?.addEventListener("change", (event) => {
    filterSong = event.target.value;
    renderGrid();
  });
  document.querySelector("[data-mv-autoplay]")?.addEventListener("change", (event) => {
    autoplayNext = event.target.checked;
  });
  document.querySelector("[data-mv-shuffle]")?.addEventListener("change", (event) => {
    shuffle = event.target.checked;
  });
  document.querySelector("[data-mv-next]")?.addEventListener("click", playNext);
  function hideStage() {
    if (stage.hidden) return;
    stage.hidden = true;
    playingId = "";
    paintPlaying();
    player?.stopVideo?.();
  }

  window.addEventListener("popstate", () => {
    if (overlayIs("mv")) return;
    hideStage();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || stage.hidden) return;
    if (!closeOverlay("mv")) hideStage();
  });
}
