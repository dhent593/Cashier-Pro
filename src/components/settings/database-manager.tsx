"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  RefreshCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  downloadBackupCsv,
  downloadBackupExcel,
  downloadBackupJson,
  downloadBackupPdf,
  downloadBackupSql,
  type BackupSnapshot,
} from "@/lib/backup-export";
import { Modal } from "@/components/ui/modal";

const MONTHS = [
  { val: 1, label: "Januari" },
  { val: 2, label: "Februari" },
  { val: 3, label: "Maret" },
  { val: 4, label: "April" },
  { val: 5, label: "Mei" },
  { val: 6, label: "Juni" },
  { val: 7, label: "Juli" },
  { val: 8, label: "Agustus" },
  { val: 9, label: "September" },
  { val: 10, label: "Oktober" },
  { val: 11, label: "November" },
  { val: 12, label: "Desember" },
];

export function DatabaseManager() {
  const router = useRouter();
  const now = new Date();
  const currentYear = now.getFullYear();
  const years = Array.from({ length: 8 }, (_, i) => currentYear - i);

  // Backup state
  const [bkMode, setBkMode] = useState<"all" | "month" | "year">("month");
  const [bkYear, setBkYear] = useState(currentYear);
  const [bkMonth, setBkMonth] = useState(now.getMonth() + 1);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);

  // Purge period state
  const [pgMode, setPgMode] = useState<"month" | "year">("month");
  const [pgYear, setPgYear] = useState(currentYear);
  const [pgMonth, setPgMonth] = useState(now.getMonth() + 1);
  const [checkingCounts, setCheckingCounts] = useState(false);
  const [purgePreview, setPurgePreview] = useState<{
    confirmToken: string;
    counts: {
      sales_orders: number;
      unpaid_tempo_orders?: number;
      purchase_orders: number;
      stock_movements: number;
      quotations?: number;
      payroll_records?: number;
    };
  } | null>(null);
  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState("");
  const [purging, setPurging] = useState(false);

  // Reset DB state
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [includeMaster, setIncludeMaster] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);

  const handleBackup = async (format: "xlsx" | "csv" | "pdf" | "json" | "sql") => {
    setExportingFmt(format);
    try {
      const qs = new URLSearchParams({
        mode: bkMode,
        year: String(bkYear),
        month: String(bkMonth),
      });
      const res = await fetch(`/api/admin/backup?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengambil data backup.");
        return;
      }

      const snapshot = json as BackupSnapshot;
      if (format === "xlsx") await downloadBackupExcel(snapshot);
      else if (format === "csv") downloadBackupCsv(snapshot);
      else if (format === "pdf") await downloadBackupPdf(snapshot);
      else if (format === "json") downloadBackupJson(snapshot);
      else downloadBackupSql(snapshot);

      toast.success(`Backup ${format.toUpperCase()} (${snapshot.meta.periodLabel}) berhasil diunduh!`);
    } catch {
      toast.error("Terjadi gangguan saat memproses backup.");
    } finally {
      setExportingFmt(null);
    }
  };

  const handleCheckPurge = async () => {
    setCheckingCounts(true);
    try {
      const qs = new URLSearchParams({
        mode: pgMode,
        year: String(pgYear),
        month: String(pgMonth),
      });
      const res = await fetch(`/api/admin/database?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengecek jumlah data.");
      } else {
        setPurgePreview(json);
        setPurgeConfirmText("");
      }
    } finally {
      setCheckingCounts(false);
    }
  };

  const handleExecutePurge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purgePreview) return;
    setPurging(true);
    try {
      const res = await fetch("/api/admin/database", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "purge_period",
          mode: pgMode,
          year: pgYear,
          month: pgMonth,
          confirmText: purgeConfirmText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menghapus data periode.");
      } else {
        toast.success(
          `Berhasil menghapus ${json.deleted.sales_orders} penjualan, ${json.deleted.purchase_orders} PO, ${json.deleted.quotations ?? 0} penawaran, ${json.deleted.payroll_records ?? 0} slip gaji, dan ${json.deleted.stock_movements} mutasi stok.`
        );
        setPurgeModalOpen(false);
        setPurgePreview(null);
        setPurgeConfirmText("");
        router.refresh();
      }
    } finally {
      setPurging(false);
    }
  };

  const handleExecuteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetting(true);
    try {
      const res = await fetch("/api/admin/database", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_all",
          includeMaster,
          confirmText: resetConfirmText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mereset database.");
      } else {
        toast.success(
          includeMaster
            ? "Database transaksi & master data berhasil dikosongkan!"
            : "Seluruh data transaksi & mutasi stok berhasil dikosongkan!"
        );
        setResetModalOpen(false);
        setResetConfirmText("");
        setIncludeMaster(false);
        router.refresh();
      }
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. BACKUP & EXPORT DATABASE */}
      <div className="bg-white rounded-2xl shadow-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Backup & Export Database</h3>
            <p className="text-xs text-slate-400">
              Unduh salinan data per bulan, per tahun, atau keseluruhan dalam berbagai format.
            </p>
          </div>
        </div>

        {/* Filter Periode Backup */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-3 inline-flex rounded-xl bg-slate-100 p-1 w-fit">
            {(
              [
                { id: "month", label: "Per Bulan" },
                { id: "year", label: "Per Tahun" },
                { id: "all", label: "Semua Data" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBkMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  bkMode === m.id
                    ? "bg-white text-brand-active shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {bkMode === "month" && (
            <select
              value={bkMonth}
              onChange={(e) => setBkMonth(Number(e.target.value))}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {MONTHS.map((m) => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>
          )}

          {bkMode !== "all" && (
            <select
              value={bkYear}
              onChange={(e) => setBkYear(Number(e.target.value))}
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Tombol Format Export */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 pt-1">
          {(
            [
              {
                id: "xlsx",
                label: "Excel",
                ext: ".xlsx",
                icon: FileSpreadsheet,
                cls: "hover:border-emerald-400 hover:bg-emerald-50 text-emerald-700",
              },
              {
                id: "csv",
                label: "CSV",
                ext: ".csv",
                icon: Download,
                cls: "hover:border-sky-400 hover:bg-sky-50 text-sky-700",
              },
              {
                id: "pdf",
                label: "PDF",
                ext: ".pdf",
                icon: FileText,
                cls: "hover:border-red-400 hover:bg-red-50 text-red-700",
              },
              {
                id: "json",
                label: "Database",
                ext: ".json",
                icon: FileJson,
                cls: "hover:border-amber-400 hover:bg-amber-50 text-amber-700",
              },
              {
                id: "sql",
                label: "SQL Dump",
                ext: ".sql",
                icon: FileCode2,
                cls: "hover:border-slate-500 hover:bg-slate-100 text-slate-700",
              },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              disabled={exportingFmt !== null}
              onClick={() => handleBackup(f.id)}
              className={`p-3 rounded-xl border border-slate-200 bg-white transition flex flex-col items-center justify-center gap-1 disabled:opacity-50 ${f.cls}`}
            >
              <f.icon className="w-5 h-5" />
              <span className="text-xs font-bold">
                {exportingFmt === f.id ? "Memproses..." : f.label}
              </span>
              <span className="text-[10px] font-mono opacity-70">{f.ext}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 2. HAPUS DATA LAMA PER BULAN / TAHUN */}
      <div className="bg-white rounded-2xl shadow-card p-5 sm:p-6 border border-amber-200/80 space-y-4">
        <div className="flex items-start gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Hapus Data Periode Tertentu
            </h3>
            <p className="text-xs text-slate-500">
              Bersihkan riwayat <strong>Penjualan, Cicilan, PO, dan Mutasi Stok</strong> pada
              bulan/tahun lama agar storage tetap ringan. <em>Data master barang, pelanggan,
              vendor, cabang & akun tetap aman.</em>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: "month", label: "Per Bulan" },
                { id: "year", label: "Per Tahun" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPgMode(m.id);
                  setPurgePreview(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  pgMode === m.id
                    ? "bg-white text-amber-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {pgMode === "month" && (
            <select
              value={pgMonth}
              onChange={(e) => {
                setPgMonth(Number(e.target.value));
                setPurgePreview(null);
              }}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {MONTHS.map((m) => (
                <option key={m.val} value={m.val}>
                  {m.label}
                </option>
              ))}
            </select>
          )}

          <select
            value={pgYear}
            onChange={(e) => {
              setPgYear(Number(e.target.value));
              setPurgePreview(null);
            }}
            className="px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={checkingCounts}
            onClick={handleCheckPurge}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition disabled:opacity-50"
          >
            {checkingCounts ? "Mengecek..." : "Cek Jumlah Data"}
          </button>
        </div>

        {purgePreview && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-amber-900 space-y-0.5">
              <p className="font-bold">
                Ditemukan pada periode{" "}
                <span className="font-mono">{purgePreview.confirmToken.replace("HAPUS ", "")}</span>:
              </p>
              <p>
                {purgePreview.counts.sales_orders} Transaksi Penjualan ·{" "}
                {purgePreview.counts.purchase_orders} PO ·{" "}
                {purgePreview.counts.quotations ?? 0} Penawaran ·{" "}
                {purgePreview.counts.payroll_records ?? 0} Slip Gaji ·{" "}
                {purgePreview.counts.stock_movements} Mutasi Stok
              </p>
              {(purgePreview.counts.unpaid_tempo_orders ?? 0) > 0 && (
                <p className="text-red-700 font-bold mt-1">
                  Perhatian: terdapat {purgePreview.counts.unpaid_tempo_orders} nota tempo
                  yang belum lunas pada periode ini!
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={
                purgePreview.counts.sales_orders === 0 &&
                purgePreview.counts.purchase_orders === 0 &&
                purgePreview.counts.stock_movements === 0 &&
                (purgePreview.counts.quotations ?? 0) === 0 &&
                (purgePreview.counts.payroll_records ?? 0) === 0
              }
              onClick={() => setPurgeModalOpen(true)}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition shrink-0 disabled:opacity-40"
            >
              Hapus Periode Ini
            </button>
          </div>
        )}
      </div>

      {/* 3. ZONA BAHAYA: RESET DATABASE */}
      <div className="bg-white rounded-2xl shadow-card p-5 sm:p-6 border border-red-200 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h3 className="text-base font-bold text-red-700">
              Zona Bahaya — Reset Database
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Kosongkan seluruh data operasional (atau sekaligus master barang, pelanggan &
              vendor). <strong>Pastikan sudah mengunduh Backup terlebih dahulu!</strong> Akun
              login & data cabang tetap dipertahankan agar Anda tidak terkunci keluar.
            </p>
          </div>
        </div>
        <div className="pt-1 flex justify-end">
          <button
            type="button"
            onClick={() => {
              setResetConfirmText("");
              setIncludeMaster(false);
              setResetModalOpen(true);
            }}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5"
          >
            <RefreshCcw className="w-3.5 h-3.5" /> Reset Database
          </button>
        </div>
      </div>

      {/* MODAL KONFIRMASI HAPUS PERIODE */}
      <Modal
        open={purgeModalOpen}
        onClose={() => setPurgeModalOpen(false)}
        title="Konfirmasi Hapus Data Periode"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleExecutePurge} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Tindakan ini akan menghapus permanen seluruh transaksi penjualan, cicilan, PO, dan
            mutasi stok pada periode tersebut. Data tidak dapat dikembalikan jika Anda belum
            melakukan backup.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ketik <code className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">{purgePreview?.confirmToken}</code> untuk konfirmasi:
            </label>
            <input
              type="text"
              required
              autoFocus
              value={purgeConfirmText}
              onChange={(e) => setPurgeConfirmText(e.target.value)}
              placeholder={purgePreview?.confirmToken}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono uppercase"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPurgeModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={
                purging ||
                purgeConfirmText.trim().toUpperCase() !== purgePreview?.confirmToken
              }
              className="px-5 py-2 rounded-xl text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
            >
              {purging ? "Menghapus..." : "Hapus Permanen"}
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL KONFIRMASI RESET DATABASE */}
      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Konfirmasi Reset Database"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleExecuteReset} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Seluruh transaksi penjualan, detail item, cicilan tempo, purchase order, dan
            riwayat mutasi stok akan dikosongkan. Akun Owner/karyawan, cabang, dan pengaturan
            toko tetap aman.
          </p>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-red-50 border border-red-200 cursor-pointer text-xs text-red-800">
            <input
              type="checkbox"
              checked={includeMaster}
              onChange={(e) => setIncludeMaster(e.target.checked)}
              className="mt-0.5 rounded border-red-300 text-red-600"
            />
            <span>
              <strong>Kosongkan semua (termasuk master data):</strong> ikut hapus seluruh
              produk, kategori, stok cabang, pelanggan, dan vendor.
            </span>
          </label>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ketik <code className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">RESET DATABASE</code> untuk konfirmasi:
            </label>
            <input
              type="text"
              required
              autoFocus
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
              placeholder="RESET DATABASE"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono uppercase"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={
                resetting || resetConfirmText.trim().toUpperCase() !== "RESET DATABASE"
              }
              className="px-5 py-2 rounded-xl text-sm font-bold bg-red-600 hover:bg-red-700 text-white disabled:opacity-50"
            >
              {resetting ? "Mereset..." : "Ya, Reset Sekarang"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
