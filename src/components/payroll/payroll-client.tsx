"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Banknote,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtCompact,
  fmtMoney,
  formatDays,
  formatThousandInput,
  MONTH_NAMES_ID,
  parseDecimalInput,
  parseThousandInput,
  ROLE_LABELS,
  sanitizeDecimalInput,
} from "@/lib/format";
import { normalizeWaPhone } from "@/lib/receipt";
import {
  buildPayrollText,
  formatPayrollPeriod,
} from "@/components/payroll/salary-slip";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  EmployeeSalaryConfig,
  PayrollItem,
  PayrollPaymentMethod,
  PayrollRecord,
  Profile,
  StoreSettings,
} from "@/types/database";

interface DraftProjectRow {
  id: string;
  project_name: string;
  days: string;
  daily_rate: string;
  notes: string;
}

interface PayrollClientProps {
  initialRecords: PayrollRecord[];
  employees: Profile[];
  initialConfigs: EmployeeSalaryConfig[];
  settings: StoreSettings;
  userId: string;
  userName: string;
}

export function PayrollClient({
  initialRecords,
  employees,
  initialConfigs,
  settings,
  userId,
  userName,
}: PayrollClientProps) {
  const currency = settings.currency;
  const now = new Date();

  const [tab, setTab] = useState<"slips" | "configs">("slips");
  const [records, setRecords] = useState<PayrollRecord[]>(initialRecords);
  const [configs, setConfigs] = useState<Record<string, EmployeeSalaryConfig>>(() => {
    const map: Record<string, EmployeeSalaryConfig> = {};
    for (const c of initialConfigs) map[c.profile_id] = c;
    return map;
  });

  // Filters
  const [filterYear, setFilterYear] = useState(String(now.getFullYear()));
  const [filterMonth, setFilterMonth] = useState(String(now.getMonth() + 1));
  const [filterStatus, setFilterStatus] = useState("all");
  const [search, setSearch] = useState("");

  // Slip Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PayrollRecord | null>(null);
  const [formProfileId, setFormProfileId] = useState(employees[0]?.id ?? "");
  const [formYear, setFormYear] = useState(String(now.getFullYear()));
  const [formMonth, setFormMonth] = useState(String(now.getMonth() + 1));
  const [formLabel, setFormLabel] = useState("");
  const [formBonus, setFormBonus] = useState("");
  const [formDeduction, setFormDeduction] = useState("");
  const [formMethod, setFormMethod] = useState<PayrollPaymentMethod>("transfer");
  const [formNotes, setFormNotes] = useState("");
  const [projectRows, setProjectRows] = useState<DraftProjectRow[]>([
    { id: "p-1", project_name: "", days: "1", daily_rate: "", notes: "" },
  ]);
  const [saving, setSaving] = useState(false);

  // Pay Modal & Delete Confirm
  const [payTarget, setPayTarget] = useState<PayrollRecord | null>(null);
  const [payMethod, setPayMethod] = useState<PayrollPaymentMethod>("transfer");
  const [paying, setPaying] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PayrollRecord | null>(null);

  // Config Tab state
  const [configDrafts, setConfigDrafts] = useState<
    Record<string, { default_daily_rate: string; bank_account: string }>
  >(() => {
    const map: Record<string, { default_daily_rate: string; bank_account: string }> = {};
    for (const emp of employees) {
      const existing = initialConfigs.find((c) => c.profile_id === emp.id);
      map[emp.id] = {
        default_daily_rate: existing?.default_daily_rate
          ? formatThousandInput(String(Math.round(existing.default_daily_rate)))
          : "",
        bank_account: existing?.bank_account ?? "",
      };
    }
    return map;
  });
  const [savingConfigId, setSavingConfigId] = useState<string | null>(null);

  const yearOptions = useMemo(() => {
    const cur = now.getFullYear();
    return Array.from({ length: 5 }, (_, i) => cur - 2 + i);
  }, []);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return records.filter((r) => {
      if (filterYear !== "all" && String(r.period_year) !== filterYear) return false;
      if (filterMonth !== "all" && String(r.period_month) !== filterMonth) return false;
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (!kw) return true;
      const inProjects = (r.payroll_items ?? []).some((it) =>
        it.project_name.toLowerCase().includes(kw)
      );
      return (
        r.payroll_number.toLowerCase().includes(kw) ||
        r.employee_name_snapshot.toLowerCase().includes(kw) ||
        r.period_label.toLowerCase().includes(kw) ||
        inProjects
      );
    });
  }, [records, filterYear, filterMonth, filterStatus, search]);

  const stats = useMemo(() => {
    let totalNet = 0;
    let totalDays = 0;
    let paidTotal = 0;
    let draftCount = 0;
    for (const r of filtered) {
      totalNet += Number(r.net_salary) || 0;
      totalDays += Number(r.total_days) || 0;
      if (r.status === "paid") paidTotal += Number(r.net_salary) || 0;
      else draftCount += 1;
    }
    return { totalNet, totalDays, paidTotal, draftCount };
  }, [filtered]);

  const openCreateModal = () => {
    const firstEmp = employees[0];
    const defaultRate = firstEmp ? configs[firstEmp.id]?.default_daily_rate ?? 0 : 0;
    setEditingRecord(null);
    setFormProfileId(firstEmp?.id ?? "");
    setFormYear(filterYear === "all" ? String(now.getFullYear()) : filterYear);
    setFormMonth(filterMonth === "all" ? String(now.getMonth() + 1) : filterMonth);
    setFormLabel("");
    setFormBonus("");
    setFormDeduction("");
    setFormMethod("transfer");
    setFormNotes("");
    setProjectRows([
      {
        id: `p-${Date.now()}`,
        project_name: "",
        days: "1",
        daily_rate: defaultRate > 0 ? formatThousandInput(String(Math.round(defaultRate))) : "",
        notes: "",
      },
    ]);
    setModalOpen(true);
  };

  const openEditModal = (rec: PayrollRecord) => {
    if (rec.status === "paid") {
      toast.info("Slip gaji yang sudah dibayar terkunci dan tidak dapat diubah.");
      return;
    }
    setEditingRecord(rec);
    setFormProfileId(rec.profile_id ?? employees[0]?.id ?? "");
    setFormYear(String(rec.period_year));
    setFormMonth(String(rec.period_month));
    setFormLabel(rec.period_label ?? "");
    setFormBonus(rec.bonus > 0 ? formatThousandInput(String(Math.round(rec.bonus))) : "");
    setFormDeduction(
      rec.deduction > 0 ? formatThousandInput(String(Math.round(rec.deduction))) : ""
    );
    setFormMethod(rec.payment_method ?? "transfer");
    setFormNotes(rec.notes ?? "");
    const existingItems = rec.payroll_items ?? [];
    setProjectRows(
      existingItems.length
        ? existingItems.map((it) => ({
            id: it.id,
            project_name: it.project_name,
            days: formatDays(it.days).replace(",", "."),
            daily_rate: formatThousandInput(String(Math.round(it.daily_rate))),
            notes: it.notes ?? "",
          }))
        : [{ id: `p-${Date.now()}`, project_name: "", days: "1", daily_rate: "", notes: "" }]
    );
    setModalOpen(true);
  };

  const addProjectRow = () => {
    const defaultRate = configs[formProfileId]?.default_daily_rate ?? 0;
    setProjectRows((prev) => [
      ...prev,
      {
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        project_name: "",
        days: "1",
        daily_rate: defaultRate > 0 ? formatThousandInput(String(Math.round(defaultRate))) : "",
        notes: "",
      },
    ]);
  };

  const removeProjectRow = (rowId: string) => {
    setProjectRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev));
  };

  const updateProjectRow = (
    rowId: string,
    field: keyof DraftProjectRow,
    val: string
  ) => {
    setProjectRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (field === "days") return { ...r, days: sanitizeDecimalInput(val) };
        if (field === "daily_rate") return { ...r, daily_rate: formatThousandInput(val) };
        return { ...r, [field]: val };
      })
    );
  };

  const formTotals = useMemo(() => {
    let totalDays = 0;
    let projectsTotal = 0;
    for (const r of projectRows) {
      const d = parseDecimalInput(r.days);
      const rate = parseThousandInput(r.daily_rate);
      totalDays += d;
      projectsTotal += Math.round(d * rate);
    }
    const bonus = parseThousandInput(formBonus);
    const deduction = parseThousandInput(formDeduction);
    const netSalary = Math.max(0, projectsTotal + bonus - deduction);
    return { totalDays, projectsTotal, bonus, deduction, netSalary };
  }, [projectRows, formBonus, formDeduction]);

  const handleSaveSlip = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === formProfileId);
    if (!emp) {
      toast.error("Pilih karyawan terlebih dahulu.");
      return;
    }

    const validProjects = projectRows
      .map((r, idx) => {
        const name = r.project_name.trim();
        const days = parseDecimalInput(r.days);
        const dailyRate = parseThousandInput(r.daily_rate);
        if (!name || days <= 0) return null;
        return {
          project_name: name,
          days,
          daily_rate: dailyRate,
          line_total: Math.round(days * dailyRate),
          notes: r.notes.trim(),
          sort_order: idx,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (!validProjects.length) {
      toast.warning("Isi minimal 1 project lengkap dengan jumlah hari > 0.");
      return;
    }

    const totalDays = validProjects.reduce((s, x) => s + x.days, 0);
    const projectsTotal = validProjects.reduce((s, x) => s + x.line_total, 0);
    const bonus = parseThousandInput(formBonus);
    const deduction = parseThousandInput(formDeduction);
    const netSalary = Math.max(0, projectsTotal + bonus - deduction);

    const bankSnapshot = configs[emp.id]?.bank_account ?? "";

    setSaving(true);
    const supabase = createClient();

    if (editingRecord) {
      if (editingRecord.status === "paid") {
        toast.error("Slip gaji yang sudah dibayar terkunci dan tidak dapat diubah.");
        setSaving(false);
        return;
      }

      const oldItemIds = (editingRecord.payroll_items ?? []).map((it) => it.id);

      // Insert item baru terlebih dahulu agar kegagalan jaringan tidak menghapus data lama
      const { data: insertedItems, error: itemsErr } = await supabase
        .from("payroll_items")
        .insert(validProjects.map((it) => ({ ...it, payroll_id: editingRecord.id })))
        .select("*");

      if (itemsErr) {
        toast.error(itemsErr.message);
        setSaving(false);
        return;
      }

      const { data: updated, error: updErr } = await supabase
        .from("payroll_records")
        .update({
          branch_id: emp.branch_id,
          profile_id: emp.id,
          employee_name_snapshot: emp.full_name,
          employee_position_snapshot: emp.position || ROLE_LABELS[emp.role],
          employee_phone_snapshot: emp.phone || "",
          bank_account_snapshot: bankSnapshot,
          period_year: Number(formYear),
          period_month: Number(formMonth),
          period_label: formLabel.trim(),
          total_days: totalDays,
          projects_total: projectsTotal,
          bonus,
          deduction,
          net_salary: netSalary,
          payment_method: formMethod,
          notes: formNotes.trim(),
        })
        .eq("id", editingRecord.id)
        .eq("status", "draft")
        .select("*, branches(id, code, name, address, phone)")
        .single();

      if (updErr || !updated) {
        // Rollback item baru bila update header gagal
        const newIds = (insertedItems ?? []).map((it) => it.id);
        if (newIds.length) {
          await supabase.from("payroll_items").delete().in("id", newIds);
        }
        toast.error(updErr?.message || "Gagal memperbarui slip gaji.");
        setSaving(false);
        return;
      }

      // Hapus item lama hanya setelah item baru & header berhasil disimpan
      if (oldItemIds.length) {
        await supabase.from("payroll_items").delete().in("id", oldItemIds);
      }

      setRecords((prev) =>
        prev.map((r) =>
          r.id === editingRecord.id
            ? {
                ...(updated as PayrollRecord),
                payroll_items: (insertedItems ?? []) as PayrollItem[],
              }
            : r
        )
      );
      toast.success(`Slip gaji ${updated.payroll_number} berhasil diperbarui`);
      setModalOpen(false);
      setSaving(false);
      return;
    }

    // Create new slip
    const { data: payrollNumber, error: seqErr } = await supabase.rpc(
      "next_payroll_number"
    );
    if (seqErr || !payrollNumber) {
      toast.error(seqErr?.message || "Gagal membuat nomor slip gaji.");
      setSaving(false);
      return;
    }

    const { data: created, error: createErr } = await supabase
      .from("payroll_records")
      .insert({
        payroll_number: payrollNumber,
        branch_id: emp.branch_id,
        profile_id: emp.id,
        employee_name_snapshot: emp.full_name,
        employee_position_snapshot: emp.position || ROLE_LABELS[emp.role],
        employee_phone_snapshot: emp.phone || "",
        bank_account_snapshot: bankSnapshot,
        period_year: Number(formYear),
        period_month: Number(formMonth),
        period_label: formLabel.trim(),
        total_days: totalDays,
        projects_total: projectsTotal,
        bonus,
        deduction,
        net_salary: netSalary,
        status: "draft",
        payment_method: formMethod,
        notes: formNotes.trim(),
        created_by: userId,
        created_by_name: userName,
      })
      .select("*, branches(id, code, name, address, phone)")
      .single();

    if (createErr || !created) {
      toast.error(createErr?.message || "Gagal menyimpan slip gaji.");
      setSaving(false);
      return;
    }

    const { data: insertedItems, error: itemsErr } = await supabase
      .from("payroll_items")
      .insert(validProjects.map((it) => ({ ...it, payroll_id: created.id })))
      .select("*");

    if (itemsErr) {
      // Rollback header slip gaji agar tidak tersisa slip kosong (orphan)
      await supabase.from("payroll_records").delete().eq("id", created.id);
      toast.error(itemsErr.message);
    } else {
      setRecords((prev) => [
        {
          ...(created as PayrollRecord),
          payroll_items: (insertedItems ?? []) as PayrollItem[],
        },
        ...prev,
      ]);
      toast.success(`Slip gaji ${created.payroll_number} berhasil dibuat`);
      setModalOpen(false);
    }
    setSaving(false);
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setPaying(true);
    const supabase = createClient();
    const paidAt = new Date().toISOString();
    const { error } = await supabase
      .from("payroll_records")
      .update({ status: "paid", payment_method: payMethod, paid_at: paidAt })
      .eq("id", payTarget.id);

    if (error) {
      toast.error(error.message);
    } else {
      setRecords((prev) =>
        prev.map((r) =>
          r.id === payTarget.id
            ? { ...r, status: "paid", payment_method: payMethod, paid_at: paidAt }
            : r
        )
      );
      toast.success(`Slip ${payTarget.payroll_number} ditandai sudah dibayar!`);
      setPayTarget(null);
    }
    setPaying(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("payroll_records")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) toast.error(error.message);
    else {
      setRecords((prev) => prev.filter((r) => r.id !== deleteTarget.id));
      toast.success(`Slip ${deleteTarget.payroll_number} dihapus`);
    }
    setDeleteTarget(null);
  };

  const handleSaveConfig = async (empId: string) => {
    const draft = configDrafts[empId];
    if (!draft) return;
    setSavingConfigId(empId);
    const supabase = createClient();
    const payload = {
      profile_id: empId,
      default_daily_rate: parseThousandInput(draft.default_daily_rate),
      bank_account: draft.bank_account.trim(),
    };
    const { data, error } = await supabase
      .from("employee_salary_configs")
      .upsert(payload, { onConflict: "profile_id" })
      .select("*")
      .single();

    if (error) {
      toast.error(error.message);
    } else {
      setConfigs((prev) => ({ ...prev, [empId]: data as EmployeeSalaryConfig }));
      toast.success("Info rekening & tarif default disimpan");
    }
    setSavingConfigId(null);
  };

  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Total Gaji</span>
            <div className="w-9 h-9 rounded-full bg-brand-light text-brand flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">
            {fmtCompact(stats.totalNet, currency)}
          </p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Filter periode aktif</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Total Hari Kerja</span>
            <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">
            {formatDays(stats.totalDays)} hr
          </p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Akumulasi semua project</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Sudah Dibayar</span>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">
            {fmtCompact(stats.paidTotal, currency)}
          </p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Status lunas dibayar</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Slip Draft</span>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.draftCount}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Menunggu pembayaran</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col">
        {/* Tabs + CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 w-fit">
            <button
              type="button"
              onClick={() => setTab("slips")}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
                tab === "slips"
                  ? "bg-white text-brand shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" /> Slip Gaji Project
            </button>
            <button
              type="button"
              onClick={() => setTab("configs")}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 ${
                tab === "configs"
                  ? "bg-white text-brand shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <CreditCard className="w-3.5 h-3.5" /> Info Rekening Karyawan
            </button>
          </div>

          {tab === "slips" && (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={!employees.length}
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> Buat Slip Gaji
            </button>
          )}
        </div>

        {tab === "slips" ? (
          <>
            {/* Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4 shrink-0">
              <div className="relative lg:col-span-2">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari karyawan, nama project, no. slip..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
              </div>

              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
              >
                <option value="all">Semua Bulan</option>
                {MONTH_NAMES_ID.map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={filterYear}
                onChange={(e) => setFilterYear(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
              >
                <option value="all">Semua Tahun</option>
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>

              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
              >
                <option value="all">Semua Status</option>
                <option value="draft">Draft</option>
                <option value="paid">Sudah Dibayar</option>
              </select>
            </div>

            {/* Table */}
            <div className="flex-1 min-h-0 overflow-auto max-h-[60vh] md:max-h-none">
              <table className="w-full text-left border-collapse min-w-[880px]">
                <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                  <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">No. Slip</th>
                    <th className="py-3 px-3">Periode</th>
                    <th className="py-3 px-3">Karyawan</th>
                    <th className="py-3 px-3">Rincian Project (Hari × Tarif)</th>
                    <th className="py-3 px-3 text-center">Total Hari</th>
                    <th className="py-3 px-3 text-right">Gaji Bersih</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filtered.length ? (
                    filtered.map((rec) => {
                      const items = rec.payroll_items ?? [];
                      const waPhone = normalizeWaPhone(rec.employee_phone_snapshot);
                      const waText = encodeURIComponent(
                        buildPayrollText(rec, items, settings)
                      );
                      const waUrl = waPhone
                        ? `https://wa.me/${waPhone}?text=${waText}`
                        : `https://wa.me/?text=${waText}`;

                      return (
                        <tr key={rec.id} className="hover:bg-slate-50/80 transition align-top">
                          <td className="py-3 px-3 font-mono text-xs font-bold text-brand">
                            <Link href={`/payroll/${rec.id}/slip`} className="hover:underline">
                              {rec.payroll_number}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                            {formatPayrollPeriod(rec)}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-800 text-xs sm:text-sm">
                              {rec.employee_name_snapshot}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {rec.employee_position_snapshot || "-"}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-600 max-w-xs space-y-0.5">
                            {items.length ? (
                              items.map((it) => (
                                <div key={it.id} className="leading-snug">
                                  <span className="font-semibold text-slate-700">
                                    {it.project_name}
                                  </span>{" "}
                                  <span className="text-slate-400">
                                    ({formatDays(it.days)} hr ×{" "}
                                    {fmtMoney(it.daily_rate, currency)})
                                  </span>
                                </div>
                              ))
                            ) : (
                              <span>-</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center text-xs font-bold text-slate-700">
                            {formatDays(rec.total_days)} hr
                          </td>
                          <td className="py-3 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">
                            {fmtMoney(rec.net_salary, currency)}
                          </td>
                          <td className="py-3 px-3 text-center">
                            {rec.status === "paid" ? (
                              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                                Dibayar
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayTarget(rec);
                                  setPayMethod(rec.payment_method || "transfer");
                                }}
                                className="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-emerald-50 text-amber-700 hover:text-emerald-700 text-[11px] font-bold transition"
                              >
                                Tandai Bayar
                              </button>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              {rec.status === "paid" ? (
                                <span
                                  title="Sudah dibayar & terkunci (tidak dapat diedit)"
                                  className="w-8 h-8 rounded-lg bg-slate-50 text-slate-300 inline-flex items-center justify-center cursor-not-allowed"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rec)}
                                  title="Edit Slip"
                                  className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-brand inline-flex items-center justify-center transition"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <Link
                                href={`/payroll/${rec.id}/slip`}
                                title="Cetak Slip A4"
                                className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-brand inline-flex items-center justify-center transition"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </Link>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Kirim WA Karyawan"
                                className="w-8 h-8 rounded-lg hover:bg-emerald-50 text-emerald-600 inline-flex items-center justify-center transition"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(rec)}
                                title="Hapus"
                                className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                        Belum ada slip gaji pada periode ini. Klik{" "}
                        <strong>+ Buat Slip Gaji</strong> untuk menambahkan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          /* Tab Info Rekening Karyawan */
          <div className="flex-1 min-h-0 overflow-auto max-h-[60vh] md:max-h-none">
            <p className="text-xs text-slate-400 mb-3">
              Opsional: simpan nomor rekening tujuan transfer dan tarif harian default (sebagai
              pengisi awal — tetap bebas diubah custom di setiap project).
            </p>
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3">Karyawan</th>
                  <th className="py-3 px-3">Role / Jabatan</th>
                  <th className="py-3 px-3">Tarif / Hari Default (Opsional)</th>
                  <th className="py-3 px-3">No. Rekening / Bank Tujuan</th>
                  <th className="py-3 px-3 text-right">Simpan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {employees.map((emp) => {
                  const draft = configDrafts[emp.id] ?? {
                    default_daily_rate: "",
                    bank_account: "",
                  };
                  return (
                    <tr key={emp.id}>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-slate-800">{emp.full_name}</p>
                        <p className="text-[11px] text-slate-400">{emp.phone || emp.email}</p>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600">
                        {emp.position || ROLE_LABELS[emp.role]}
                      </td>
                      <td className="py-3 px-3 w-48">
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0 (custom per project)"
                          value={draft.default_daily_rate}
                          onChange={(e) =>
                            setConfigDrafts((prev) => ({
                              ...prev,
                              [emp.id]: {
                                ...draft,
                                default_daily_rate: formatThousandInput(e.target.value),
                              },
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          placeholder="Contoh: BCA 1234567890 a.n. Nama"
                          value={draft.bank_account}
                          onChange={(e) =>
                            setConfigDrafts((prev) => ({
                              ...prev,
                              [emp.id]: { ...draft, bank_account: e.target.value },
                            }))
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs"
                        />
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          disabled={savingConfigId === emp.id}
                          onClick={() => handleSaveConfig(emp.id)}
                          className="px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingConfigId === emp.id ? "..." : "Simpan"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Buat / Edit Slip Gaji Berbasis Project */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingRecord
            ? `Edit Slip Gaji ${editingRecord.payroll_number}`
            : "Buat Slip Gaji Karyawan (Berbasis Project)"
        }
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSaveSlip} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Karyawan *
              </label>
              <select
                required
                value={formProfileId}
                onChange={(e) => setFormProfileId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.position || ROLE_LABELS[emp.role]})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bulan
              </label>
              <select
                value={formMonth}
                onChange={(e) => setFormMonth(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {MONTH_NAMES_ID.map((m, idx) => (
                  <option key={m} value={String(idx + 1)}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tahun
              </label>
              <select
                value={formYear}
                onChange={(e) => setFormYear(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Label (Opsional)
              </label>
              <input
                type="text"
                placeholder="Mis. Minggu 1 / Termin 1"
                value={formLabel}
                onChange={(e) => setFormLabel(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {/* Daftar Project */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700">
                Rincian Project yang Dikerjakan ({projectRows.length} project)
              </label>
              <button
                type="button"
                onClick={addProjectRow}
                className="px-3 py-1.5 rounded-lg bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-bold transition inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Project
              </button>
            </div>

            <div className="space-y-2.5 max-h-[38vh] overflow-y-auto pr-1">
              {projectRows.map((row, idx) => {
                const sub = Math.round(
                  parseDecimalInput(row.days) * parseThousandInput(row.daily_rate)
                );
                return (
                  <div
                    key={row.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">
                        Project #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs sm:text-sm font-extrabold text-brand-active">
                          {fmtMoney(sub, currency)}
                        </span>
                        {projectRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeProjectRow(row.id)}
                            className="w-6 h-6 rounded-md hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                            title="Hapus project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Nama Project / Pekerjaan *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Contoh: Pemasangan CCTV Toko Maju"
                          value={row.project_name}
                          onChange={(e) =>
                            updateProjectRow(row.id, "project_name", e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Jumlah Hari *
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          required
                          placeholder="1"
                          value={row.days}
                          onChange={(e) => updateProjectRow(row.id, "days", e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-bold"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Nominal / Hari ({currency}) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          placeholder="Contoh: 150.000"
                          value={row.daily_rate}
                          onChange={(e) =>
                            updateProjectRow(row.id, "daily_rate", e.target.value)
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold"
                        />
                      </div>
                    </div>

                    <input
                      type="text"
                      placeholder="Keterangan opsional (mis. tanggal pengerjaan / lokasi)..."
                      value={row.notes}
                      onChange={(e) => updateProjectRow(row.id, "notes", e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bonus, Potongan, Metode & Catatan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bonus / Tambahan ({currency})
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={formBonus}
                onChange={(e) => setFormBonus(formatThousandInput(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Potongan / Kasbon ({currency})
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={formDeduction}
                onChange={(e) => setFormDeduction(formatThousandInput(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Metode Bayar
              </label>
              <select
                value={formMethod}
                onChange={(e) => setFormMethod(e.target.value as PayrollPaymentMethod)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="transfer">Transfer Bank</option>
                <option value="cash">Cash / Tunai</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan Slip (Opsional)
            </label>
            <input
              type="text"
              placeholder="Contoh: Ditransfer ke rekening BCA..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {/* Live Total Box */}
          <div className="p-4 rounded-xl bg-brand-light/70 border border-brand/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs text-slate-600 space-y-0.5">
              <p>
                Total Hari: <strong>{formatDays(formTotals.totalDays)} hari</strong> ·
                Project: <strong>{fmtMoney(formTotals.projectsTotal, currency)}</strong>
              </p>
              {(formTotals.bonus > 0 || formTotals.deduction > 0) && (
                <p>
                  {formTotals.bonus > 0 && (
                    <span className="text-emerald-700 mr-2">
                      + Bonus {fmtMoney(formTotals.bonus, currency)}
                    </span>
                  )}
                  {formTotals.deduction > 0 && (
                    <span className="text-red-700">
                      − Potongan {fmtMoney(formTotals.deduction, currency)}
                    </span>
                  )}
                </p>
              )}
            </div>
            <div className="sm:text-right">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-active block">
                Total Gaji Bersih
              </span>
              <span className="text-2xl font-extrabold text-brand-active">
                {fmtMoney(formTotals.netSalary, currency)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : editingRecord ? "Simpan Perubahan" : "Simpan Slip Gaji"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tandai Dibayar */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Konfirmasi Pembayaran Gaji"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleMarkPaid} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-500">No. Slip</span>
              <strong className="font-mono text-brand-active">
                {payTarget?.payroll_number}
              </strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Karyawan</span>
              <strong>{payTarget?.employee_name_snapshot}</strong>
            </div>
            {payTarget?.bank_account_snapshot && (
              <div className="flex justify-between">
                <span className="text-slate-500">Rekening</span>
                <strong>{payTarget.bank_account_snapshot}</strong>
              </div>
            )}
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="text-slate-500">Nominal Dibayar</span>
              <strong className="text-base text-emerald-700">
                {fmtMoney(payTarget?.net_salary ?? 0, currency)}
              </strong>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Metode Pembayaran
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(["transfer", "cash"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2.5 rounded-xl border-2 text-xs font-bold transition ${
                    payMethod === m
                      ? "border-brand bg-brand-light/50 text-brand-active"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  {m === "transfer" ? "Transfer Bank" : "Cash / Tunai"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setPayTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={paying}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60"
            >
              {paying ? "Memproses..." : "Tandai Sudah Dibayar"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Slip Gaji"
        message={`Hapus slip gaji ${deleteTarget?.payroll_number} atas nama ${deleteTarget?.employee_name_snapshot}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
