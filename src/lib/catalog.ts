import "server-only";
import { createAdminClient, isAdminKeyConfigured } from "@/lib/supabase/admin";
import { STORE_WA_NUMBER } from "@/lib/branding";
import type { CurrencySymbol } from "@/types/database";

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
}

export interface PublicProduct {
  id: string;
  sku: string;
  name: string;
  unit: string;
  selling_price: number;
  hide_price: boolean;
  image_url: string | null;
  catalog_description: string;
  category_id: string | null;
  category_name: string;
  category_slug: string;
  in_stock: boolean;
}

export interface PublicPackageItem {
  id: string;
  item_name: string;
  qty: number;
  unit: string;
  note: string;
}

export interface PublicPackage {
  id: string;
  slug: string;
  name: string;
  badge: string;
  description: string;
  image_url: string | null;
  compare_price: number;
  package_price: number;
  hide_price: boolean;
  category_id: string | null;
  category_name: string;
  category_slug: string;
  items: PublicPackageItem[];
}

export interface PublicStoreInfo {
  store_name: string;
  currency: CurrencySymbol;
  phone: string;
  address: string;
}

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const FALLBACK_STORE: PublicStoreInfo = {
  store_name: "In-Tech",
  currency: "Rp",
  phone: STORE_WA_NUMBER,
  address: "",
};

/**
 * Loader katalog publik (server-only).
 * STRICT: TIDAK PERNAH mengambil atau mengembalikan cost_price, profit,
 * jumlah stok angka gudang, vendor, pelanggan, maupun data internal lainnya.
 */
export async function getPublicCatalogData(): Promise<{
  store: PublicStoreInfo;
  categories: PublicCategory[];
  products: PublicProduct[];
  packages: PublicPackage[];
}> {
  if (!isAdminKeyConfigured()) {
    return { store: FALLBACK_STORE, categories: [], products: [], packages: [] };
  }

  const admin = createAdminClient();

  const [settingsRes, branchRes, catsRes, prodsRes, stocksRes, pkgsRes] =
    await Promise.all([
      admin
        .from("store_settings")
        .select("store_name, currency")
        .eq("id", 1)
        .maybeSingle(),
      admin
        .from("branches")
        .select("phone, address")
        .eq("is_active", true)
        .order("code", { ascending: true })
        .limit(1)
        .maybeSingle(),
      admin
        .from("categories")
        .select("id, name, slug")
        .order("name", { ascending: true }),
      admin
        .from("products")
        .select(
          "id, sku, name, unit, selling_price, hide_price, image_url, catalog_description, show_in_catalog, category_id"
        )
        .eq("is_active", true)
        .order("name", { ascending: true }),
      admin.from("branch_stocks").select("product_id, stock"),
      admin
        .from("catalog_packages")
        .select(
          "id, slug, category_id, name, badge, description, image_url, compare_price, package_price, hide_price, sort_order, catalog_package_items(id, item_name, qty, unit, note, sort_order)"
        )
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
    ]);

  const store: PublicStoreInfo = {
    store_name: settingsRes.data?.store_name ?? FALLBACK_STORE.store_name,
    currency: (settingsRes.data?.currency as CurrencySymbol) ?? "Rp",
    phone: STORE_WA_NUMBER,
    address: branchRes.data?.address ?? "",
  };

  // Fallback jika kolom slug pada categories belum dimigrasi
  const rawCats = catsRes.error
    ? (
        (
          await admin
            .from("categories")
            .select("id, name")
            .order("name", { ascending: true })
        ).data ?? []
      ).map((c) => ({ id: c.id, name: c.name, slug: slugifyText(c.name) }))
    : (catsRes.data ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug || slugifyText(c.name),
      }));

  const catMap = new Map<string, PublicCategory>();
  for (const c of rawCats) catMap.set(c.id, c);

  // Agregasi ketersediaan (boolean Tersedia/Habis — angka stok gudang tidak diekspos!)
  const stockSumMap = new Map<string, number>();
  for (const s of stocksRes.data ?? []) {
    stockSumMap.set(s.product_id, (stockSumMap.get(s.product_id) ?? 0) + (Number(s.stock) || 0));
  }

  // Fallback jika kolom baru 0008 belum dimigrasi
  let rawProds = prodsRes.data ?? [];
  if (prodsRes.error) {
    const fallback = await admin
      .from("products")
      .select("id, sku, name, unit, selling_price, image_url, category_id")
      .eq("is_active", true)
      .order("name", { ascending: true });
    rawProds = (fallback.data ?? []).map((p) => ({
      ...p,
      hide_price: false,
      catalog_description: "",
      show_in_catalog: true,
    }));
  }

  const products: PublicProduct[] = rawProds
    .filter((p) => p.show_in_catalog !== false)
    .map((p) => {
      const cat = p.category_id ? catMap.get(p.category_id) : undefined;
      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        unit: p.unit || "pcs",
        selling_price: Number(p.selling_price) || 0,
        hide_price: Boolean(p.hide_price),
        image_url: p.image_url ?? null,
        catalog_description: p.catalog_description ?? "",
        category_id: p.category_id ?? null,
        category_name: cat?.name ?? "Umum",
        category_slug: cat?.slug ?? "umum",
        in_stock: (stockSumMap.get(p.id) ?? 0) > 0,
      };
    });

  const packages: PublicPackage[] = pkgsRes.error
    ? []
    : (pkgsRes.data ?? []).map((pk) => {
        const cat = pk.category_id ? catMap.get(pk.category_id) : undefined;
        const rawItems = (pk.catalog_package_items ?? []) as Array<
          PublicPackageItem & { sort_order: number }
        >;
        rawItems.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        return {
          id: pk.id,
          slug: pk.slug,
          name: pk.name,
          badge: pk.badge ?? "",
          description: pk.description ?? "",
          image_url: pk.image_url ?? null,
          compare_price: Number(pk.compare_price) || 0,
          package_price: Number(pk.package_price) || 0,
          hide_price: Boolean(pk.hide_price),
          category_id: pk.category_id ?? null,
          category_name: cat?.name ?? "Paket Spesial",
          category_slug: cat?.slug ?? "paket",
          items: rawItems.map((it) => ({
            id: it.id,
            item_name: it.item_name,
            qty: Number(it.qty) || 1,
            unit: it.unit || "pcs",
            note: it.note ?? "",
          })),
        };
      });

  // Hanya tampilkan kategori yang punya minimal 1 produk atau 1 paket
  const usedCatIds = new Set<string>();
  for (const p of products) if (p.category_id) usedCatIds.add(p.category_id);
  for (const pk of packages) if (pk.category_id) usedCatIds.add(pk.category_id);
  const activeCategories = rawCats.filter((c) => usedCatIds.has(c.id));

  return {
    store,
    categories: activeCategories,
    products,
    packages,
  };
}
