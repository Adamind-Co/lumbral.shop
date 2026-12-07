import { redirect } from "next/navigation";

export default async function LegacyCatalogoItemRedirect({
  params,
}: {
  params: Promise<{ itemId: string }>;
}) {
  const { itemId } = await params;
  redirect(`/dashboard/catalogo/${itemId}`);
}
