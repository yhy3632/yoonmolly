function sitePath(path) {
  const clean = String(path).replace(/^\//, "");
  const nested = /\/(?:en|ja)(?:\/index\.html)?\/?$/.test(globalThis.location?.pathname || "");
  return nested ? "../" + clean : clean;
}

/**
 * Yoon! Molly portal — all outbound links live here.
 * Leave a URL empty ("") to show a coming-soon card.
 */
export const SITE = {
  storageKey: "yoon-molly-lang",
  defaultLang: "ko",
  langs: ["ko", "en", "ja"],
  title: "윤! 몰리 | Yoon! Molly",
  ogImage: sitePath("og.jpg"),
  heroImage: sitePath("assets/hero-main.jpg"),
  heroMobileImage: sitePath("assets/hero-mobile.jpg"),
};

/** Bump this when image files are replaced under the same names. */
export const ASSET_VERSION = "eyes-20261230";

export function assetUrl(path) {
  return `${sitePath(path)}?v=${ASSET_VERSION}`;
}

export const LINKS = {
  brunch: "https://brunch.co.kr/@hyy2220",
  youtube: {
    ko: "https://www.youtube.com/channel/UCNMx6rx6-YN7JuBvke1Wibg",
    en: "https://www.youtube.com/channel/UCxjVIK78QZTJBjnpTVm5LUg",
    ja: "https://www.youtube.com/channel/UCaHjDowJ6A656ju2F-ub_mA",
  },
  songs: {
    ko: "https://www.youtube.com/playlist?list=PLC21XEw2woAo",
    en: "https://www.youtube.com/playlist?list=PLfktIvQgLEKw",
    ja: "https://www.youtube.com/playlist?list=PLX5zZsKTReo4",
  },
  instagram: {
    younMolly: "https://www.instagram.com/youn_molly/",
    mollyKakao: "https://www.instagram.com/molly_kakao/",
  },
  webtoon: "https://www.instagram.com/youn_molly/",
  facebook: "https://www.facebook.com/1431265020063019",
  archive: "",
  games: {
    home: {
      ko: "https://yhy3632.github.io/",
      en: "https://yhy3632.github.io/en/",
      ja: "https://yhy3632.github.io/ja/",
    },
    sheltieWeb: "https://yhy3632.github.io/sheltie-life/",
    sheltieLatest: "https://github.com/yhy3632/sheltie-life/releases/latest",
    sheltieApk: "https://github.com/yhy3632/sheltie-life/releases/download/v0.15.0/sheltie-0.15.0.apk",
    borderWeb: "https://yhy3632.github.io/bordercollie-life/",
  },
  lineStickers: "https://line.me/S/shop/sticker/author/6770677",
};

/**
 * Background playlist. Add a song by appending an object here
 * and dropping the MP3 in the published song folder.
 * releaseAt is optional ISO time; the player skips the track until then.
 */
export const PLAYLIST = [
  {
    id: "01",
    file: sitePath("assets/audio/01_neoreul_mannaseo.mp3"),
    lang: "ko",
    title: {
      ko: "너를 만나서",
      en: "Since I Met You",
      ja: "あなたに出会って",
    },
  },
  {
    id: "02",
    file: sitePath("assets/audio/02_hyeongwan_apeseo.mp3"),
    lang: "ko",
    title: {
      ko: "현관 앞에서",
      en: "At the Front Door",
      ja: "玄関の前で",
    },
  },
  {
    id: "03",
    file: sitePath("assets/audio/03_howd_i_get_so_lucky.mp3"),
    lang: "en",
    title: {
      ko: "How'd I Get So Lucky?",
      en: "How'd I Get So Lucky?",
      ja: "How'd I Get So Lucky?",
    },
  },
  {
    id: "04",
    file: sitePath("assets/audio/04_okaeri_tadaima.mp3"),
    lang: "ja",
    title: {
      ko: "おかえり、ただいま",
      en: "Welcome Home",
      ja: "おかえり、ただいま",
    },
  },
  {
    id: "05",
    file: sitePath("assets/audio/05_na_da_keotgeodeun.mp3"),
    lang: "ko",
    title: {
      ko: "나 다 컸거든",
      en: "I'm All Grown Up",
      ja: "もう大きくなったよ",
    },
  },
  {
    id: "06",
    file: sitePath("assets/audio/06_unni_tto_mannaseo.mp3"),
    lang: "ko",
    title: {
      ko: "언니, 또 만나서 뛰어놀자",
      en: "Sister, Let's Play Again",
      ja: "お姉さん、また会って遊ぼう",
    },
  },
];

export const START_TRACK_BY_LANG = {
  ko: "02",
  en: "03",
  ja: "04",
};

export const PLAYER = {
  defaultVolume: 0.25,
  pauseKey: "yoon-molly-player-paused",
  volumeKey: "yoon-molly-player-volume",
};

export function isTrackAvailable(track, now = Date.now()) {
  if (!track?.releaseAt) return true;
  const release = Date.parse(track.releaseAt);
  return Number.isFinite(release) && now >= release;
}

export function availablePlaylist(now = Date.now()) {
  return PLAYLIST.filter((track) => isTrackAvailable(track, now));
}

export const PLAYLIST_IDS = {
  ko: "PLC21XEw2woAo",
  en: "PLfktIvQgLEKw",
  ja: "PLX5zZsKTReo4",
};

/** Add more music videos here. Cards use assets/portal_thumbs/<id>.jpg. */
export const FEATURED_SONGS = [
  {
    id: "ZFPGpW923mk",
    lang: "ko",
    title: "「현관 앞에서」",
    photoAlt: {
      ko: "잔디 위에 엎드려 혀를 내민 몰리",
      en: "Molly lying on the grass with her tongue out",
      ja: "芝生に伏せて舌を出すモリー",
    },
  },
  {
    id: "_z6iSIuga2g",
    lang: "ko",
    title: "「너를 만나서」",
    photoAlt: {
      ko: "창가에서 앞발을 내민 몰리",
      en: "Molly reaching out a paw by the window",
      ja: "窓辺で前足を伸ばすモリー",
    },
  },
  {
    id: "gPUI3jhyK1s",
    lang: "ko",
    title: "「너를 만나서 V2」",
    noteKey: "songV2Note",
    photoAlt: {
      ko: "잔디 위에 엎드려 혀를 내민 몰리",
      en: "Molly lying on the grass with her tongue out",
      ja: "芝生に伏せて舌を出すモリー",
    },
  },
  {
    id: "K6W42BmPB9o",
    lang: "ko",
    title: "「언니, 또 만나서 뛰어놀자」",
    photoAlt: {
      ko: "모래 언덕에서 노는 몰리와 쿠키",
      en: "Molly and Cookie playing on a sand mound",
      ja: "砂の丘で遊ぶモリーとクッキー",
    },
  },
  {
    id: "6x9z7r8Z3rg",
    lang: "ko",
    title: "「나 다 컸거든」",
    photoAlt: {
      ko: "야외에서 함께 있는 몰리와 마카",
      en: "Molly and Maca together outdoors",
      ja: "屋外で一緒にいるモリーとマカ",
    },
  },
  {
    id: "UhJ5QflzRa4",
    lang: "ko",
    title: "「몰리와 마카가 만나는 모든 순간」",
    photoAlt: {
      ko: "운동장에 함께 있는 몰리와 마카",
      en: "Molly and Maca together on the playground",
      ja: "運動場で一緒にいるモリーとマカ",
    },
  },
  { id: "5kVGJo50xZY", lang: "en", title: "How'd I Get So Lucky?" },
  { id: "UTU7Z59cuM4", lang: "ja", title: "「おかえり、ただいま」" },
];

export const MENU_PAGES = ["webtoon", "songs", "mv", "stories", "games"];

export const GALLERY = [
  {
    file: sitePath("assets/gallery/gallery_01.jpg"),
    alt: {
      ko: "카펫 위에서 편히 쉬는 몰리",
      en: "Molly relaxing on the carpet",
      ja: "カーペットでのんびり休むモリー",
    },
  },
  {
    file: sitePath("assets/gallery/gallery_02.jpg"),
    alt: {
      ko: "나무 데크에서 활짝 웃는 몰리",
      en: "Molly smiling happily on a wooden deck",
      ja: "ウッドデッキで嬉しそうに笑うモリー",
    },
  },
  {
    file: sitePath("assets/gallery/gallery_03.jpg"),
    alt: {
      ko: "나무 아래 누워 바라보는 몰리",
      en: "Molly lying under a tree, looking toward the camera",
      ja: "木の下でこちらを見つめるモリー",
    },
  },
  {
    file: sitePath("assets/gallery/gallery_04.jpg"),
    alt: {
      ko: "선명한 눈으로 바라보는 몰리",
      en: "Molly looking at the camera with bright, clear eyes",
      ja: "澄んだ瞳でこちらを見つめるモリー",
    },
  },
  {
    file: sitePath("assets/gallery/gallery_05.jpg"),
    alt: {
      ko: "푸른 잔디 위에서 바라보는 몰리",
      en: "Molly standing on the green grass, looking at the camera",
      ja: "緑の草地に立ってこちらを見るモリー",
    },
    caption: {
      ko: "푸른 잔디 위에서 바라보는 몰리",
      en: "Molly standing on the green grass, looking at the camera",
      ja: "緑の草地に立ってこちらを見るモリー",
    },
  },
];

export function songWatchUrl(song) {
  const list = PLAYLIST_IDS[song.lang] || PLAYLIST_IDS.ko;
  return `https://www.youtube.com/watch?v=${song.id}&list=${list}`;
}

export function songThumbUrl(id) {
  return assetUrl(`assets/portal_thumbs/${id}.jpg`);
}

export function playlistImage(lang) {
  return assetUrl(`assets/playlists/${lang}.jpg`);
}

export function allChannelLinks() {
  return [
    { key: "brunch", href: LINKS.brunch },
    { key: "youtubeKo", href: LINKS.youtube.ko },
    { key: "youtubeEn", href: LINKS.youtube.en },
    { key: "youtubeJa", href: LINKS.youtube.ja },
    { key: "songsKo", href: LINKS.songs.ko },
    { key: "songsEn", href: LINKS.songs.en },
    { key: "songsJa", href: LINKS.songs.ja },
    { key: "instagramYoun", href: LINKS.instagram.younMolly },
    { key: "instagramKakao", href: LINKS.instagram.mollyKakao },
    { key: "webtoon", href: LINKS.webtoon },
    { key: "facebook", href: LINKS.facebook },
    { key: "line", href: LINKS.lineStickers },
  ].filter((item) => item.href);
}
