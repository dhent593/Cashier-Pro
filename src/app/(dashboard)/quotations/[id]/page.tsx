import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { QuotationLetter } from "@/components/quotations/quotation-letter";
import type { Quotation, QuotationItem } from "@/types/database";

export const metadata: Metadata = { title: "Surat Penawaran" };

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: quotation }, { data: items }] = await Promise.all([
    supabase
      .from("quotations")
      .select(
        "*, branches(id, code, name, address, phone), customers(id, code, name, phone, email, address)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("quotation_items")
      .select("*")
      .eq("quotation_id", id)
      .order("sort_order", { ascending: true }),
  ]);

  if (!quotation) notFound();

  return (
    <QuotationLetter
      quotation={quotation as Quotation}
      items={(items ?? []) as QuotationItem[]}
      settings={ctx.settings}
    />
  );
}
