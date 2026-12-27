import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { ReceiptView } from "@/components/receipt/receipt-view";
import type {
  OrderPayment,
  ReceiptFormat,
  SalesOrder,
  SalesOrderItem,
} from "@/types/database";

export const metadata: Metadata = { title: "Cetak Nota" };

export default async function ReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ format?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: order }, { data: items }, { data: payments }] = await Promise.all([
    supabase
      .from("sales_orders")
      .select(
        "*, branches(id, code, name, address, phone), customers(id, code, name, phone, email, address)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("sales_order_items").select("*").eq("order_id", id),
    supabase
      .from("order_payments")
      .select("*")
      .eq("order_id", id)
      .order("paid_at", { ascending: true }),
  ]);

  if (!order) notFound();

  const initialFormat: ReceiptFormat | undefined =
    sp.format === "a4" || sp.format === "58mm" || sp.format === "80mm"
      ? sp.format
      : undefined;

  return (
    <ReceiptView
      order={order as SalesOrder}
      items={(items ?? []) as SalesOrderItem[]}
      payments={(payments ?? []) as OrderPayment[]}
      settings={ctx.settings}
      initialFormat={initialFormat}
    />
  );
}
