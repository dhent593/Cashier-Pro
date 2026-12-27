import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { POLetter } from "@/components/purchase-orders/po-letter";
import type { PurchaseOrder, PurchaseOrderItem } from "@/types/database";

export const metadata: Metadata = { title: "Cetak PO" };

export default async function PurchaseOrderPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireRole(["owner", "admin", "gudang"]);
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: po }, { data: items }] = await Promise.all([
    supabase
      .from("purchase_orders")
      .select(
        "*, branches(id, code, name, address, phone), vendors(id, code, name, contact_person, phone, email, address)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("purchase_order_items")
      .select("*")
      .eq("po_id", id)
      .order("id", { ascending: true }),
  ]);

  if (!po) notFound();

  let createdByName = ctx.profile.full_name;
  if (po.created_by) {
    const { data: creator } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", po.created_by)
      .maybeSingle();
    if (creator?.full_name) createdByName = creator.full_name;
  }

  return (
    <POLetter
      po={po as PurchaseOrder}
      items={(items ?? []) as PurchaseOrderItem[]}
      settings={ctx.settings}
      createdByName={createdByName}
    />
  );
}
