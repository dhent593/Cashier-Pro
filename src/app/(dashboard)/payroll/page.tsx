import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PayrollClient } from "@/components/payroll/payroll-client";
import type {
  EmployeeSalaryConfig,
  PayrollRecord,
  Profile,
} from "@/types/database";

export const metadata: Metadata = { title: "Gaji" };

export default async function PayrollPage() {
  // Ketat hanya owner
  const ctx = await requireRole(["owner"]);
  const supabase = await createClient();

  const [{ data: records }, { data: employees }, { data: configs }] =
    await Promise.all([
      supabase
        .from("payroll_records")
        .select("*, branches(id, code, name, address, phone), payroll_items(*)")
        .order("period_year", { ascending: false })
        .order("period_month", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("*, branches(id, code, name)")
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      supabase.from("employee_salary_configs").select("*"),
    ]);

  return (
    <PayrollClient
      initialRecords={(records ?? []) as PayrollRecord[]}
      employees={(employees ?? []) as Profile[]}
      initialConfigs={(configs ?? []) as EmployeeSalaryConfig[]}
      settings={ctx.settings}
      userId={ctx.userId}
      userName={ctx.profile.full_name}
    />
  );
}
