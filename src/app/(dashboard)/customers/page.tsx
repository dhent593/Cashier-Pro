import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CustomersClient } from "@/components/customers/customers-client";
import type { Customer } from "@/types/database";

export const metadata: Metadata = { title: "Pelanggan" };

export default async function CustomersPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const [{ data: customers }, { data: orders }] = await Promise.all([
    supabase.from("customers").select("*").order("created_at", { ascending: false }),
    supabase
      .from("sales_orders")
      .select("customer_id, grand_total")
      .eq("status", "completed"),
  ]);

  const map = new Map<string, { count: number; spent: number }>();
  for (const o of orders ?? []) {
    if (!o.customer_id) continue;
    const prev = map.get(o.customer_id) ?? { count: 0, spent: 0 };
    map.set(o.customer_id, {
      count: prev.count + 1,
      spent: prev.spent + (Number(o.grand_total) || 0),
    });
  }

  const stats = Array.from(map.entries()).map(([customer_id, v]) => ({
    customer_id,
    order_count: v.count,
    total_spent: v.spent,
  }));

  return (
    <CustomersClient
      initialCustomers={(customers ?? []) as Customer[]}
      stats={stats}
      currency={ctx.settings.currency}
    />
  );
}
