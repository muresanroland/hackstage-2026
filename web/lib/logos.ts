import { existsSync } from "node:fs";
import { join } from "node:path";

/** The brand's logo as a URL: `public/logos/<brandId>.svg`, else `.png`; null when neither is there (show the name instead). */
export function logoFor(brandId: string) {
  for (const ext of ["svg", "png"]) {
    if (existsSync(join(process.cwd(), "public/logos", `${brandId}.${ext}`))) return `/logos/${brandId}.${ext}`;
  }
  return null;
}
