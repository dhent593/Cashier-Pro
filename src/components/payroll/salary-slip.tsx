"use client";

import Link from "next/link";
import { ArrowLeft, Copy, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import {
  fmtMoney,
  formatDate,
  formatDays,
  MONTH_NAMES_ID,
} from "@/lib/format";
import { STORE_SERVICES_TAGLINE } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import { terbilangRupiah } from "@/lib/terbilang";
import type {
  PayrollItem,
  PayrollRecord,
  StoreSettings,
} from "@/types/database";

export function formatPayrollPeriod(
  p: Pick<PayrollRecord, "period_month" | "period_year" | "period_label">
): string {
  const monthName = MONTH_NAMES_ID[(p.period_month || 1) - 1] ?? String(p.period_month);
  return p.period_label
    ? `${monthName} ${p.period_year} (${p.period_label})`
    : `${monthName} ${p.period_year}`;
}

export function buildPayrollText(
  payroll: PayrollRecord,
  items: PayrollItem[],
  settings: StoreSettings
): string {
  const currency = settings.currency;
  const lines = [
    `*SLIP GAJI KARYAWAN — ${settings.store_name}*`,
    `No. Slip: *${payroll.payroll_number}*`,
    `Nama: *${payroll.employee_name_snapshot}*`,
    payroll.employee_position_snapshot ? `Jabatan: ${payroll.employee_position_snapshot}` : "",
    `Periode: ${formatPayrollPeriod(payroll)}`,
    "----------------",
    ...items.map(
      (it, idx) =>
        `${idx + 1}. ${it.project_name} (${formatDays(it.days)} hr × ${fmtMoney(
          it.daily_rate,
          currency
        )}) = ${fmtMoney(it.line_total, currency)}`
    ),
    "----------------",
    `Total Hari: ${formatDays(payroll.total_days)} hari`,
    `Subtotal Project: ${fmtMoney(payroll.projects_total, currency)}`,
    Number(payroll.bonus) > 0
      ? `Bonus / Tambahan: +${fmtMoney(payroll.bonus, currency)}`
      : "",
    Number(payroll.deduction) > 0
      ? `Potongan / Kasbon: -${fmtMoney(payroll.deduction, currency)}`
      : "",
    `*GAJI BERSIH: ${fmtMoney(payroll.net_salary, currency)}*`,
    `Status: ${payroll.status === "paid" ? "SUDAH DIBAYAR" : "DRAFT"}`,
    payroll.status === "paid" && payroll.paid_at
      ? `Dibayar: ${formatDate(payroll.paid_at)} (${
          payroll.payment_method === "transfer" ? "Transfer" : "Cash"
        })`
      : "",
    payroll.notes ? `Catatan: ${payroll.notes}` : "",
    "",
    "Terima kasih atas kerja keras dan dedikasinya!",
  ];
  return lines.filter(Boolean).join("\n");
}

interface SalarySlipProps {
  payroll: PayrollRecord;
  items: PayrollItem[];
  settings: StoreSettings;
}

export function SalarySlip({ payroll, items, settings }: SalarySlipProps) {
  const currency = settings.currency;
  const branch = payroll.branches;

  const waPhone = normalizeWaPhone(payroll.employee_phone_snapshot);
  const waText = encodeURIComponent(buildPayrollText(payroll, items, settings));
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${waText}`
    : `https://wa.me/?text=${waText}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPayrollText(payroll, items, settings));
      toast.success("Ringkasan slip gaji disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin ringkasan slip gaji");
    }
  };

  return (
    <div className="space-y-5 fade-in">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <Link
          href="/payroll"
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Penggajian
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <Copy className="w-3.5 h-3.5" /> Salin
          </button>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Kirim WA Karyawan
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Slip Gaji (A4)
          </button>
        </div>
      </div>

      {/* Slip Gaji A4 */}
      <div className="flex justify-center py-2">
        <div
          id="receipt-print-area"
          className="invoice-paper-a4 bg-white shadow-card border border-slate-200 rounded-xl text-slate-800 p-6 sm:p-10 w-full max-w-[210mm]"
        >
          {/* Kop Surat */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-slate-800">
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-in-tech.png"
                alt={settings.store_name}
                className="h-12 sm:h-14 w-auto object-contain mb-1"
              />
              <p className="text-[10px] font-bold text-slate-600 tracking-wide leading-snug max-w-md mb-1">
                {STORE_SERVICES_TAGLINE}
              </p>
              {branch?.name && (
                <p className="text-xs font-semibold text-slate-700 mt-0.5">{branch.name}</p>
              )}
              {branch?.address && (
                <p className="text-xs text-slate-500 mt-0.5 max-w-sm">{branch.address}</p>
              )}
              {branch?.phone && (
                <p className="text-xs text-slate-500">Telp / WA: {branch.phone}</p>
              )}
            </div>

            <div className="sm:text-right">
              <h2 className="text-base sm:text-lg font-extrabold tracking-wider text-brand-active uppercase">
                SLIP GAJI KARYAWAN
              </h2>
              <p className="font-mono text-xs sm:text-sm font-bold text-slate-800 mt-1">
                No. {payroll.payroll_number}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Periode: {formatPayrollPeriod(payroll)}
              </p>
              <span
                className={`inline-block mt-2 px-3 py-1 rounded border text-[11px] font-extrabold tracking-wider ${
                  payroll.status === "paid"
                    ? "border-emerald-600 text-emerald-700 bg-emerald-50"
                    : "border-amber-500 text-amber-700 bg-amber-50"
                }`}
              >
                {payroll.status === "paid" ? "SUDAH DIBAYAR" : "DRAFT"}
              </span>
            </div>
          </div>

          {/* Info Karyawan & Pembayaran */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Data Karyawan
              </p>
              <p className="text-sm font-bold text-slate-900">
                {payroll.employee_name_snapshot}
              </p>
              {payroll.employee_position_snapshot && (
                <p className="text-slate-600">
                  Jabatan: {payroll.employee_position_snapshot}
                </p>
              )}
              {payroll.employee_phone_snapshot && (
                <p className="text-slate-600">
                  Telp/WA: {payroll.employee_phone_snapshot}
                </p>
              )}
              {payroll.bank_account_snapshot && (
                <p className="text-slate-700 font-medium">
                  Rekening: {payroll.bank_account_snapshot}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Detail Pembayaran
              </p>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Periode</span>
                <strong className="text-slate-800">{formatPayrollPeriod(payroll)}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Metode Bayar</span>
                <strong className="text-slate-800">
                  {payroll.payment_method === "transfer" ? "Transfer Bank" : "Cash / Tunai"}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Total Hari Kerja</span>
                <strong className="text-slate-800">
                  {formatDays(payroll.total_days)} Hari
                </strong>
              </div>
              {payroll.paid_at && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tanggal Dibayar</span>
                  <strong className="text-emerald-700">
                    {formatDate(payroll.paid_at)}
                  </strong>
                </div>
              )}
            </div>
          </div>

          {/* Tabel Rincian Project */}
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Rincian Pekerjaan / Project
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10.5px]">
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-10">No</th>
                  <th className="py-2.5 px-3 border border-slate-300">
                    Nama Project / Pekerjaan
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-20">
                    Hari
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-right w-32">
                    Nominal / Hari
                  </th>
                  <th className="py-2.5 px-3 border border-slate-300 text-right w-36">
                    Subtotal
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={it.id} className="align-top">
                    <td className="py-2.5 px-2.5 border border-slate-300 text-center text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-300">
                      <p className="font-semibold text-slate-800">{it.project_name}</p>
                      {it.notes && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{it.notes}</p>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 text-center font-bold">
                      {formatDays(it.days)}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 text-right">
                      {fmtMoney(it.daily_rate, currency)}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-300 text-right font-bold text-slate-900">
                      {fmtMoney(it.line_total, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Ringkasan & Terbilang */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 mt-5 text-xs">
            <div className="sm:col-span-7 space-y-3">
              {currency === "Rp" && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Terbilang
                  </span>
                  <p className="font-semibold italic text-slate-800 mt-0.5">
                    &ldquo;{terbilangRupiah(payroll.net_salary)}&rdquo;
                  </p>
                </div>
              )}

              {payroll.notes && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Catatan
                  </span>
                  <p className="text-slate-700 mt-0.5 whitespace-pre-line">{payroll.notes}</p>
                </div>
              )}
            </div>

            <div className="sm:col-span-5">
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
                  <span className="text-slate-500">
                    Total Project ({formatDays(payroll.total_days)} hr)
                  </span>
                  <span className="font-semibold">
                    {fmtMoney(payroll.projects_total, currency)}
                  </span>
                </div>
                {Number(payroll.bonus) > 0 && (
                  <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 text-emerald-700">
                    <span>Bonus / Tambahan</span>
                    <span className="font-semibold">
                      +{fmtMoney(payroll.bonus, currency)}
                    </span>
                  </div>
                )}
                {Number(payroll.deduction) > 0 && (
                  <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 text-red-700">
                    <span>Potongan / Kasbon</span>
                    <span className="font-semibold">
                      -{fmtMoney(payroll.deduction, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between px-3.5 py-3 bg-brand-light/60 font-extrabold text-sm text-brand-active">
                  <span>GAJI BERSIH</span>
                  <span>{fmtMoney(payroll.net_salary, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Tanda Tangan */}
          <div className="grid grid-cols-2 gap-8 mt-10 pt-2 text-xs text-center">
            <div>
              <p className="text-slate-600">Diterima Oleh / Karyawan,</p>
              <div className="h-16" />
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {payroll.employee_name_snapshot}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Disetujui Oleh,</p>
              <div className="h-16 flex items-end justify-center my-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tandatangan.png"
                  alt={`Tanda tangan ${payroll.created_by_name}`}
                  className="h-16 w-auto max-w-[160px] object-contain mix-blend-multiply"
                />
              </div>
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {payroll.created_by_name}
              </p>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400 mt-8 pt-4 border-t border-dashed border-slate-200">
            Dokumen ini merupakan bukti pembayaran gaji resmi dari {settings.store_name}.
          </p>
        </div>
      </div>
    </div>
  );
}
