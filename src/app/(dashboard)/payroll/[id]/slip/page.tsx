import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/utils";
import { SalarySlip } from "@/components/payroll/salary-slip";
import type { PayrollItem, PayrollRecord } from "@/types/database";

export const metadata: Metadata = { title: "Slip Gaji" };

export default async function PayrollSlipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  // Ketat hanya owner
  const ctx = await requireRole(["owner"]);
  if (!isUuid(id)) notFound();
  const supabase = await createClient();

  const [{ data: payroll }, { data: items }] = await Promise.all([
    supabase
      .from("payroll_records")
      .select("*, branches(id, code, name, address, phone)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("payroll_items")
      .select("*")
      .eq("payroll_id", id)
      .order("sort_order", { ascending: true }),
  ]);

  if (!payroll) notFound();

  return (
    <SalarySlip
      payroll={payroll as PayrollRecord}
      items={(items ?? []) as PayrollItem[]}
      settings={ctx.settings}
    />
  );
}
