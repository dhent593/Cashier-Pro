import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { POSClient } from "@/components/pos/pos-client";
import type { Category, Customer, Product, ProductWithStock } from "@/types/database";

export const metadata: Metadata = { title: "POS" };

export default async function POSPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const [{ data: products }, { data: categories }, { data: customers }, { data: stocks }] =
    await Promise.all([
      supabase
        .from("products")
        .select("*, categories(id, name)")
        .eq("is_active", true)
        .order("name", { ascending: true }),
      supabase.from("categories").select("*").order("name", { ascending: true }),
      supabase.from("customers").select("*").order("name", { ascending: true }),
      ctx.activeBranchId
        ? supabase
            .from("branch_stocks")
            .select("product_id, stock, min_stock")
            .eq("branch_id", ctx.activeBranchId)
        : Promise.resolve({
            data: [] as { product_id: string; stock: number; min_stock: number | null }[],
          }),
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
    <POSClient
      products={merged}
      categories={(categories ?? []) as Category[]}
      initialCustomers={(customers ?? []) as Customer[]}
      activeBranchId={ctx.activeBranchId}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      defaultTaxRate={Number(ctx.settings.default_tax_rate) || 0}
    />
  );
}
