import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ReceivablesClient } from "@/components/receivables/receivables-client";
import type { SalesOrder } from "@/types/database";

export const metadata: Metadata = { title: "Pelunasan Nota" };

export default async function ReceivablesPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [{ data: orders }, { data: payments }] = ctx.activeBranchId
    ? await Promise.all([
        supabase
          .from("sales_orders")
          .select("*, customers(id, code, name, phone, email, address)")
          .eq("branch_id", ctx.activeBranchId)
          .or("payment_method.eq.tempo,payment_status.neq.paid")
          .order("due_date", { ascending: true, nullsFirst: false })
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("order_payments")
          .select("amount")
          .eq("branch_id", ctx.activeBranchId)
          .gte("paid_at", startOfMonth.toISOString()),
      ])
    : [{ data: [] }, { data: [] }];

  const collectedThisMonth = (payments ?? []).reduce(
    (s, p) => s + (Number(p.amount) || 0),
    0
  );

  return (
    <ReceivablesClient
      initialOrders={(orders ?? []) as SalesOrder[]}
      collectedThisMonth={collectedThisMonth}
      settings={ctx.settings}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
    />
  );
}
