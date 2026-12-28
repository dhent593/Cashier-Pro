import type { Metadata } from "next";
import { getAppContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/dashboard/dashboard-client";

export const metadata: Metadata = { title: "Dashboard" };

interface OrderWithItemsRow {
  id: string;
  created_at: string;
  grand_total: number;
  amount_paid?: number;
  payment_status?: string;
  total_profit: number;
  sales_order_items?: {
    product_id: string | null;
    product_name_snapshot: string;
    qty: number;
    unit_price: number;
    unit_cost: number;
    discount_per_unit: number;
  }[];
}

export default async function DashboardPage() {
  const ctx = await getAppContext();
  const supabase = await createClient();

  const canSeeSales = ["owner", "admin", "kasir"].includes(ctx.profile.role);

  // Ambil hingga 2.000 transaksi selesai terbaru (termasuk nota backdated) dalam 1 round-trip paralel
  const [ordersRes, stocksRes, receivablesRes] = await Promise.all([
    canSeeSales && ctx.activeBranchId
      ? supabase
          .from("sales_orders")
          .select(
            "id, created_at, grand_total, amount_paid, payment_status, total_profit, sales_order_items(product_id, product_name_snapshot, qty, unit_price, unit_cost, discount_per_unit)"
          )
          .eq("branch_id", ctx.activeBranchId)
          .eq("status", "completed")
          .order("created_at", { ascending: false })
          .limit(2000)
      : Promise.resolve({ data: [] as OrderWithItemsRow[] }),
    ctx.activeBranchId
      ? supabase
          .from("branch_stocks")
          .select("stock, min_stock, products!inner(id, sku, name, min_stock, is_active)")
          .eq("branch_id", ctx.activeBranchId)
      : Promise.resolve({ data: [] as unknown[] }),
    canSeeSales && ctx.activeBranchId
      ? supabase
          .from("sales_orders")
          .select("grand_total, amount_paid, due_date")
          .eq("branch_id", ctx.activeBranchId)
          .eq("status", "completed")
          .neq("payment_status", "paid")
      : Promise.resolve({
          data: [] as {
            grand_total: number;
            amount_paid: number;
            due_date: string | null;
          }[],
        }),
  ]);

  const todayMs = new Date().setHours(0, 0, 0, 0);
  const unpaidRows = receivablesRes.data ?? [];
  const receivableSummary = {
    count: unpaidRows.length,
    totalRemaining: unpaidRows.reduce(
      (s, r) => s + Math.max(0, Number(r.grand_total || 0) - Number(r.amount_paid || 0)),
      0
    ),
    overdueCount: unpaidRows.filter(
      (r) => r.due_date && new Date(`${r.due_date}T00:00:00`).getTime() < todayMs
    ).length,
  };

  const rawOrders = (ordersRes.data ?? []) as OrderWithItemsRow[];
  const orders = rawOrders.map((o) => {
    let manualProfit = 0;
    let hasManualItems = false;
    for (const it of o.sales_order_items ?? []) {
      if (!it.product_id) {
        hasManualItems = true;
        const unitPrice = Number(it.unit_price) || 0;
        const disc = Number(it.discount_per_unit) || 0;
        const unitCost = Number(it.unit_cost) || 0;
        const qty = Number(it.qty) || 0;
        manualProfit += Math.max(0, unitPrice - disc - unitCost) * qty;
      }
    }
    return {
      id: o.id,
      created_at: o.created_at,
      grand_total: Number(o.grand_total) || 0,
      amount_paid:
        o.payment_status === "paid"
          ? Number(o.grand_total) || 0
          : Math.min(Number(o.grand_total) || 0, Number(o.amount_paid) || 0),
      payment_status: o.payment_status ?? "paid",
      total_profit: Number(o.total_profit) || 0,
      manual_profit: manualProfit,
      has_manual_items: hasManualItems,
    };
  });

  const orderItems: { created_at: string; name: string; qty: number }[] = [];
  for (const o of rawOrders) {
    for (const it of o.sales_order_items ?? []) {
      orderItems.push({
        created_at: o.created_at,
        name: it.product_name_snapshot,
        qty: Number(it.qty) || 0,
      });
    }
  }

  // Low stock rows
  const lowStocks: {
    id: string;
    sku: string;
    name: string;
    stock: number;
    min_stock: number;
  }[] = [];
  for (const row of (stocksRes.data ?? []) as Array<{
    stock: number;
    min_stock: number | null;
    products: {
      id: string;
      sku: string;
      name: string;
      min_stock: number;
      is_active: boolean;
    };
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
      orderItems={orderItems}
      lowStocks={lowStocks}
      receivableSummary={receivableSummary}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      role={ctx.profile.role}
    />
  );
}
