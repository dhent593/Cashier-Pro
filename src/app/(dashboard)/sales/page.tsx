import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SalesClient } from "@/components/sales/sales-client";
import type { SalesOrder } from "@/types/database";

export const metadata: Metadata = { title: "Penjualan" };

export default async function SalesPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const { data } = ctx.activeBranchId
    ? await supabase
        .from("sales_orders")
        .select("*")
        .eq("branch_id", ctx.activeBranchId)
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [] };

  return (
    <SalesClient
      initialOrders={(data ?? []) as SalesOrder[]}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      role={ctx.profile.role}
    />
  );
}
