import {
  PLAYER,
  START_TRACK_BY_LANG,
  availablePlaylist,
} from "./data.js";
import { t } from "./i18n.js";

let audio;

let lang = "ko";
let index = 0;
let trackId = "";
let started = false;
let userPaused = readPaused();
let volume = readVolume();

function readPaused() {
  try {
    return localStorage.getItem(PLAYER.pauseKey) === "1";
  } catch {
    return false;
  }
}

function storePaused(paused) {
  try {
    localStorage.setItem(PLAYER.pauseKey, paused ? "1" : "0");
  } catch {
    /* private mode */
  }
}

function readVolume() {
  try {
    const raw = localStorage.getItem(PLAYER.volumeKey);
    const value = raw == null ? PLAYER.defaultVolume : Number(raw);
    if (Number.isFinite(value)) return Math.min(1, Math.max(0, value));
  } catch {
    /* private mode */
  }
  return PLAYER.defaultVolume;
}

function storeVolume(value) {
  try {
    localStorage.setItem(PLAYER.volumeKey, String(value));
  } catch {
    /* private mode */
  }
}

function clampVolume(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

function setVolume(value) {
  volume = clampVolume(value);
  if (audio) audio.volume = volume;
}

function tracks() {
  return availablePlaylist();
}

function startIndex(list) {
  const wanted = START_TRACK_BY_LANG[lang] || START_TRACK_BY_LANG.ko;
  const found = list.findIndex((track) => track.id === wanted);
  return found >= 0 ? found : 0;
}

function currentTrack() {
  const list = tracks();
  if (!list.length) return null;
  const found = trackId ? list.findIndex((track) => track.id === trackId) : -1;
  if (found >= 0) index = found;
  else if (index >= list.length) index = 0;
  trackId = list[index].id;
  return list[index];
}

function playerRoot() {
  return document.querySelector("[data-player]");
}

function render() {
  const root = playerRoot();
  if (!root) return;
  const track = currentTrack();
  const playing = started && !audio.paused;
  const title = root.querySelector("[data-player-title]");
  const hint = root.querySelector("[data-player-hint]");
  const playBtn = root.querySelector("[data-player-play]");
  const volumeInput = root.querySelector("[data-player-volume]");

  if (title) title.textContent = track ? track.title[lang] || track.title.ko : "";
  if (hint) {
    hint.hidden = started || userPaused;
    hint.textContent = t(lang, "playerHint");
  }
  if (playBtn) {
    playBtn.setAttribute("aria-label", t(lang, playing ? "playerPause" : "playerPlay"));
    playBtn.dataset.state = playing ? "playing" : "paused";
    playBtn.textContent = playing ? "❚❚" : "▶";
  }
  root.querySelector("[data-player-prev]")?.setAttribute("aria-label", t(lang, "playerPrev"));
  root.querySelector("[data-player-next]")?.setAttribute("aria-label", t(lang, "playerNext"));
  if (volumeInput) {
    volumeInput.setAttribute("aria-label", t(lang, "playerVolume"));
    volumeInput.value = String(volume);
  }
  root.setAttribute("aria-label", t(lang, "playerLabel"));
  root.classList.toggle("is-playing", playing);
}

async function playCurrent() {
  const track = currentTrack();
  if (!track) return;
  if (!audio.src.endsWith(track.file)) {
    audio.src = track.file;
  }
  setVolume(volume);
  try {
    await audio.play();
    started = true;
    userPaused = false;
    storePaused(false);
  } catch {
    started = false;
  }
  render();
}

function pausePlayback({ remember = true } = {}) {
  audio.pause();
  if (remember) {
    userPaused = true;
    storePaused(true);
  }
  render();
}

function loadIndex(nextIndex, { autoplay = true } = {}) {
  const list = tracks();
  if (!list.length) return;
  index = ((nextIndex % list.length) + list.length) % list.length;
  const track = list[index];
  trackId = track.id;
  audio.src = track.file;
  if (autoplay && !userPaused) {
    playCurrent();
  } else {
    render();
  }
}

function step(delta) {
  const list = tracks();
  if (!list.length) return;
  const shouldPlay = !userPaused;
  loadIndex(index + delta, { autoplay: shouldPlay });
}

export function setPlayerLang(nextLang) {
  lang = nextLang;
  if (!started) {
    const list = tracks();
    index = startIndex(list);
    trackId = list[index]?.id || "";
    const track = currentTrack();
    if (track) audio.src = track.file;
  }
  render();
}

export function initPlayer(initialLang) {
  lang = initialLang;
  const root = playerRoot();
  audio = root?.querySelector("[data-player-audio]") || new Audio();
  audio.preload = "none";
  const list = tracks();
  index = startIndex(list);
  trackId = list[index]?.id || "";
  const track = currentTrack();
  if (track) audio.src = track.file;
  setVolume(volume);

  if (!root) return;

  root.querySelector("[data-player-play]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    if (!audio.paused) {
      pausePlayback();
    } else {
      playCurrent();
    }
  });

  root.querySelector("[data-player-prev]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    step(-1);
  });

  root.querySelector("[data-player-next]")?.addEventListener("click", (event) => {
    event.stopPropagation();
    step(1);
  });

  root.querySelector("[data-player-volume]")?.addEventListener("input", (event) => {
    setVolume(event.target.value);
    storeVolume(volume);
  });

  audio.addEventListener("ended", () => {
    const listNow = tracks();
    if (!listNow.length) return;
    const current = listNow.findIndex((track) => track.id === trackId);
    index = ((current >= 0 ? current : index) + 1) % listNow.length;
    trackId = listNow[index].id;
    playCurrent();
  });

  audio.addEventListener("play", render);
  audio.addEventListener("pause", render);

  const unlock = (event) => {
    if (userPaused || started) return;
    if (event.target?.closest?.("[data-player]")) return;
    playCurrent();
  };

  document.addEventListener("pointerdown", unlock, { passive: true });
  document.addEventListener("keydown", unlock);

  render();
}
