/** Resolve site paths from the stylesheet href so nested and mirrored pages both work. */
export function siteBase() {
  const href = document.querySelector('link[rel="stylesheet"]')?.getAttribute("href") || "/css/styles.css";
  return href.replace(/css\/styles\.css(?:\?.*)?$/, "");
}

export function fromRoot(path) {
  const clean = String(path || "").replace(/^\//, "");
  const base = siteBase();
  if (!clean) return base || "./";
  if (base.startsWith("/") || base === "") return `${base}${clean}`;
  return `${base}${clean}`;
}

export function pageHref(lang, page = "") {
  const section = page ? `${page.replace(/^\/|\/$/g, "")}/` : "";
  if (lang === "ko") return fromRoot(section);
  return fromRoot(`${lang}/${section}`);
}

export function langFromPath(pathname = window.location.pathname) {
  const path = pathname.replace(/\/index\.html$/, "/");
  if (path.includes("/en/") || path.endsWith("/en")) return "en";
  if (path.includes("/ja/") || path.endsWith("/ja")) return "ja";
  return "ko";
}

export function sectionFromPath(pathname = window.location.pathname) {
  const path = pathname.replace(/\/index\.html$/, "/");
  const match = path.match(/\/(webtoon|songs|mv|stories|games|rainbow-bridge|links)(?:\/|$)/);
  return match ? match[1] : "";
}
