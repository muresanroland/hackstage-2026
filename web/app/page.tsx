import Image from "next/image";
import Link from "next/link";
import type { Brand } from "@/contract/types";
import { logoFor } from "@/lib/logos";
import { db, stored } from "@/lib/routes";

export const dynamic = "force-dynamic";

/** The way in: the festival's own dashboard, then one card per brand in Firestore. */
export default async function HomePage() {
  const brands = (await db().collection("brands").withConverter(stored<Brand>()).get()).docs
    .map((doc) => ({ id: doc.id, name: doc.data().name }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="top">
        <h1>
          Nibiru Hunt<small>Dashboards</small>
        </h1>
      </div>
      <main className="page">
        <Link href="/organiser" className="card hunt">
          <b>Nibiru Hunt</b>
          <span>The whole festival: every brand, every statuette</span>
        </Link>
        <h2>Brands</h2>
        <ul className="brands">
          {brands.map(({ id, name }) => {
            const logo = logoFor(id);
            return (
              <li key={id}>
                <Link href={`/brand/${id}`} className="card">
                  {logo ? <Image src={logo} alt={name} width={160} height={64} unoptimized /> : name}
                </Link>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
