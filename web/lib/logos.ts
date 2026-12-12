import { existsSync } from "node:fs";
import { join } from "node:path";

/** The brand's logo, `public/logos/<brandId>.svg`, as a URL; null when the file is not there (show the name instead). */
export const logoFor = (brandId: string) =>
  existsSync(join(process.cwd(), "public/logos", `${brandId}.svg`)) ? `/logos/${brandId}.svg` : null;
