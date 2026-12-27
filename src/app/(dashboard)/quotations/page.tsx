import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { QuotationsClient } from "@/components/quotations/quotations-client";
import type { Quotation } from "@/types/database";

export const metadata: Metadata = { title: "Penawaran" };

export default async function QuotationsPage() {
  const ctx = await requireRole(["owner", "admin", "kasir"]);
  const supabase = await createClient();

  const { data: quotations } = ctx.activeBranchId
    ? await supabase
        .from("quotations")
        .select(
          "*, branches(id, code, name, address, phone), customers(id, code, name, phone, email, address), quotation_items(*)"
        )
        .eq("branch_id", ctx.activeBranchId)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <QuotationsClient
      initialQuotations={(quotations ?? []) as Quotation[]}
      settings={ctx.settings}
      activeBranchName={ctx.activeBranch?.name ?? "-"}
    />
  );
}
