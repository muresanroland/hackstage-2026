/**
 * The files in `public/logos` (the test checks this list against the folder). A fixed list, not a file-system check:
 * reading `public/` at run time makes Next's output tracing copy those files into `.next/standalone/public`, and the
 * App Hosting adapter then skips copying the real `public/`, so every other public file 404s (hackstage-2026-ek3.32).
 */
export const LOGOS = ["bt.svg", "coca-cola.svg", "emag.svg", "lidl.svg", "red-bull.svg", "ursus.png"];

/** The brand's logo as a URL: `/logos/<brandId>.svg`, else `.png`; null when neither is there (show the name instead). */
export function logoFor(brandId: string) {
  const file = [`${brandId}.svg`, `${brandId}.png`].find((f) => LOGOS.includes(f));
  return file ? `/logos/${file}` : null;
}
