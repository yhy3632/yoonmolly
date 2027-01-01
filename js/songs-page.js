import { PLAYLIST, START_TRACK_BY_LANG, availablePlaylist } from "./data.js";
import { t } from "./i18n.js";
import { track } from "./analytics.js";
import { fromRoot } from "./paths.js";
import { closeOverlay, overlayIs, pushOverlay } from "./overlay-history.js";
import { bindLyricSeek, loadLyrics, paintLyrics, renderLyrics } from "./synced-lyrics.js";

const MODE_KEY = "yoon-molly-song-mode";

function lang() {
  const value = document.documentElement.lang;
  return value === "en" || value === "ja" ? value : "ko";
}

function orderedTracks() {
  const list = availablePlaylist();
  const preferred = lang();
  return [...list].sort((a, b) => {
    const aScore = a.lang === preferred ? 0 : 1;
    const bScore = b.lang === preferred ? 0 : 1;
    if (aScore !== bScore) return aScore - bScore;
    return PLAYLIST.findIndex((track) => track.id === a.id) - PLAYLIST.findIndex((track) => track.id === b.id);
  });
}

function audioSrc(file) {
  if (file.startsWith("/__cursor/")) return fromRoot(file.slice(1));
  if (file.startsWith("assets/audio/")) return fromRoot(file);
  return file;
}

export function initSongsPage() {
  const root = document.querySelector("[data-song-player]");
  if (!root) return;
  const audio = root.querySelector("[data-song-audio]");
  if (audio) audio.volume = Math.min(1, Math.max(0, Number(audio.volume)));
  const listEl = document.querySelector("[data-song-list]");
  const titleEl = root.querySelector("[data-song-title]");
  const playBtn = root.querySelector("[data-song-play]");
  const progress = root.querySelector("[data-song-progress]");
  const lyrics = document.querySelector("[data-song-lyrics]");
  const compact = document.querySelector("[data-song-lyrics-compact]");
  const expandBtn = document.querySelector("[data-lyrics-expand]");
  const closeBtn = document.querySelector("[data-lyrics-close]");
  const lyricViews = [lyrics, compact].filter(Boolean);
  let tracks = orderedTracks();
  let queue = tracks.map((track) => track.id);
  let index = Math.max(0, queue.indexOf(START_TRACK_BY_LANG[lang()] || queue[0]));
  let order = "sequential";
  let repeat = "all";
  let selected = new Set(queue);
  let lyricLines = [];
  let lyricSong = "";
  let lyricPainted = -2;

  try {
    const saved = JSON.parse(localStorage.getItem(MODE_KEY) || "{}");
    if (saved.order === "selected" || saved.order === "sequential" || saved.order === "shuffle") order = saved.order;
    else if (saved.shuffle) order = "shuffle";
    if (saved.repeat === "one" || saved.repeat === "all" || saved.repeat === "off") repeat = saved.repeat;
  } catch {
    /* ignore */
  }

  function current() {
    return tracks.find((track) => track.id === queue[index]) || tracks[0];
  }

  function saveMode() {
    try {
      localStorage.setItem(MODE_KEY, JSON.stringify({ order, shuffle: order === "shuffle", repeat }));
    } catch {
      /* ignore */
    }
  }

  function orderLabel() {
    if (order === "selected") return t(lang(), "playSelected");
    if (order === "shuffle") return t(lang(), "shuffle");
    return t(lang(), "sequential");
  }

  function repeatLabel() {
    if (repeat === "one") return t(lang(), "repeatOne");
    if (repeat === "off") return t(lang(), "repeatOff");
    return t(lang(), "repeatAll");
  }

  function paintModes() {
    document.querySelector("[data-play-selected]")?.setAttribute("aria-pressed", order === "selected" ? "true" : "false");
    document.querySelector("[data-song-order]")?.setAttribute("aria-pressed", order === "sequential" ? "true" : "false");
    document.querySelector("[data-song-shuffle]")?.setAttribute("aria-pressed", order === "shuffle" ? "true" : "false");
    document.querySelectorAll("[data-song-repeat]").forEach((button) => {
      button.setAttribute("aria-pressed", button.dataset.songRepeat === repeat ? "true" : "false");
    });
    const modeEl = root.querySelector("[data-song-mode]");
    if (modeEl) modeEl.textContent = `${orderLabel()} · ${repeatLabel()}`;
  }

  function setOrder(next) {
    order = next;
    saveMode();
    paintModes();
    const keep = queue[index];
    rebuildQueue(keep);
    if (keep && queue[index] === keep) return;
    if (queue.length) showTrack(current(), { autoplay: !audio.paused });
  }

  function renderList() {
    listEl.replaceChildren();
    tracks.forEach((track) => {
      const row = document.createElement("label");
      row.className = "song-row";
      row.dataset.songId = track.id;
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = selected.has(track.id);
      box.dataset.songId = track.id;
      box.addEventListener("change", () => {
        if (box.checked) selected.add(track.id);
        else selected.delete(track.id);
        if (order === "selected") {
          const playingId = queue[index];
          const keep = selected.has(playingId) ? playingId : [...selected][0];
          rebuildQueue(keep);
          if (queue.length && queue[index] !== playingId) showTrack(current(), { autoplay: !audio.paused });
        }
      });
      const name = document.createElement("span");
      name.textContent = track.title[lang()] || track.title.ko;
      const note = document.createElement("span");
      note.className = "song-lang";
      note.textContent = track.lang.toUpperCase();
      row.append(box, name, note);
      row.addEventListener("click", (event) => {
        if (event.target === box) return;
        event.preventDefault();
        selected.add(track.id);
        box.checked = true;
        rebuildQueue(track.id);
        showTrack(current(), { autoplay: true });
        revealPlayingRow();
      });
      listEl.append(row);
    });
    paintPlaying();
  }

  function revealPlayingRow() {
    const row = listEl.querySelector(".song-row.is-playing");
    if (!row) return;
    const dock = root.getBoundingClientRect();
    const bottomGap = Math.max(24, window.innerHeight - dock.top + 12);
    row.style.scrollMarginBottom = `${Math.round(bottomGap)}px`;
    row.style.scrollMarginTop = "calc(var(--header-h) + 8px)";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  }

  function paintPlaying() {
    const id = current()?.id;
    const playing = Boolean(id) && !audio.paused;
    listEl.querySelectorAll(".song-row").forEach((row) => {
      const on = row.dataset.songId === id;
      row.classList.toggle("is-playing", on);
      if (on) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
      let badge = row.querySelector(".now-playing");
      if (on && playing && !badge) {
        badge = document.createElement("span");
        badge.className = "now-playing";
        badge.textContent = t(lang(), "nowPlaying");
        row.append(badge);
      } else if ((!on || !playing) && badge) {
        badge.remove();
      }
    });
  }

  function phoneLayout() {
    return window.matchMedia("(max-width: 719px)").matches;
  }

  function centerCompact() {
    const active = compact?.querySelector(".lyric-line.is-current");
    if (!active || !compact) return;
    const top = active.getBoundingClientRect().top - compact.getBoundingClientRect().top + compact.scrollTop - (compact.clientHeight - active.offsetHeight) / 2;
    compact.scrollTop = Math.max(0, top);
  }

  function paintLyricViews({ scroll = true } = {}) {
    let current = -1;
    const followFull = scroll && (!phoneLayout() || document.body.classList.contains("lyrics-open"));
    if (lyrics) current = paintLyrics(lyrics, lyricLines, audio.currentTime || 0, { scroll: followFull });
    if (compact) {
      paintLyrics(compact, lyricLines, audio.currentTime || 0, { scroll: false });
      if (scroll) centerCompact();
    }
    return current;
  }

  function setLyricsOpen(open) {
    document.body.classList.toggle("lyrics-open", open);
    expandBtn?.setAttribute("aria-expanded", open ? "true" : "false");
    if (expandBtn) expandBtn.textContent = open ? t(lang(), "lyricsClose") : t(lang(), "lyricsExpand");
    if (open && lyrics && lyricLines.length) paintLyrics(lyrics, lyricLines, audio.currentTime || 0, { scroll: true });
  }

  function requestCloseLyrics() {
    if (!closeOverlay("lyrics")) setLyricsOpen(false);
  }

  function showTrack(track, { autoplay = false } = {}) {
    if (!track) return;
    audio.src = audioSrc(track.file);
    titleEl.textContent = track.title[lang()] || track.title.ko;
    lyricSong = track.id;
    lyricLines = [];
    lyricPainted = -2;
    lyricViews.forEach((view) => renderLyrics(view, [], t(lang(), "lyricsMissing")));
    loadLyrics(track.id).then((lines) => {
      if (lyricSong !== track.id || !lyricViews.length) return;
      lyricLines = lines;
      lyricViews.forEach((view) => renderLyrics(view, lines, t(lang(), "lyricsMissing")));
      lyricPainted = paintLyricViews({ scroll: true });
    });
    if (autoplay) audio.play().catch(() => {});
    playBtn.textContent = audio.paused ? "▶" : "❚❚";
    paintPlaying();
  }

  function rebuildQueue(startId) {
    const chosen = tracks.filter((track) => selected.has(track.id));
    const source = order === "selected" ? chosen : tracks;
    queue = source.map((track) => track.id);
    if (order === "shuffle") {
      for (let i = queue.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
    }
    const found = queue.indexOf(startId);
    index = found >= 0 ? found : 0;
  }

  function playSelected() {
    order = "selected";
    saveMode();
    paintModes();
    rebuildQueue([...selected][0] || "");
    if (!queue.length) return;
    showTrack(current(), { autoplay: true });
    track("song_play_selected", { song_title: titleEl.textContent || "" });
  }

  function step(delta) {
    if (!queue.length) return;
    index = (index + delta + queue.length) % queue.length;
    showTrack(current(), { autoplay: true });
  }

  renderList();
  rebuildQueue(START_TRACK_BY_LANG[lang()]);
  showTrack(current());
  paintModes();

  playBtn.addEventListener("click", () => {
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  });
  root.querySelector("[data-song-prev]")?.addEventListener("click", () => step(-1));
  root.querySelector("[data-song-next]")?.addEventListener("click", () => step(1));
  document.querySelector("[data-play-selected]")?.addEventListener("click", playSelected);
  document.querySelector("[data-song-shuffle]")?.addEventListener("click", () => {
    setOrder("shuffle");
    track("song_shuffle", { song_title: titleEl.textContent || "" });
  });
  document.querySelector("[data-song-order]")?.addEventListener("click", () => {
    setOrder("sequential");
  });
  document.querySelectorAll("[data-song-repeat]").forEach((button) => {
    button.addEventListener("click", () => {
      repeat = button.dataset.songRepeat;
      saveMode();
      paintModes();
      track("song_repeat", { repeat_mode: repeat });
    });
  });

  audio.addEventListener("play", () => {
    playBtn.textContent = "❚❚";
    paintPlaying();
  });
  audio.addEventListener("pause", () => {
    playBtn.textContent = "▶";
    paintPlaying();
  });
  audio.addEventListener("timeupdate", () => {
    if (progress && audio.duration) progress.value = String(audio.currentTime / audio.duration);
    if (!lyricLines.length) return;
    const next = paintLyricViews({ scroll: false });
    if (next !== lyricPainted) {
      lyricPainted = next;
      paintLyricViews({ scroll: true });
    }
  });
  lyricViews.forEach((view) => bindLyricSeek(view, audio));
  expandBtn?.addEventListener("click", () => {
    const opening = !document.body.classList.contains("lyrics-open");
    if (opening) {
      setLyricsOpen(true);
      if (!overlayIs("lyrics")) pushOverlay("lyrics");
    } else {
      requestCloseLyrics();
    }
  });
  closeBtn?.addEventListener("click", requestCloseLyrics);
  compact?.addEventListener("click", (event) => {
    if (event.target.closest(".lyric-line") || !phoneLayout()) return;
    if (document.body.classList.contains("lyrics-open")) return;
    setLyricsOpen(true);
    if (!overlayIs("lyrics")) pushOverlay("lyrics");
  });
  window.addEventListener("popstate", () => {
    if (overlayIs("lyrics")) setLyricsOpen(true);
    else if (document.body.classList.contains("lyrics-open")) setLyricsOpen(false);
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.body.classList.contains("lyrics-open")) requestCloseLyrics();
  });
  window.matchMedia("(max-width: 719px)").addEventListener("change", () => {
    if (!phoneLayout() && document.body.classList.contains("lyrics-open")) requestCloseLyrics();
  });
  progress?.addEventListener("input", () => {
    if (!audio.duration) return;
    audio.currentTime = Number(progress.value) * audio.duration;
  });
  audio.addEventListener("ended", () => {
    if (repeat === "one") {
      audio.currentTime = 0;
      audio.play().catch(() => {});
      return;
    }
    if (index >= queue.length - 1 && repeat === "off") {
      audio.pause();
      return;
    }
    if (!queue.length) {
      audio.pause();
      return;
    }
    step(1);
  });
}
