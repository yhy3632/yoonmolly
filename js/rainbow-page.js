import { RAINBOW_LYRICS } from "./data.js";
import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { fromRoot } from "./paths.js";

const MUSIC_KEY = "yoon-molly-rainbow-music";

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

async function loadLetters() {
  const response = await fetch(api("/api/rainbow-bridge/letters"));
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
    const name = document.createElement("strong");
    name.textContent = letter.petName;
    const excerpt = document.createElement("span");
    excerpt.textContent = letter.letter.slice(0, 72);
    button.append(img, name, excerpt);
    button.addEventListener("click", () => openLetter(letters, letter.id));
    wall.append(button);
  });
}

function openLetter(letters, id) {
  const index = letters.findIndex((letter) => letter.id === id);
  const letter = letters[index];
  const detail = document.querySelector("[data-letter-detail]");
  if (!letter || !detail) return;
  if (detail.parentElement !== document.body) document.body.append(detail);
  detail.hidden = false;
  detail.querySelector("[data-detail-photo]").src = photoUrl(letter);
  detail.querySelector("[data-detail-photo]").alt = letter.petName;
  detail.querySelector("[data-detail-name]").textContent = letter.petName;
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
  prev.onclick = () => openLetter(letters, letters[index - 1].id);
  next.onclick = () => openLetter(letters, letters[index + 1].id);
  const url = new URL(location.href);
  url.searchParams.set("letter", letter.id);
  history.replaceState(null, "", url);
  track("rainbow_card_open", { letter_id: letter.id });
  detail.querySelector("[data-detail-close]")?.focus();
  document.body.style.overflow = "hidden";
  document.body.classList.add("letter-open");
}

function closeLetter() {
  const detail = document.querySelector("[data-letter-detail]");
  if (detail) detail.hidden = true;
  document.body.style.overflow = "";
  document.body.classList.remove("letter-open");
  const url = new URL(location.href);
  url.searchParams.delete("letter");
  history.replaceState(null, "", url);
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
    if (!file || data.get("consent") !== "yes") {
      status.textContent = t(lang(), "rainbowError");
      return;
    }
    status.textContent = t(lang(), "rainbowSending");
    try {
      const photo = await compressPhoto(file);
      const response = await fetch(api("/api/rainbow-bridge/letters"), {
        method: "POST",
        headers: { "content-type": "application/json" },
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
  audio.volume = 0.28;
  const sourcesFor = (file) => [
    fromRoot(`assets/audio/${file}`),
    fromRoot(`assets/audio/${file}`),
  ];
  const loadTrack = () => {
    pathIndex = 0;
    audio.src = sourcesFor(tracks[trackIndex])[0];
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
    audio.play().catch(() => {});
  });
  if (lyrics) lyrics.textContent = RAINBOW_LYRICS;
  lyricsToggle?.addEventListener("click", () => {
    const opening = Boolean(lyrics?.hidden);
    if (lyrics) lyrics.hidden = !opening;
    lyricsToggle.setAttribute("aria-expanded", opening ? "true" : "false");
    lyricsToggle.textContent = opening ? t(lang(), "rainbowLyricsHide") : t(lang(), "rainbowLyricsShow");
  });
  const paint = () => {
    const playing = !audio.paused;
    button.textContent = playing ? t(lang(), "rainbowMusicPause") : t(lang(), "rainbowMusicPlay");
    button.setAttribute("aria-pressed", playing ? "true" : "false");
  };
  button.addEventListener("click", async () => {
    if (audio.paused) {
      try {
        await audio.play();
        localStorage.setItem(MUSIC_KEY, "on");
        track("rainbow_music_play", { song_title: t(lang(), "rainbowSongTitle") });
      } catch {
        if (note) note.hidden = false;
      }
    } else {
      audio.pause();
      localStorage.setItem(MUSIC_KEY, "off");
    }
    paint();
  });
  paint();
}

export async function initRainbowPage() {
  bindForm();
  bindMusic();
  document.querySelector("[data-detail-close]")?.addEventListener("click", closeLetter);
  document.querySelector("[data-letter-detail]")?.addEventListener("click", (event) => {
    if (event.target === event.currentTarget) closeLetter();
  });
  try {
    const letters = await loadLetters();
    renderWall(letters);
    const wanted = new URLSearchParams(location.search).get("letter");
    if (wanted) openLetter(letters, wanted);
  } catch {
    const empty = document.querySelector("[data-letter-empty]");
    if (empty) {
      empty.hidden = false;
      empty.textContent = t(lang(), "rainbowEmpty");
    }
  }
}
