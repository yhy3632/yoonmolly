import { t } from "./i18n.js";
import { voteToken } from "./vote-token.js";
import { track } from "./analytics.js";
import { fromRoot } from "./paths.js";
import { bindLyricSeek, loadLyrics, paintLyrics, renderLyrics } from "./synced-lyrics.js";
import { closeOverlay, overlayIs, pushOverlay, replaceOverlay } from "./overlay-history.js";

const MUSIC_KEY = "yoon-molly-rainbow-music";
const MUSIC_VOLUME = 0.5;

function clampVolume(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(1, Math.max(0, number));
}

function setVolume(audio, value) {
  audio.volume = clampVolume(value);
}
const GESTURES = ["pointerdown", "touchstart", "keydown", "scroll"];

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function apiBase() {
  const host = location.hostname;
  if (host === "yoonmolly.com" || host === "www.yoonmolly.com") return "https://molly-portal.apps.grok.bot";
  return "";
}

function api(path) {
  return `${apiBase()}${path}`;
}

function photoUrl(letter) {
  return api(letter.photoUrl);
}

function yearsOf(letter) {
  if (letter.birthYear && letter.passingYear) return `${letter.birthYear}–${letter.passingYear}`;
  if (letter.passingYear) return String(letter.passingYear);
  if (letter.birthYear) return String(letter.birthYear);
  return "";
}

function letterHash(id) {
  return `#letter-${encodeURIComponent(id)}`;
}

function letterIdFromLocation() {
  const hash = location.hash.match(/^#letter-(.+)$/);
  if (hash) return decodeURIComponent(hash[1]);
  return new URLSearchParams(location.search).get("letter") || "";
}

function pinFor(id) {
  let hash = 2166136261;
  for (const char of String(id)) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  const unit = (hash >>> 0) / 4294967295;
  const tilt = Math.round((unit * 8 - 4) * 10) / 10;
  const lift = (hash >>> 8) % 16;
  const tape = ((hash >>> 3) & 1) === 1;
  return { tilt, lift, tape };
}

let wallLetters = [];
let detailPushed = false;

async function loadLetters() {
  const response = await fetch(api("/api/rainbow-letters"));
  if (!response.ok) throw new Error("letters unavailable");
  const data = await response.json();
  return data.letters || [];
}

function renderWall(letters) {
  const wall = document.querySelector("[data-letter-wall]");
  const empty = document.querySelector("[data-letter-empty]");
  if (!wall) return;
  wall.replaceChildren();
  if (empty) empty.hidden = letters.length > 0;
  letters.forEach((letter) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "polaroid";
    button.dataset.letterId = letter.id;
    const img = document.createElement("img");
    img.src = photoUrl(letter);
    img.alt = letter.petName;
    img.loading = "lazy";
    const pin = pinFor(letter.id);
    button.style.setProperty("--tilt", `${pin.tilt}deg`);
    button.style.setProperty("--lift", `${pin.lift}px`);
    if (pin.tape) button.classList.add("is-tape");
    const name = document.createElement("strong");
    name.textContent = letter.petName;
    const caption = document.createElement("span");
    caption.textContent = yearsOf(letter);
    button.append(img, name, caption);
    if (letter.isSample) {
      const sample = document.createElement("em");
      sample.className = "polaroid-sample";
      sample.textContent = t(lang(), "rainbowSample");
      button.append(sample);
    }
    button.addEventListener("click", () => openLetter(letters, letter.id, { historyMode: "push" }));
    wall.append(button);
  });
}

function openLetter(letters, id, { historyMode = "none" } = {}) {
  const index = letters.findIndex((letter) => letter.id === id);
  const letter = letters[index];
  const detail = document.querySelector("[data-letter-detail]");
  if (!letter || !detail) return;
  const alreadyOpen = !detail.hidden;
  if (detail.parentElement !== document.body) document.body.append(detail);
  detail.hidden = false;
  detail.querySelector("[data-detail-photo]").src = photoUrl(letter);
  detail.querySelector("[data-detail-photo]").alt = letter.petName;
  detail.querySelector("[data-detail-name]").textContent = letter.petName;
  let sample = detail.querySelector("[data-detail-sample]");
  if (!sample) {
    sample = document.createElement("p");
    sample.className = "letter-sample";
    sample.dataset.detailSample = "";
    detail.querySelector("[data-detail-name]")?.after(sample);
  }
  sample.hidden = !letter.isSample;
  sample.textContent = letter.isSample ? t(lang(), "rainbowSample") : "";
  const owner = detail.querySelector("[data-detail-owner]");
  owner.textContent = letter.ownerName || "";
  owner.hidden = !letter.ownerName;
  const years = detail.querySelector("[data-detail-years]");
  years.textContent = yearsOf(letter);
  years.hidden = !yearsOf(letter);
  detail.querySelector("[data-detail-letter]").textContent = letter.letter;
  detail.querySelector("[data-detail-date]").textContent = String(letter.createdAt || "").slice(0, 10);
  const prev = detail.querySelector("[data-detail-prev]");
  const next = detail.querySelector("[data-detail-next]");
  prev.hidden = index <= 0;
  next.hidden = index >= letters.length - 1;
  prev.onclick = () => openLetter(letters, letters[index - 1].id, { historyMode: "replace" });
  next.onclick = () => openLetter(letters, letters[index + 1].id, { historyMode: "replace" });
  const url = `${location.pathname}${location.search}${letterHash(letter.id)}`;
  if (historyMode === "push" && !alreadyOpen) {
    pushOverlay("letter", url);
    detailPushed = true;
  } else if (historyMode === "replace" || alreadyOpen || letterIdFromLocation() === letter.id) {
    replaceOverlay("letter", url);
  }
  track("rainbow_card_open", { letter_id: letter.id });
  detail.querySelector("[data-detail-close]")?.focus();
  document.body.style.overflow = "hidden";
  document.body.classList.add("letter-open");
}

function hideLetter() {
  const detail = document.querySelector("[data-letter-detail]");
  if (detail) detail.hidden = true;
  document.body.style.overflow = "";
  document.body.classList.remove("letter-open");
  detailPushed = false;
}

function closeLetter() {
  if (detailPushed && closeOverlay("letter")) return;
  hideLetter();
  const clean = `${location.pathname}${location.search}`;
  if (location.hash || new URLSearchParams(location.search).has("letter")) {
    history.replaceState(history.state, "", clean);
  }
}

function syncLetterFromHistory() {
  const id = letterIdFromLocation();
  if (id && wallLetters.some((letter) => letter.id === id)) {
    openLetter(wallLetters, id, { historyMode: "none" });
    detailPushed = overlayIs("letter");
    return;
  }
  hideLetter();
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(objectUrl);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("photo"));
    };
    image.src = objectUrl;
  });
}

function bindForm() {
  const form = document.querySelector("[data-letter-form]");
  if (!form) return;
  const status = form.querySelector("[data-letter-status]");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const file = form.querySelector("[data-letter-photo]")?.files?.[0];
    const photoType = String(file?.type || "").toLowerCase();
    const photoOk = !photoType || photoType === "image/jpeg" || photoType === "image/png" || photoType === "image/webp";
    if (!file || !photoOk || file.size > 12_000_000 || data.get("consent") !== "yes") {
      status.textContent = t(lang(), "rainbowError");
      return;
    }
    status.textContent = t(lang(), "rainbowSending");
    try {
      const photo = await compressPhoto(file);
      const response = await fetch(api("/api/rainbow-letters"), {
        method: "POST",
        headers: { "content-type": "application/json", "x-vote-token": await voteToken() },
        body: JSON.stringify({
          petName: data.get("petName"),
          ownerName: data.get("ownerName"),
          birthYear: data.get("birthYear"),
          passingYear: data.get("passingYear"),
          letter: data.get("letter"),
          website: data.get("website"),
          consent: true,
          photo,
        }),
      });
      if (!response.ok) throw new Error("submit failed");
      form.reset();
      status.textContent = t(lang(), "rainbowPending");
      track("rainbow_letter_submit", { pending: "1" });
    } catch {
      status.textContent = t(lang(), "rainbowError");
    }
  });
}

function musicPausedByUser() {
  try {
    return localStorage.getItem(MUSIC_KEY) === "off";
  } catch {
    return false;
  }
}

function rememberMusic(value) {
  try {
    localStorage.setItem(MUSIC_KEY, value);
  } catch {
    /* private mode */
  }
}

function bindMusic() {
  const button = document.querySelector("[data-rainbow-music]");
  const audio = document.querySelector("[data-rainbow-audio]");
  const note = document.querySelector("[data-rainbow-music-note]");
  const lyrics = document.querySelector("[data-rainbow-lyrics]");
  const lyricsToggle = document.querySelector("[data-rainbow-lyrics-toggle]");
  if (!button || !audio) return;
  const tracks = ["rainbow_bridge_1.mp3", "rainbow_bridge_2.mp3"];
  let trackIndex = 0;
  let pathIndex = 0;
  let fadeFrame = 0;
  let waitingForGesture = false;
  let started = false;
  audio.preload = "auto";
  audio.playsInline = true;
  audio.setAttribute("playsinline", "");
  setVolume(audio, 0);
  let hint = document.querySelector("[data-rainbow-music-hint]");
  if (!hint) {
    hint = document.createElement("p");
    hint.className = "rainbow-music-hint";
    hint.dataset.rainbowMusicHint = "";
    hint.hidden = true;
    button.parentElement?.append(hint);
  }
  hint.textContent = t(lang(), "rainbowMusicHint");
  const sourcesFor = (file) => [
    fromRoot(`assets/audio/${file}`),
    fromRoot(`assets/audio/${file}`),
  ];
  let lyricLines = [];
  let lyricPainted = -2;
  const lyricId = () => (trackIndex === 0 ? "rb1" : "rb2");
  const showLyrics = () => {
    if (!lyrics) return;
    const id = lyricId();
    lyricLines = [];
    lyricPainted = -2;
    loadLyrics(id).then((lines) => {
      if (lyricId() !== id) return;
      lyricLines = lines;
      renderLyrics(lyrics, lines, t(lang(), "lyricsMissing"));
      lyricPainted = paintLyrics(lyrics, lyricLines, audio.currentTime || 0);
    });
  };
  const loadTrack = () => {
    pathIndex = 0;
    audio.src = sourcesFor(tracks[trackIndex])[0];
    showLyrics();
  };
  const showHint = (visible) => {
    hint.hidden = !visible;
  };
  const fadeIn = () => {
    cancelAnimationFrame(fadeFrame);
    const startedAt = performance.now();
    const from = clampVolume(audio.volume);
    const step = (now) => {
      const progress = Math.min(1, Math.max(0, (now - startedAt) / 1400));
      setVolume(audio, from + (MUSIC_VOLUME - from) * progress);
      if (progress < 1 && !audio.paused) fadeFrame = requestAnimationFrame(step);
      else setVolume(audio, MUSIC_VOLUME);
    };
    fadeFrame = requestAnimationFrame(step);
  };
  const paint = () => {
    const playing = !audio.paused;
    button.textContent = playing ? t(lang(), "rainbowMusicPause") : t(lang(), "rainbowMusicPlay");
    button.setAttribute("aria-pressed", playing ? "true" : "false");
  };
  const disarmGestures = () => {
    waitingForGesture = false;
    GESTURES.forEach((name) => window.removeEventListener(name, onGesture, true));
  };
  const markStarted = () => {
    started = true;
    disarmGestures();
    showHint(false);
    fadeIn();
    paint();
  };
  const startPlayback = async ({ remember = false } = {}) => {
    try {
      await audio.play();
      if (remember) rememberMusic("on");
      if (!started) {
        markStarted();
        track("rainbow_music_play", { song_title: t(lang(), "rainbowSongTitle") });
      } else {
        setVolume(audio, MUSIC_VOLUME);
        paint();
      }
      return true;
    } catch {
      return false;
    }
  };
  function onGesture(event) {
    if (!waitingForGesture || musicPausedByUser()) return;
    if (event.target?.closest?.("[data-rainbow-music]")) return;
    startPlayback();
  }
  const armGestures = () => {
    if (waitingForGesture || musicPausedByUser()) return;
    waitingForGesture = true;
    showHint(true);
    GESTURES.forEach((name) => window.addEventListener(name, onGesture, { capture: true, passive: true }));
  };
  loadTrack();
  audio.addEventListener("error", () => {
    if (audio.error?.code === MediaError.MEDIA_ERR_ABORTED) return;
    pathIndex += 1;
    const sources = sourcesFor(tracks[trackIndex]);
    if (pathIndex < sources.length) audio.src = sources[pathIndex];
    else if (note) note.hidden = false;
  });
  audio.addEventListener("loadeddata", () => {
    if (note) note.hidden = true;
  });
  audio.addEventListener("ended", () => {
    trackIndex = (trackIndex + 1) % tracks.length;
    loadTrack();
    setVolume(audio, MUSIC_VOLUME);
    audio.play().catch(() => {});
  });
  audio.addEventListener("play", paint);
  audio.addEventListener("pause", paint);
  if (lyrics) lyrics.hidden = true;
  lyricsToggle?.setAttribute("aria-expanded", "false");
  if (lyricsToggle) lyricsToggle.textContent = t(lang(), "rainbowLyricsShow");
  bindLyricSeek(lyrics, audio);
  audio.addEventListener("timeupdate", () => {
    if (!lyrics || lyrics.hidden || !lyricLines.length) return;
    const next = paintLyrics(lyrics, lyricLines, audio.currentTime, { scroll: false });
    if (next !== lyricPainted) {
      lyricPainted = next;
      paintLyrics(lyrics, lyricLines, audio.currentTime, { scroll: true });
    }
  });
  lyricsToggle?.addEventListener("click", () => {
    const opening = Boolean(lyrics?.hidden);
    if (lyrics) lyrics.hidden = !opening;
    lyricsToggle.setAttribute("aria-expanded", opening ? "true" : "false");
    lyricsToggle.textContent = opening ? t(lang(), "rainbowLyricsHide") : t(lang(), "rainbowLyricsShow");
    if (opening && lyrics && lyricLines.length) {
      lyricPainted = paintLyrics(lyrics, lyricLines, audio.currentTime || 0, { scroll: true });
    }
  });
  button.addEventListener("click", async () => {
    if (audio.paused) {
      const ok = await startPlayback({ remember: true });
      if (!ok && note) note.hidden = false;
    } else {
      audio.pause();
      rememberMusic("off");
      disarmGestures();
      showHint(false);
    }
    paint();
  });
  paint();
  if (musicPausedByUser()) return;
  audio.play().then(() => {
    markStarted();
    track("rainbow_music_play", { song_title: t(lang(), "rainbowSongTitle") });
  }).catch(() => {
    armGestures();
  });
}

export async function initRainbowPage() {
  bindForm();
  bindMusic();
  document.querySelector("[data-detail-close]")?.addEventListener("click", closeLetter);
  document.querySelector("[data-letter-detail]")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeLetter();
  });
  window.addEventListener("popstate", syncLetterFromHistory);
  window.addEventListener("hashchange", syncLetterFromHistory);
  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const detail = document.querySelector("[data-letter-detail]");
    if (!detail || detail.hidden) return;
    event.preventDefault();
    closeLetter();
  });
  try {
    const letters = await loadLetters();
    wallLetters = letters;
    renderWall(letters);
    const wanted = letterIdFromLocation();
    if (wanted) openLetter(letters, wanted, { historyMode: "none" });
  } catch {
    const empty = document.querySelector("[data-letter-empty]");
    if (empty) {
      empty.hidden = false;
      empty.textContent = t(lang(), "rainbowEmpty");
    }
  }
}
