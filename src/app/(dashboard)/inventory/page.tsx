import type { Metadata } from "next";
import { getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { InventoryClient } from "@/components/inventory/inventory-client";
import type { Category, Product, ProductWithStock } from "@/types/database";

export const metadata: Metadata = { title: "Manajemen Barang" };

export default async function InventoryPage() {
  const ctx = await getAppContext();
  const supabase = await createClient();

  const [{ data: products }, { data: categories }, { data: stocks }] = await Promise.all([
    supabase
      .from("products")
      .select("*, categories(id, name)")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase.from("categories").select("*").order("name", { ascending: true }),
    ctx.activeBranchId
      ? supabase
          .from("branch_stocks")
          .select("product_id, stock, min_stock")
          .eq("branch_id", ctx.activeBranchId)
      : Promise.resolve({ data: [] as { product_id: string; stock: number; min_stock: number | null }[] }),
  ]);

  const stockMap = new Map<string, { stock: number; min_stock: number | null }>();
  for (const s of stocks ?? []) {
    stockMap.set(s.product_id, { stock: s.stock, min_stock: s.min_stock });
  }

  const merged: ProductWithStock[] = ((products ?? []) as Product[]).map((p) => {
    const st = stockMap.get(p.id);
    return {
      ...p,
      stock: st?.stock ?? 0,
      branch_min_stock: st?.min_stock ?? p.min_stock,
    };
  });

  return (
    <InventoryClient
      initialProducts={merged}
      categories={(categories ?? []) as Category[]}
      activeBranchId={ctx.activeBranchId}
      activeBranchName={ctx.activeBranch?.name ?? "Semua Cabang"}
      currency={ctx.settings.currency}
      role={ctx.profile.role}
    />
  );
}
