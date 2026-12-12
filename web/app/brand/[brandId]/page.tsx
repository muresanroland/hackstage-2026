import { existsSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { TIERS, type Brand, type Statuette } from "@/contract/types";
import { db, isId, stored } from "@/lib/routes";
import { BrandDashboard } from "./brand-dashboard";

export const dynamic = "force-dynamic";

export default async function BrandPage({
  params,
}: PageProps<"/brand/[brandId]">) {
  const { brandId } = await params;
  if (!isId(brandId)) notFound();
  const brand = (await db().doc(`brands/${brandId}`).withConverter(stored<Brand>()).get()).data();
  if (!brand) notFound();
  const statuettes = await db()
    .collection("statuettes")
    .where("brandId", "==", brandId)
    .withConverter(stored<Statuette>())
    .get();
  const logo = existsSync(join(process.cwd(), "public/logos", `${brandId}.svg`)) ? `/logos/${brandId}.svg` : null;

  return (
    <BrandDashboard
      brandId={brandId}
      name={brand.name}
      logo={logo}
      statuettes={statuettes.docs.map((doc) => {
        const { name, position, challenges } = doc.data();
        return { id: doc.id, name, position, released: TIERS.filter((tier) => challenges[tier].released).length };
      })}
    />
  );
}
