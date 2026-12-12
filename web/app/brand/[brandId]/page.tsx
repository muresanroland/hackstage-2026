export const dynamic = "force-dynamic";

export default async function BrandPage({
  params,
}: PageProps<"/brand/[brandId]">) {
  const { brandId } = await params;
  return <h1>Brand dashboard: {brandId}</h1>;
}
