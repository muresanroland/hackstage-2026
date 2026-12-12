import { TIERS, type Brand, type Statuette } from "@/contract/types";
import { db, stored } from "@/lib/routes";
import { OrganiserDashboard } from "./organiser-dashboard";

export const dynamic = "force-dynamic";

export default async function OrganiserPage() {
  const [brands, statuettes] = await Promise.all([
    db().collection("brands").withConverter(stored<Brand>()).get(),
    db().collection("statuettes").withConverter(stored<Statuette>()).get(),
  ]);

  return (
    <OrganiserDashboard
      brands={brands.docs.map((doc) => ({ id: doc.id, name: doc.data().name }))}
      statuettes={statuettes.docs.map((doc) => {
        const { name, brandId, position, challenges } = doc.data();
        const kinds = TIERS.filter((tier) => challenges[tier].released).map((tier) => challenges[tier].kind);
        return { id: doc.id, name, brandId, position, released: kinds.length, kinds };
      })}
    />
  );
}
