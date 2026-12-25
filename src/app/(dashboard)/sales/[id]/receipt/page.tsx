import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ReceiptView } from "@/components/receipt/receipt-view";
import type { SalesOrder, SalesOrderItem } from "@/types/database";

export const metadata: Metadata = { title: "Cetak Nota" };

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const [{ data: order }, { data: items }] = await Promise.all([
    supabase
      .from("sales_orders")
      .select("*, branches(id, code, name, address, phone)")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("sales_order_items").select("*").eq("order_id", id),
  ]);

  if (!order) notFound();

  return (
    <ReceiptView
      order={order as SalesOrder}
      items={(items ?? []) as SalesOrderItem[]}
      settings={ctx.settings}
    />
  );
}
