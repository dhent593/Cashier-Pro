import type { Metadata } from "next";
import { getPublicCatalogData } from "@/lib/catalog";
import { PublicCatalogView } from "@/components/catalog/public-catalog-view";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { store } = await getPublicCatalogData();
  const title = `Katalog & Pricelist ${store.store_name}`;
  const description = `Daftar harga terbaru, katalog produk, dan paket bundling ${store.store_name}.`;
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

export default async function PublicCatalogPage() {
  const { store, categories, products, packages } = await getPublicCatalogData();

  return (
    <PublicCatalogView
      store={store}
      categories={categories}
      products={products}
      packages={packages}
    />
  );
}
