const KEY = "ymOverlay";

export function overlayName() {
  return history.state && typeof history.state === "object" ? history.state[KEY] || "" : "";
}

export function overlayIs(name) {
  return overlayName() === name;
}

export function pushOverlay(name, url) {
  const next = url == null ? location.href : url;
  history.pushState({ ...(history.state && typeof history.state === "object" ? history.state : {}), [KEY]: name }, "", next);
}

export function replaceOverlay(name, url) {
  const next = url == null ? location.href : url;
  history.replaceState({ ...(history.state && typeof history.state === "object" ? history.state : {}), [KEY]: name }, "", next);
}

export function closeOverlay(name) {
  if (!overlayIs(name)) return false;
  history.back();
  return true;
}
