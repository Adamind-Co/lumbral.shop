import { permanentRedirect } from "next/navigation";

export default async function LegacyProductAliasPage({
  params,
}: {
  params: Promise<{ slug: string; productSlug: string }>;
}) {
  const { slug, productSlug } = await params;
  permanentRedirect(`/${slug}/a/${productSlug}`);
}
