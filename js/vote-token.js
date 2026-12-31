const TOKEN_KEY = "yoon-molly-vote-token";

function apiBase() {
  const host = location.hostname;
  if (host === "yoonmolly.com" || host === "www.yoonmolly.com") return "https://molly-portal.apps.grok.bot";
  return "";
}

export async function voteToken() {
  try {
    const saved = localStorage.getItem(TOKEN_KEY) || "";
    if (saved) return saved;
  } catch {
    /* private mode */
  }
  const response = await fetch(`${apiBase()}/api/vote-token`, { cache: "no-store" });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.token) throw new Error("token failed");
  try {
    localStorage.setItem(TOKEN_KEY, data.token);
  } catch {
    /* private mode */
  }
  return data.token;
}
