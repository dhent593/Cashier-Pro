import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCatalogData } from "@/lib/catalog";
import { PublicCatalogView } from "@/components/catalog/public-catalog-view";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { store, categories } = await getPublicCatalogData();
  const cat = categories.find((c) => c.slug === slug);
  if (!cat) return { title: "Katalog Tidak Ditemukan" };
  const title = `Katalog ${cat.name} — ${store.store_name}`;
  const description = `Daftar harga & paket terbaru untuk kategori ${cat.name} di ${store.store_name}.`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: ["/logo-in-tech.png"],
    },
  };
}

export default async function PublicCategoryCatalogPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { store, categories, products, packages } = await getPublicCatalogData();
  const activeCategory = categories.find((c) => c.slug === slug);

  if (!activeCategory) notFound();

  return (
    <PublicCatalogView
      store={store}
      categories={categories}
      products={products}
      packages={packages}
      activeCategory={activeCategory}
    />
  );
}
