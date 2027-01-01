#!/usr/bin/env node
/**
 * Copy the prerendered Yoon! Molly portal into this GitHub Pages mirror.
 *
 *   node scripts/sync-portal.mjs --source /path/to/portal
 *   node scripts/sync-portal.mjs --live https://molly-portal.apps.grok.bot
 *
 * Canonical, hreflang, sitemap, robots, Open Graph, and JSON-LD URLs become
 * https://yoonmolly.com. Root-absolute asset paths become site-relative so the
 * same files work at https://yhy3632.github.io/yoonmolly/ and at the custom domain.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE_URL = "https://yoonmolly.com";
const SOURCE_HOST = "https://molly-portal.apps.grok.bot";
const PAGES_PREFIX = "/yoonmolly";
const KEEP = new Set([".git", ".github", "scripts", "README.md", ".gitignore", "CNAME", ".nojekyll", ".sync-staging"]);

const AUDIO = [
  "01_neoreul_mannaseo.mp3",
  "02_hyeongwan_apeseo.mp3",
  "03_howd_i_get_so_lucky.mp3",
  "04_okaeri_tadaima.mp3",
  "05_na_da_keotgeodeun.mp3",
  "06_unni_tto_mannaseo.mp3",
  "rainbow_bridge_1.mp3",
  "rainbow_bridge_2.mp3",
];

function arg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : "";
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

function rewriteSiteUrls(text) {
  return text.split(SOURCE_HOST).join(SITE_URL);
}

function rewriteHtmlUrls(html) {
  const marker = 'http-equiv="Content-Security-Policy" content="';
  const start = html.indexOf(marker);
  if (start < 0) return rewriteSiteUrls(html);
  const valueStart = start + marker.length;
  const valueEnd = html.indexOf('"', valueStart);
  if (valueEnd < 0) return rewriteSiteUrls(html);
  // The mirror calls the Grok Build API. CSP must keep that origin even though
  // canonical and Open Graph URLs switch to yoonmolly.com.
  return rewriteSiteUrls(html.slice(0, valueStart)) + html.slice(valueStart, valueEnd) + rewriteSiteUrls(html.slice(valueEnd));
}

function stripRoot(url) {
  return url.startsWith("/") && !url.startsWith("//") ? url.slice(1) : url;
}

function rewriteSrcset(value, mapUrl) {
  return value
    .split(",")
    .map((part) => {
      const bits = part.trim().split(/\s+/);
      if (!bits[0]) return "";
      bits[0] = mapUrl(bits[0]);
      return bits.join(" ");
    })
    .filter(Boolean)
    .join(", ");
}

function rewriteRootPaths(html) {
  // Keep hrefs root-absolute so Home stays "/", "/en/", or "/ja/" on yoonmolly.com.
  // Asset src/srcset can stay relative for nested pages.
  return html
    .replace(/\bsrc="\/(?!\/)/g, 'src="')
    .replace(/\bsrc='\/(?!\/)/g, "src='")
    .replace(/\bsrcset="([^"]*)"/g, (_all, value) => `srcset="${rewriteSrcset(value, stripRoot)}"`)
    .replace(/\bsrcset='([^']*)'/g, (_all, value) => `srcset='${rewriteSrcset(value, stripRoot)}'`);
}

function ensureStylesheet(html, prefix) {
  if (html.includes('href="/css/styles.css"') && html.includes('rel="stylesheet"')) return html;
  const href = `${prefix}css/styles.css`;
  if (html.includes(`href="${href}"`) && html.includes('rel="stylesheet"')) return html;
  const tag = `    <link rel="stylesheet" href="/css/styles.css" />\n`;
  if (!html.includes("</head>")) fail("HTML page is missing </head>.");
  return html.replace("</head>", `${tag}  </head>`);
}

function pathPrefix(rel) {
  const depth = rel.split("/").length - 1;
  return depth > 0 ? "../".repeat(depth) : "";
}

function prefixNestedPaths(html, prefix) {
  if (!prefix) return html;
  return html.replace(/\b(href|src|srcset|data-story-base|data-episode-base)="([^"]*)"/g, (all, attr, value) => {
    if (attr === "srcset") {
      const next = rewriteSrcset(value, (url) => {
        if (!url || /^(https?:|mailto:|data:|#|\/)/.test(url) || url.startsWith("../") || url.startsWith(prefix) || url.startsWith("./")) return url;
        return `${prefix}${url}`;
      });
      return `${attr}="${next}"`;
    }
    if (!value || /^(https?:|mailto:|data:|#|\/)/.test(value) || value.startsWith("../") || value.startsWith(prefix)) return all;
    // "./ep01/" is relative to the current page, not the site root.
    if (value === "./" || value.startsWith("./")) return all;
    return `${attr}="${prefix}${value}"`;
  });
}

function patchApp(js) {
  const replacements = [
    [
      `function langPath(lang) {
  return lang === "ko" ? "/" : \`/\${lang}/\`;
}`,
      `function langPath(lang) {
  const path = window.location.pathname.replace(/\\/index\\.html$/, "/");
  const nested = path.endsWith("/en/") || path.endsWith("/ja/") || path.endsWith("/en") || path.endsWith("/ja");
  if (lang === "ko") return nested ? "../" : "./";
  return (nested ? "../" : "") + lang + "/";
}`,
    ],
    [
      `function langFromPath() {
  const path = window.location.pathname.replace(/\\/index\\.html$/, "/");
  if (path === "/en" || path.startsWith("/en/")) return "en";
  if (path === "/ja" || path.startsWith("/ja/")) return "ja";
  return "ko";
}`,
      `function langFromPath() {
  const path = window.location.pathname.replace(/\\/index\\.html$/, "/");
  if (path.endsWith("/en") || path.endsWith("/en/")) return "en";
  if (path.endsWith("/ja") || path.endsWith("/ja/")) return "ja";
  return "ko";
}`,
    ],
    [
      `  if (!url.pathname.startsWith("/assets/portal_thumbs/") && !url.pathname.startsWith("/assets/playlists/")) {
    return src;
  }
  url.searchParams.set("v", ASSET_VERSION);
  return \`\${url.pathname}\${url.search}\`;`,
      `  if (!url.pathname.includes("/assets/portal_thumbs/") && !url.pathname.includes("/assets/playlists/")) {
    return src;
  }
  url.searchParams.set("v", ASSET_VERSION);
  return src.split("?")[0] + url.search;`,
    ],
    [
      `document.querySelectorAll("img[src*='/assets/portal_thumbs/'], img[src*='/assets/playlists/']")`,
      `document.querySelectorAll("img[src*='assets/portal_thumbs/'], img[src*='assets/playlists/']")`,
    ],
    [
      `  const onKoreanHome =
    window.location.pathname === "/" || window.location.pathname === "/index.html";`,
      `  const homePath = window.location.pathname.replace(/\\/index\\.html$/, "/");
  const onKoreanHome = homePath === "/" || homePath === "${PAGES_PREFIX}" || homePath === "${PAGES_PREFIX}/";`,
    ],
  ];

  let next = js;
  for (const [from, to] of replacements) {
    if (!next.includes(from)) fail("Portal app.js changed; update the mirror path patch in scripts/sync-portal.mjs.");
    next = next.replace(from, to);
  }
  return next.replaceAll("new URL(src, window.location.origin)", "new URL(src, window.location.href)");
}

function patchData(js) {
  const helper = `function sitePath(path) {
  const clean = String(path).replace(/^\\//, "");
  const nested = /\\/(?:en|ja)(?:\\/index\\.html)?\\/?$/.test(globalThis.location?.pathname || "");
  return nested ? "../" + clean : clean;
}

`;
  let next = js
    .replaceAll('"/__cursor/assets/', '"assets/')
    .replaceAll('"/__cursor/assets/audio/', '"assets/audio/')
    .replaceAll('"/assets/', '"assets/')
    .replaceAll("`/assets/", "`assets/")
    .replaceAll('"/og.jpg"', '"og.jpg"');
  if (!next.includes("function sitePath(")) next = helper + next;
  next = next
    .replace('ogImage: "og.jpg"', 'ogImage: sitePath("og.jpg")')
    .replace(/heroImage: "(assets\/[^"]+)"/, 'heroImage: sitePath("$1")')
    .replace(/heroMobileImage: "(assets\/[^"]+)"/, 'heroMobileImage: sitePath("$1")')
    .replaceAll('file: "assets/', 'file: sitePath("assets/')
    .replaceAll('.mp3",', '.mp3"),')
    .replaceAll('.jpg",', '.jpg"),');
  if (!next.includes("return `${sitePath(path)}?v=${ASSET_VERSION}`;")) {
    next = next.replace(
      "return `${path}?v=${ASSET_VERSION}`;",
      "return `${sitePath(path)}?v=${ASSET_VERSION}`;",
    );
  }
  if (!next.includes("assetUrl(`assets/portal_thumbs/")) fail("Could not rewrite song thumbnail paths.");
  return next;
}

function clearPublishedFiles() {
  for (const name of readdirSync(ROOT)) {
    if (KEEP.has(name)) continue;
    rmSync(join(ROOT, name), { recursive: true, force: true });
  }
}

function copyTree(from, to) {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

async function download(url, dest) {
  const response = await fetch(url);
  if (!response.ok) fail(`Download failed ${response.status} ${url}`);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, Buffer.from(await response.arrayBuffer()));
}

function collectRefs(text, baseUrl) {
  const refs = new Set();
  const patterns = [
    /(?:href|src|srcset)=["']([^"']+)["']/g,
    /url\(["']?([^"')]+)["']?\)/g,
    /["'](\/(?:assets|css|js)\/[^"']+)["']/g,
    /["'](\/__cursor\/assets\/[^"']+)["']/g,
    /["'](\/(?:og\.jpg|favicon\.ico|apple-touch-icon\.png|robots\.txt|sitemap\.xml|manifest\.webmanifest|sw\.js))["']/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const raws = match[1].split(",").map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
      for (const raw of raws) {
        if (!raw || raw.startsWith("http") || raw.startsWith("data:") || raw.startsWith("#") || raw.startsWith("mailto:")) continue;
        const path = new URL(raw, baseUrl).pathname;
        if (path.endsWith("/") && !/^\/(?:(?:en|ja)\/)?(?:stories|songs|mv|webtoon|games|rainbow-bridge|links)?\/?$/.test(path) && !/^\/(?:(?:en|ja)\/)?rainbow-bridge\/admin\/$/.test(path) && !/^\/stories\/[^/]+\/$/.test(path) && !/^\/(?:en|ja)\/stories\/[^/]+\/$/.test(path) && !/^\/(?:(?:en|ja)\/)?webtoon\/[^/]+\/$/.test(path)) continue;
        refs.add(path);
      }
    }
  }
  return refs;
}

async function fetchLive(liveUrl, staging) {
  const origin = liveUrl.replace(/\/$/, "");
  const queue = ["/", "/en/", "/ja/", "/links/", "/en/links/", "/ja/links/", "/stories/", "/en/stories/", "/ja/stories/", "/songs/", "/en/songs/", "/ja/songs/", "/mv/", "/en/mv/", "/ja/mv/", "/webtoon/", "/en/webtoon/", "/ja/webtoon/", "/games/", "/en/games/", "/ja/games/", "/rainbow-bridge/", "/en/rainbow-bridge/", "/ja/rainbow-bridge/", "/rainbow-bridge/admin/", "/robots.txt", "/sitemap.xml", "/og.jpg", "/favicon.ico", "/apple-touch-icon.png", "/manifest.webmanifest", "/en/manifest.webmanifest", "/ja/manifest.webmanifest", "/sw.js", "/css/styles.css", "/data/webtoon.json", "/assets/fonts/Pretendard-subset.woff2", "/assets/fonts/NotoSansJP-subset.woff2", "/assets/icons/molly-face-192.png", "/assets/icons/molly-face-512.png", "/assets/icons/molly-face-192-maskable.png", "/assets/icons/molly-face-512-maskable.png", "/js/site.js", "/js/app.js", "/js/analytics.js", "/js/data.js", "/js/i18n.js", "/js/player.js", "/js/paths.js", "/js/install.js", "/js/overlay-history.js", "/js/stories-page.js", "/js/webtoon-page.js", "/js/songs-page.js", "/js/synced-lyrics.js", "/js/mv-page.js", "/js/rainbow-page.js", "/js/rainbow-admin.js", "/js/comments-page.js", "/js/games-page.js", "/data/lyrics/01.json", "/data/lyrics/02.json", "/data/lyrics/03.json", "/data/lyrics/04.json", "/data/lyrics/05.json", "/data/lyrics/06.json", "/data/lyrics/rb1.json", "/data/lyrics/rb2.json"];
  const seen = new Set();
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    const destPath = path.endsWith("/") ? `${path}index.html` : path;
    const dest = join(staging, destPath.replace(/^\//, ""));
    await download(origin + path, dest);
    if (/\.(html|css|js|txt|xml)$/.test(dest) || path.endsWith("/")) {
      const text = readFileSync(dest, "utf8");
      for (const ref of collectRefs(text, origin + path)) {
        if (!seen.has(ref)) queue.push(ref);
      }
    }
  }
  for (const file of AUDIO) {
    await download(`${origin}/__cursor/assets/audio/${file}`, join(staging, "assets/audio", file));
  }
  const manifest = JSON.parse(readFileSync(join(staging, "data/webtoon.json"), "utf8"));
  const webtoonFiles = new Set();
  for (const episode of manifest.episodes || []) {
    webtoonFiles.add(episode.thumbnail);
    for (const lang of ["ko", "en", "ja"]) {
      for (const panel of episode.panels?.[lang] || []) webtoonFiles.add(panel);
    }
  }
  for (const src of webtoonFiles) {
    const path = String(src).replace(/^\/?__cursor\/assets\//, "").replace(/^assets\//, "");
    await download(`${origin}/__cursor/assets/${path}`, join(staging, "assets", path));
  }
}

function publishFromStaging(staging) {
  clearPublishedFiles();
  for (const file of walk(staging)) {
    const rel = relative(staging, file);
    if (rel === "__cursor" || rel.startsWith("__cursor/")) continue;
    const dest = join(ROOT, rel);
    mkdirSync(dirname(dest), { recursive: true });
    if (rel.endsWith(".html")) {
      let html = readFileSync(file, "utf8");
      html = rewriteHtmlUrls(html);
      html = rewriteRootPaths(html);
      const prefix = pathPrefix(rel);
      html = prefixNestedPaths(html, prefix);
      html = html.replaceAll("__cursor/assets/", "assets/");
      html = ensureStylesheet(html, prefix);
      writeFileSync(dest, html);
    } else if (rel === "js/app.js") {
      writeFileSync(dest, patchApp(readFileSync(file, "utf8")));
    } else if (rel === "js/data.js") {
      writeFileSync(dest, patchData(readFileSync(file, "utf8")));
    } else if (rel === "robots.txt" || rel === "sitemap.xml" || rel === "rss.xml" || rel === "en/rss.xml" || rel === "ja/rss.xml") {
      writeFileSync(dest, rewriteSiteUrls(readFileSync(file, "utf8")));
    } else if (/\.(json|js|css|html)$/.test(rel)) {
      writeFileSync(dest, readFileSync(file, "utf8").replaceAll("/__cursor/assets/", "assets/").replaceAll("__cursor/assets/", "assets/"));
    } else {
      cpSync(file, dest);
    }
  }
  writeFileSync(join(ROOT, "CNAME"), "yoonmolly.com\n");
  writeFileSync(join(ROOT, ".nojekyll"), "");
}

function assertMirror() {
  const required = [
    "index.html",
    "en/index.html",
    "ja/index.html",
    "sitemap.xml",
    "rss.xml",
    "robots.txt",
    "og.jpg",
    "css/styles.css",
    "js/analytics.js",
    "js/site.js",
    "js/install.js",
    "sw.js",
    "manifest.webmanifest",
    "en/manifest.webmanifest",
    "ja/manifest.webmanifest",
    "assets/icons/molly-face-192.png",
    "assets/icons/molly-face-512.png",
    "assets/icons/molly-face-192-maskable.png",
    "assets/icons/molly-face-512-maskable.png",
    "js/overlay-history.js",
    "stories/index.html",
    "en/stories/index.html",
    "ja/stories/index.html",
    "songs/index.html",
    "mv/index.html",
    "webtoon/index.html",
    "games/index.html",
    "rainbow-bridge/index.html",
    "rainbow-bridge/admin/index.html",
    "links/index.html",
    "en/links/index.html",
    "ja/links/index.html",
    "assets/hero/molly-hero-720.jpg",
    "assets/hero/molly-hero-1080.jpg",
    "assets/hero/molly-hero-1440.jpg",
    "assets/hero/molly-hero-720.webp",
    "assets/hero/molly-hero-1080.webp",
    "assets/hero/molly-hero-1440.webp",
    "assets/hero/molly-hero-720.avif",
    "assets/hero/molly-hero-1080.avif",
    "assets/hero/molly-hero-1440.avif",
    "js/rainbow-page.js",
    "js/rainbow-admin.js",
    "js/comments-page.js",
    "js/games-page.js",
    "js/synced-lyrics.js",
    "data/lyrics/01.json",
    "data/lyrics/02.json",
    "data/lyrics/03.json",
    "data/lyrics/04.json",
    "data/lyrics/05.json",
    "data/lyrics/06.json",
    "data/lyrics/rb1.json",
    "data/lyrics/rb2.json",
    "data/webtoon.json",
    "webtoon/ep01/index.html",
    "assets/webtoon/ep01/thumb.webp",
    "assets/stories/25/cover.jpg",
    "assets/fonts/Pretendard-subset.woff2",
    "assets/fonts/NotoSansJP-subset.woff2",
    "CNAME",
    ".nojekyll",
  ];
  for (const file of required) {
    if (!existsSync(join(ROOT, file))) fail(`Mirror is missing ${file}`);
  }
  for (const file of AUDIO) {
    if (!existsSync(join(ROOT, "assets/audio", file))) fail(`Mirror is missing assets/audio/${file}`);
  }
  const pages = [
    "index.html",
    "en/index.html",
    "ja/index.html",
    "stories/index.html",
    "en/stories/index.html",
    "songs/index.html",
    "mv/index.html",
    "webtoon/index.html",
    "games/index.html",
    "rainbow-bridge/index.html",
    "links/index.html",
    "en/links/index.html",
    "ja/links/index.html",
  ].map((file) => readFileSync(join(ROOT, file), "utf8"));
  for (const html of pages) {
    const withoutCsp = html.replace(/<meta http-equiv="Content-Security-Policy" content="[^"]*" \/>/, "");
    if (withoutCsp.includes(SOURCE_HOST)) fail("A mirrored page still points at the Grok Build host.");
    if (!html.includes(`connect-src 'self' ${SOURCE_HOST}`) || !html.includes(`img-src 'self' data: blob: ${SOURCE_HOST}`)) {
      fail("A mirrored page CSP does not allow the letter and comment API.");
    }
    if (html.includes("noindex")) fail("A mirrored page contains noindex.");
    if (!html.includes('content="index,follow"')) fail("A mirrored page is missing index,follow.");
    if (
      !html.includes("https://www.googletagmanager.com/gtag/js?id=G-Q2N3G3F36R") ||
      !html.includes("gtag('config', 'G-Q2N3G3F36R')") ||
      !html.includes("location.hostname === 'yoonmolly.com'")
    ) {
      fail("A mirrored page is missing the Google Analytics tag.");
    }
    if (!html.includes(`${SITE_URL}`)) fail("A mirrored page is missing the yoonmolly.com canonical host.");
    if (!html.includes('<meta name="naver-site-verification" content="aa64dc50ea662d3cfcf9b19bd6938a2123dafd70" />')) {
      fail("A mirrored page is missing the Naver site verification tag.");
    }
    if (html.includes('src="/') || html.includes('srcset="/') || html.includes("<base ")) {
      fail("A mirrored page still uses a root-absolute asset path.");
    }
    if (html.includes('data-nav="home"') && !html.includes('href="/" data-nav="home"') && !html.includes('href="/en/" data-nav="home"') && !html.includes('href="/ja/" data-nav="home"')) {
      fail("A mirrored page home link is not a language home URL.");
    }
    if (html.includes('href="./" data-nav="home"') || html.includes('class="brand" href="./"')) {
      fail("A mirrored page home link still points at the current page.");
    }
    if (!html.includes("bottom-more") || !html.includes("data-install-open")) {
      fail("A mirrored page is missing the mobile bottom nav or install item.");
    }
  }
  const korean = readFileSync(join(ROOT, "index.html"), "utf8");
  const english = readFileSync(join(ROOT, "en/index.html"), "utf8");
  const japanese = readFileSync(join(ROOT, "ja/index.html"), "utf8");
  if (!korean.includes('<link rel="stylesheet" href="/css/styles.css" />')) {
    fail("Korean page is missing the stylesheet link.");
  }
  if (!english.includes('<link rel="stylesheet" href="/css/styles.css" />')) {
    fail("English page is missing the stylesheet link.");
  }
  if (!japanese.includes('<link rel="stylesheet" href="/css/styles.css" />')) {
    fail("Japanese page is missing the stylesheet link.");
  }
  if (!korean.includes('href="/" data-nav="home"') || !english.includes('href="/en/" data-nav="home"') || !japanese.includes('href="/ja/" data-nav="home"')) {
    fail("A language home link was rewritten away from its root-absolute URL.");
  }
  if (!english.includes('src="../js/site.js"') || !english.includes("molly-hero-1440.jpg")) {
    fail("English page paths are not relative to the site root.");
  }
  if (!korean.includes('<meta name="naver-site-verification" content="aa64dc50ea662d3cfcf9b19bd6938a2123dafd70" />')) {
    fail("Korean home page is missing the Naver site verification tag.");
  }
  const story = readFileSync(join(ROOT, "stories/index.html"), "utf8");
  if (!story.includes('href="/css/styles.css"')) fail("Stories index is missing the stylesheet.");
  if (!story.includes('href="/" data-nav="home"')) fail("Stories index home link is not /.");
  const englishStories = readFileSync(join(ROOT, "en/stories/index.html"), "utf8");
  if (!englishStories.includes('href="/css/styles.css"')) fail("English stories index is missing the stylesheet.");
  if (!englishStories.includes('href="/en/" data-nav="home"')) fail("English stories index home link is not /en/.");
  const data = readFileSync(join(ROOT, "js/data.js"), "utf8");
  if (data.includes("`/assets/") || data.includes('"/assets/') || data.includes("/__cursor/")) {
    fail("Mirrored data.js still uses a host-root asset path.");
  }
  if (!data.includes('heroImage: sitePath("assets/hero/molly-hero-1440.jpg")')) {
    fail("Mirrored data.js hero paths were not rewritten.");
  }
  const webtoon = readFileSync(join(ROOT, "data/webtoon.json"), "utf8");
  if (webtoon.includes("/__cursor/") || webtoon.includes('"/assets/')) {
    fail("Mirrored webtoon manifest still uses a host-root asset path.");
  }
  const sitemap = readFileSync(join(ROOT, "sitemap.xml"), "utf8");
  const robots = readFileSync(join(ROOT, "robots.txt"), "utf8");
  if (!sitemap.includes(`${SITE_URL}/`) || sitemap.includes(SOURCE_HOST)) fail("sitemap.xml was not switched to yoonmolly.com.");
  if (!robots.includes(`${SITE_URL}/sitemap.xml`) || robots.includes("noindex")) fail("robots.txt was not switched to yoonmolly.com.");
  if (readFileSync(join(ROOT, "CNAME"), "utf8").trim() !== "yoonmolly.com") fail("CNAME must be yoonmolly.com.");
}

const source = arg("--source");
const live = arg("--live");
if (!source && !live) fail("Pass --source <portal-dir> or --live <portal-url>.");

const staging = join(ROOT, ".sync-staging");
rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });

if (source) {
  const publicDir = existsSync(join(source, "public", "index.html")) ? join(source, "public") : source;
  if (!existsSync(join(publicDir, "index.html"))) fail(`No prerendered index.html in ${source}`);
  for (const name of readdirSync(publicDir)) {
    cpSync(join(publicDir, name), join(staging, name), { recursive: true });
  }
  const audioDir = join(source, "__cursor/assets/audio");
  if (!existsSync(audioDir)) fail(`Song files are missing from ${audioDir}`);
  copyTree(audioDir, join(staging, "assets/audio"));
  const webtoonDir = join(source, "__cursor/assets/webtoon");
  if (!existsSync(webtoonDir)) fail(`Webtoon files are missing from ${webtoonDir}`);
  copyTree(webtoonDir, join(staging, "assets/webtoon"));
  const storiesDir = join(source, "__cursor/assets/stories");
  if (!existsSync(storiesDir)) fail(`Story photos are missing from ${storiesDir}`);
  copyTree(storiesDir, join(staging, "assets/stories"));
} else {
  await fetchLive(live, staging);
}

publishFromStaging(staging);
rmSync(staging, { recursive: true, force: true });
assertMirror();
console.log(`Mirrored portal to ${SITE_URL}`);
