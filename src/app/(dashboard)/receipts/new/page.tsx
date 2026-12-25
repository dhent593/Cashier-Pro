import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ManualReceiptClient } from "@/components/receipt/manual-receipt-client";
import type { Customer, Product } from "@/types/database";

export const metadata: Metadata = { title: "Buat Nota" };

export default async function ManualReceiptPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const [{ data: customers }, { data: products }] = await Promise.all([
    supabase.from("customers").select("*").order("name", { ascending: true }),
    supabase
      .from("products")
      .select("*")
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  return (
    <ManualReceiptClient
      customers={(customers ?? []) as Customer[]}
      products={(products ?? []) as Product[]}
      activeBranchId={ctx.activeBranchId}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
      currency={ctx.settings.currency}
      defaultTaxRate={Number(ctx.settings.default_tax_rate) || 0}
    />
  );
}
