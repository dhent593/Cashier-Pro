import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { POClient } from "@/components/purchase-orders/po-client";
import type { Product, PurchaseOrder, Vendor } from "@/types/database";

export const metadata: Metadata = { title: "Purchase Orders" };

export default async function PurchaseOrdersPage() {
  const ctx = await requireRole(["owner", "admin", "gudang"]);
  const supabase = await createClient();

  const [{ data: pos }, { data: vendors }, { data: products }] = await Promise.all([
    ctx.activeBranchId
      ? supabase
          .from("purchase_orders")
          .select("*, purchase_order_items(*)")
          .eq("branch_id", ctx.activeBranchId)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase.from("vendors").select("*").order("name", { ascending: true }),
    supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  return (
    <POClient
      initialPOs={(pos ?? []) as PurchaseOrder[]}
      vendors={(vendors ?? []) as Vendor[]}
      products={(products ?? []) as Product[]}
      activeBranchId={ctx.activeBranchId}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      role={ctx.profile.role}
      userId={ctx.userId}
    />
  );
}
