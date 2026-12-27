import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CustomersClient } from "@/components/customers/customers-client";
import type { Customer } from "@/types/database";

export const metadata: Metadata = { title: "Pelanggan" };

export default async function CustomersPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const [{ data: customers }, rpcRes] = await Promise.all([
    supabase.from("customers").select("*").order("created_at", { ascending: false }),
    supabase.rpc("get_customer_stats"),
  ]);

  let stats: {
    customer_id: string;
    order_count: number;
    total_spent: number;
    total_debt: number;
  }[] = [];

  if (!rpcRes.error && Array.isArray(rpcRes.data)) {
    stats = rpcRes.data.map((r) => ({
      customer_id: String(r.customer_id),
      order_count: Number(r.order_count) || 0,
      total_spent: Number(r.total_spent) || 0,
      total_debt: Number(r.total_debt) || 0,
    }));
  } else {
    // Fallback otomatis bila migrasi 0007 belum dijalankan di Supabase
    const { data: orders } = await supabase
      .from("sales_orders")
      .select("customer_id, grand_total, amount_paid, payment_status")
      .eq("status", "completed")
      .limit(1000);

    const map = new Map<string, { count: number; spent: number; debt: number }>();
    for (const o of orders ?? []) {
      if (!o.customer_id) continue;
      const prev = map.get(o.customer_id) ?? { count: 0, spent: 0, debt: 0 };
      const total = Number(o.grand_total) || 0;
      const paid = Number(o.amount_paid) || 0;
      const debt =
        o.payment_status && o.payment_status !== "paid" ? Math.max(0, total - paid) : 0;
      map.set(o.customer_id, {
        count: prev.count + 1,
        spent: prev.spent + total,
        debt: prev.debt + debt,
      });
    }
    stats = Array.from(map.entries()).map(([customer_id, v]) => ({
      customer_id,
      order_count: v.count,
      total_spent: v.spent,
      total_debt: v.debt,
    }));
  }

  return (
    <CustomersClient
      initialCustomers={(customers ?? []) as Customer[]}
      stats={stats}
      currency={ctx.settings.currency}
    />
  );
}
