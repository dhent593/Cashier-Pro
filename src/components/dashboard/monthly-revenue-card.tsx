"use client";

import { useMemo, useState } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, MONTH_NAMES_ID } from "@/lib/format";
import type { CurrencySymbol } from "@/types/database";

export interface MonthlyOrderInput {
  created_at: string;
  grand_total: number;
  amount_paid?: number;
  payment_status?: string;
  total_profit: number;
  manual_profit?: number;
}

interface MonthlySummary {
  key: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  label: string;
  orderCount: number;
  totalSales: number;
  totalProfit: number;
  paidAmount: number;
  unpaidAmount: number;
}

interface MonthlyRevenueCardProps {
  orders: MonthlyOrderInput[];
  activeBranchName: string;
  currency: CurrencySymbol;
}

function makeMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function sanitizeExcelText(val: string): string {
  return /^[=+\-@\t\r]/.test(val) ? `'${val}` : val;
}

export function MonthlyRevenueCard({
  orders,
  activeBranchName,
  currency,
}: MonthlyRevenueCardProps) {
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1); // 1-12
  const [exporting, setExporting] = useState(false);

  const monthlyMap = useMemo(() => {
    const map = new Map<string, MonthlySummary>();
    for (const o of orders) {
      const d = new Date(o.created_at);
      if (Number.isNaN(d.getTime())) continue;
      const year = d.getFullYear();
      const month = d.getMonth() + 1;
      const key = makeMonthKey(year, month);
      const existing = map.get(key) ?? {
        key,
        year,
        month,
        label: `${MONTH_NAMES_ID[month - 1]} ${year}`,
        orderCount: 0,
        totalSales: 0,
        totalProfit: 0,
        paidAmount: 0,
        unpaidAmount: 0,
      };
      const total = Number(o.grand_total) || 0;
      const paid =
        o.payment_status === "paid"
          ? total
          : Math.min(total, Math.max(0, Number(o.amount_paid ?? total)));
      const unpaid = Math.max(0, total - paid);
      const profit = (Number(o.total_profit) || 0) + (Number(o.manual_profit) || 0);

      existing.orderCount += 1;
      existing.totalSales += total;
      existing.totalProfit += profit;
      existing.paidAmount += paid;
      existing.unpaidAmount += unpaid;
      map.set(key, existing);
    }
    return map;
  }, [orders]);

  const recapRows = useMemo(
    () =>
      Array.from(monthlyMap.values()).sort((a, b) =>
        b.key.localeCompare(a.key)
      ),
    [monthlyMap]
  );

  const yearOptions = useMemo(() => {
    const years = new Set<number>([now.getFullYear()]);
    for (const r of recapRows) years.add(r.year);
    years.add(selectedYear);
    return Array.from(years).sort((a, b) => b - a);
  }, [recapRows, selectedYear]);

  const selectedKey = makeMonthKey(selectedYear, selectedMonth);
  const selectedData: MonthlySummary = monthlyMap.get(selectedKey) ?? {
    key: selectedKey,
    year: selectedYear,
    month: selectedMonth,
    label: `${MONTH_NAMES_ID[selectedMonth - 1]} ${selectedYear}`,
    orderCount: 0,
    totalSales: 0,
    totalProfit: 0,
    paidAmount: 0,
    unpaidAmount: 0,
  };

  // Perbandingan bulan sebelumnya (MoM)
  const prevMonthDate = new Date(selectedYear, selectedMonth - 2, 1);
  const prevKey = makeMonthKey(
    prevMonthDate.getFullYear(),
    prevMonthDate.getMonth() + 1
  );
  const prevSales = monthlyMap.get(prevKey)?.totalSales ?? 0;
  const prevLabel = `${MONTH_NAMES_ID[prevMonthDate.getMonth()]} ${prevMonthDate.getFullYear()}`;
  const momPct =
    prevSales > 0
      ? ((selectedData.totalSales - prevSales) / prevSales) * 100
      : null;

  const shiftMonth = (delta: number) => {
    const d = new Date(selectedYear, selectedMonth - 1 + delta, 1);
    setSelectedYear(d.getFullYear());
    setSelectedMonth(d.getMonth() + 1);
  };

  const handleExportExcel = async () => {
    if (!recapRows.length) {
      toast.info("Belum ada data omset bulanan untuk diekspor.");
      return;
    }
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = recapRows.map((r) => ({
        Bulan: sanitizeExcelText(r.label),
        Cabang: sanitizeExcelText(activeBranchName),
        "Jumlah Nota": r.orderCount,
        "Total Omset": Math.round(r.totalSales),
        "Sudah Masuk (Kas)": Math.round(r.paidAmount),
        "Sisa Piutang (Tempo)": Math.round(r.unpaidAmount),
        "Estimasi Profit": Math.round(r.totalProfit),
      }));

      const totalRow = {
        Bulan: "TOTAL",
        Cabang: sanitizeExcelText(activeBranchName),
        "Jumlah Nota": recapRows.reduce((s, r) => s + r.orderCount, 0),
        "Total Omset": Math.round(recapRows.reduce((s, r) => s + r.totalSales, 0)),
        "Sudah Masuk (Kas)": Math.round(recapRows.reduce((s, r) => s + r.paidAmount, 0)),
        "Sisa Piutang (Tempo)": Math.round(
          recapRows.reduce((s, r) => s + r.unpaidAmount, 0)
        ),
        "Estimasi Profit": Math.round(
          recapRows.reduce((s, r) => s + r.totalProfit, 0)
        ),
      };

      const ws = XLSX.utils.json_to_sheet([...rows, totalRow]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Rekap Omset Bulanan");
      const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(now.getDate()).padStart(2, "0")}`;
      XLSX.writeFile(wb, `rekap-omset-bulanan-${dateStamp}.xlsx`);
      toast.success("Rekap omset bulanan berhasil diekspor ke Excel!");
    } catch {
      toast.error("Gagal mengekspor Excel.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* LEFT: Card Omset Bulanan */}
      <div className="lg:col-span-5 bg-white rounded-2xl shadow-card p-5 sm:p-6 flex flex-col justify-between gap-4 border border-slate-100">
        <div className="space-y-4">
          {/* Header & Selector */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-brand text-white flex items-center justify-center shadow-sm shadow-brand/30 shrink-0">
                <CalendarRange className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-800 leading-tight">
                  Omset Bulanan
                </h3>
                <p className="text-[11px] text-slate-400">{activeBranchName}</p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 bg-slate-100 rounded-xl p-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                title="Bulan sebelumnya"
                className="w-7 h-7 rounded-lg hover:bg-white text-slate-600 flex items-center justify-center transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                aria-label="Pilih bulan"
                className="bg-transparent text-xs font-bold text-slate-700 px-1 py-1 focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES_ID.map((m, idx) => (
                  <option key={m} value={idx + 1}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                aria-label="Pilih tahun"
                className="bg-transparent text-xs font-bold text-slate-700 px-1 py-1 focus:outline-none cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                title="Bulan berikutnya"
                className="w-7 h-7 rounded-lg hover:bg-white text-slate-600 flex items-center justify-center transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Nominal Utama + Badge MoM */}
          <div className="p-4 rounded-2xl bg-brand-light/50 border border-brand/15 space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-active block">
              Total Omset {selectedData.label}
            </span>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight tabular-nums break-words">
              {fmtMoney(selectedData.totalSales, currency)}
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {momPct !== null ? (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${
                    momPct >= 0
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {momPct >= 0 ? (
                    <TrendingUp className="w-3 h-3" />
                  ) : (
                    <TrendingDown className="w-3 h-3" />
                  )}
                  {momPct >= 0 ? "+" : ""}
                  {momPct.toFixed(1).replace(".", ",")}% vs {prevLabel}
                </span>
              ) : (
                <span className="text-slate-500">
                  {selectedData.orderCount > 0
                    ? `Bulan sebelumnya (${prevLabel}) Rp 0`
                    : `Belum ada nota selesai di ${selectedData.label}`}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Rincian Angka Bulan Terpilih */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[10.5px] font-semibold text-slate-400 block">
              Jumlah Nota
            </span>
            <strong className="text-sm font-extrabold text-slate-800 mt-0.5 block">
              #{selectedData.orderCount}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[10.5px] font-semibold text-slate-400 block">
              Estimasi Profit
            </span>
            <strong className="text-sm font-extrabold text-slate-800 mt-0.5 block tabular-nums">
              {fmtMoney(selectedData.totalProfit, currency)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
            <span className="text-[10.5px] font-semibold text-emerald-700 block">
              Kas Masuk (Lunas/DP)
            </span>
            <strong className="text-sm font-extrabold text-emerald-700 mt-0.5 block tabular-nums">
              {fmtMoney(selectedData.paidAmount, currency)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
            <span className="text-[10.5px] font-semibold text-amber-700 block">
              Piutang (Tempo)
            </span>
            <strong className="text-sm font-extrabold text-amber-700 mt-0.5 block tabular-nums">
              {fmtMoney(selectedData.unpaidAmount, currency)}
            </strong>
          </div>
        </div>
      </div>

      {/* RIGHT: Tabel Rekap Omset Bulanan */}
      <div className="lg:col-span-7 bg-white rounded-2xl shadow-card p-5 sm:p-6 flex flex-col border border-slate-100 min-h-[260px]">
        <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-800">
              Rekap Omset Bulanan
            </h3>
            <p className="text-[11px] text-slate-400">
              Klik salah satu baris bulan untuk melihat detail pada kartu di samping.
            </p>
          </div>
          <button
            type="button"
            disabled={exporting || !recapRows.length}
            onClick={handleExportExcel}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            {exporting ? "Mengekspor..." : "Export Excel"}
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-auto max-h-60">
          <table className="w-full text-left border-collapse min-w-[540px]">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-2.5 px-2.5">Bulan</th>
                <th className="py-2.5 px-2.5 text-center">Nota</th>
                <th className="py-2.5 px-2.5 text-right">Omset</th>
                <th className="py-2.5 px-2.5 text-right">Kas Masuk</th>
                <th className="py-2.5 px-2.5 text-right">Piutang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {recapRows.length ? (
                recapRows.map((row) => {
                  const isActive = row.key === selectedKey;
                  return (
                    <tr
                      key={row.key}
                      onClick={() => {
                        setSelectedYear(row.year);
                        setSelectedMonth(row.month);
                      }}
                      className={`cursor-pointer transition ${
                        isActive
                          ? "bg-brand-light/70 text-brand-active"
                          : "hover:bg-slate-50/80 text-slate-700"
                      }`}
                    >
                      <td className="py-2.5 px-2.5 font-bold whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-2.5 px-2.5 text-center font-semibold">
                        #{row.orderCount}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-extrabold tabular-nums whitespace-nowrap">
                        {fmtMoney(row.totalSales, currency)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {fmtMoney(row.paidAmount, currency)}
                      </td>
                      <td
                        className={`py-2.5 px-2.5 text-right font-semibold tabular-nums whitespace-nowrap ${
                          row.unpaidAmount > 0 ? "text-amber-700" : "text-slate-400"
                        }`}
                      >
                        {fmtMoney(row.unpaidAmount, currency)}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    Belum ada transaksi selesai untuk direkap.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
