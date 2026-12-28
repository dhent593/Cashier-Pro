import type { Metadata } from "next";
import { getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CatalogManager } from "@/components/catalog/catalog-manager";
import type { CatalogPackage, Category, Product } from "@/types/database";

export const metadata: Metadata = { title: "Katalog" };

export default async function CatalogPage() {
  const ctx = await getAppContext();
  const supabase = await createClient();

  const [prodsRes, catsRes, pkgsRes] = await Promise.all([
    supabase
      .from("products")
      .select("*, categories(id, name, slug)")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase.from("categories").select("*").order("name", { ascending: true }),
    supabase
      .from("catalog_packages")
      .select("*, categories(id, name, slug), catalog_package_items(*)")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false }),
  ]);

  let products = (prodsRes.data ?? []) as Product[];
  let categories = (catsRes.data ?? []) as Category[];
  let migrationPending = Boolean(pkgsRes.error);

  if (prodsRes.error) {
    migrationPending = true;
    const fallback = await supabase
      .from("products")
      .select("*, categories(id, name)")
      .eq("is_active", true)
      .order("name", { ascending: true });
    products = (fallback.data ?? []) as Product[];
  }

  return (
    <CatalogManager
      initialProducts={products}
      categories={categories}
      initialPackages={pkgsRes.error ? [] : ((pkgsRes.data ?? []) as CatalogPackage[])}
      currency={ctx.settings.currency}
      storeName={ctx.settings.store_name}
      role={ctx.profile.role}
      migrationPending={migrationPending}
    />
  );
}
