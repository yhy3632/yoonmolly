# Yoon! Molly portal mirror

Static mirror of the Yoon! Molly portal for `https://yoonmolly.com`.

The Grok Build app at `https://molly-portal.apps.grok.bot` stays the working portal. This repository republishes those prerendered pages so Google and Naver can index them. Pages here use `index,follow` and do not send `X-Robots-Tag: noindex`.

## URLs

- Korean: `https://yoonmolly.com/`
- English: `https://yoonmolly.com/en/`
- Japanese: `https://yoonmolly.com/ja/`
- Until the custom domain is connected: `https://yhy3632.github.io/yoonmolly/`

Canonical, hreflang, sitemap, robots, Open Graph, and JSON-LD URLs point at `https://yoonmolly.com`. Each language page links `css/styles.css`, and the sync copies that stylesheet plus the font files it loads. The Google Analytics tag `G-Q2N3G3F36R` is kept on each page and sends data only on `yoonmolly.com` and `www.yoonmolly.com`.

## Sync a later portal update

From a checkout of the portal source:

```bash
node scripts/sync-portal.mjs --source /path/to/portal
git add -A
git commit -m "Sync portal mirror"
git push
```

Or run the **Sync portal mirror** workflow in GitHub Actions. It downloads the current public portal, rewrites the URLs, and commits the result to `main`. GitHub Pages then republishes the site.

## Custom domain

`CNAME` contains `yoonmolly.com`. After the domain is registered, point DNS at GitHub Pages and save `yoonmolly.com` under Settings → Pages → Custom domain. Enforce HTTPS after GitHub finishes issuing the certificate.
