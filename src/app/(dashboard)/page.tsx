import type { Metadata } from "next";
import { getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await getAppContext();
  const supabase = await createClient();

  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000).toISOString();
  const canSeeSales = ["owner", "admin", "kasir"].includes(ctx.profile.role);

  const [ordersRes, stocksRes] = await Promise.all([
    canSeeSales && ctx.activeBranchId
      ? supabase
          .from("sales_orders")
          .select("id, created_at, grand_total, total_profit")
          .eq("branch_id", ctx.activeBranchId)
          .eq("status", "completed")
          .gte("created_at", ninetyDaysAgo)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] as { id: string; created_at: string; grand_total: number; total_profit: number }[] }),
    ctx.activeBranchId
      ? supabase
          .from("branch_stocks")
          .select("stock, min_stock, products!inner(id, sku, name, min_stock, is_active)")
          .eq("branch_id", ctx.activeBranchId)
      : Promise.resolve({ data: [] as unknown[] }),
  ]);

  const orders = ordersRes.data ?? [];

  // Top 5 products from completed orders in this branch
  let topProducts: { name: string; qty: number }[] = [];
  if (canSeeSales && orders.length > 0) {
    const orderIds = orders.map((o) => o.id);
    const { data: items } = await supabase
      .from("sales_order_items")
      .select("product_name_snapshot, qty")
      .in("order_id", orderIds);

    const map = new Map<string, number>();
    for (const it of items ?? []) {
      map.set(
        it.product_name_snapshot,
        (map.get(it.product_name_snapshot) ?? 0) + (Number(it.qty) || 0)
      );
    }
    topProducts = Array.from(map.entries())
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);
  }

  // Low stock rows
  const lowStocks: { id: string; sku: string; name: string; stock: number; min_stock: number }[] = [];
  for (const row of (stocksRes.data ?? []) as Array<{
    stock: number;
    min_stock: number | null;
    products: { id: string; sku: string; name: string; min_stock: number; is_active: boolean };
  }>) {
    const p = row.products;
    if (!p || !p.is_active) continue;
    const minVal = row.min_stock ?? p.min_stock;
    if (row.stock <= minVal) {
      lowStocks.push({
        id: p.id,
        sku: p.sku,
        name: p.name,
        stock: row.stock,
        min_stock: minVal,
      });
    }
  }
  lowStocks.sort((a, b) => a.stock - b.stock);

  return (
    <DashboardClient
      orders={orders}
      topProducts={topProducts}
      lowStocks={lowStocks}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      role={ctx.profile.role}
    />
  );
}
