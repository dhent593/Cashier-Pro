import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicCatalogData } from "@/lib/catalog";
import { PublicCatalogView } from "@/components/catalog/public-catalog-view";

export const dynamic = "force-dynamic";

const PACKAGES_SLUG = "paket-bundling";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { store, categories } = await getPublicCatalogData();

  if (slug === PACKAGES_SLUG) {
    const title = `Paket Bundling — ${store.store_name}`;
    const description = `Daftar lengkap paket & bundling spesial terbaru dari ${store.store_name}.`;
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

  if (slug === PACKAGES_SLUG) {
    return (
      <PublicCatalogView
        store={store}
        categories={categories}
        products={products}
        packages={packages}
        packagesOnly
      />
    );
  }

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
