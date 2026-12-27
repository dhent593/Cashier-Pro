"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Trash2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtCompact,
  fmtMoney,
  formatDate,
  QUOTATION_STATUS_LABELS,
} from "@/lib/format";
import { normalizeWaPhone } from "@/lib/receipt";
import {
  buildQuotationText,
  isQuotationExpired,
} from "@/components/quotations/quotation-letter";
import { ConvertQuotationModal } from "@/components/quotations/convert-quotation-modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Quotation, StoreSettings } from "@/types/database";

interface QuotationsClientProps {
  initialQuotations: Quotation[];
  settings: StoreSettings;
  activeBranchName: string;
}

export function QuotationsClient({
  initialQuotations,
  settings,
  activeBranchName,
}: QuotationsClientProps) {
  const currency = settings.currency;
  const [quotations, setQuotations] = useState<Quotation[]>(initialQuotations);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [convertTarget, setConvertTarget] = useState<Quotation | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Quotation | null>(null);

  const stats = useMemo(() => {
    let pending = 0;
    let converted = 0;
    let pipeline = 0;
    for (const q of quotations) {
      if (q.status === "converted" || q.status === "approved") converted += 1;
      else if (q.status !== "rejected" && !isQuotationExpired(q)) {
        pending += 1;
        pipeline += Number(q.grand_total) || 0;
      }
    }
    return { total: quotations.length, pending, converted, pipeline };
  }, [quotations]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return quotations.filter((q) => {
      const expired = isQuotationExpired(q);
      if (statusFilter === "expired" && !expired) return false;
      if (statusFilter !== "all" && statusFilter !== "expired" && q.status !== statusFilter) {
        return false;
      }
      if (!kw) return true;
      return (
        q.quotation_number.toLowerCase().includes(kw) ||
        q.customer_name_snapshot.toLowerCase().includes(kw) ||
        q.subject.toLowerCase().includes(kw)
      );
    });
  }, [quotations, search, statusFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("quotations")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) {
      toast.error(error.message);
    } else {
      setQuotations((prev) => prev.filter((q) => q.id !== deleteTarget.id));
      toast.success(`Penawaran ${deleteTarget.quotation_number} dihapus`);
    }
    setDeleteTarget(null);
  };

  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 fade-in">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Total Penawaran</span>
            <div className="w-9 h-9 rounded-full bg-brand-light text-brand flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.total}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">{activeBranchName}</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Aktif / Menunggu</span>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.pending}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Belum dikonversi</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Disetujui / Nota</span>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.converted}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Berhasil deal</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Nilai Pipeline</span>
            <div className="w-9 h-9 rounded-full bg-brand-light text-brand-active flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">
            {fmtCompact(stats.pipeline, currency)}
          </p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Penawaran aktif</p>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shrink-0">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari no. surat, pelanggan, perihal..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="all">Semua Status</option>
              <option value="draft">Draft</option>
              <option value="sent">Terkirim</option>
              <option value="approved">Disetujui</option>
              <option value="converted">Jadi Nota</option>
              <option value="rejected">Ditolak</option>
              <option value="expired">Kedaluwarsa</option>
            </select>
          </div>

          <Link
            href="/quotations/new"
            className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> Buat Penawaran
          </Link>
        </div>

        <div className="flex-1 min-h-0 overflow-auto max-h-[60vh] md:max-h-none">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-3">No. Surat</th>
                <th className="py-3 px-3">Tanggal</th>
                <th className="py-3 px-3">Pelanggan</th>
                <th className="py-3 px-3">Perihal</th>
                <th className="py-3 px-3">Berlaku s/d</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length ? (
                filtered.map((q) => {
                  const expired = isQuotationExpired(q);
                  const phone = normalizeWaPhone(
                    q.customers?.phone || q.customer_phone_snapshot
                  );
                  const waText = encodeURIComponent(
                    buildQuotationText(q, q.quotation_items ?? [], settings)
                  );
                  const waUrl = phone
                    ? `https://wa.me/${phone}?text=${waText}`
                    : `https://wa.me/?text=${waText}`;

                  const badgeCls = expired
                    ? "bg-red-50 text-red-700"
                    : q.status === "converted" || q.status === "approved"
                    ? "bg-emerald-50 text-emerald-700"
                    : q.status === "rejected"
                    ? "bg-slate-100 text-slate-600"
                    : q.status === "sent"
                    ? "bg-sky-50 text-sky-700"
                    : "bg-amber-50 text-amber-700";

                  return (
                    <tr key={q.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3 font-mono text-xs font-bold text-brand">
                        <Link href={`/quotations/${q.id}`} className="hover:underline">
                          {q.quotation_number}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-500">
                        {formatDate(q.created_at)}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {q.customer_name_snapshot}
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-600 max-w-[220px] truncate">
                        {q.subject}
                      </td>
                      <td
                        className={`py-3 px-3 text-xs font-medium ${
                          expired ? "text-red-600 font-bold" : "text-slate-600"
                        }`}
                      >
                        {formatDate(q.valid_until)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-slate-800">
                        {fmtMoney(q.grand_total, currency)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeCls}`}
                        >
                          {expired
                            ? "Kedaluwarsa"
                            : QUOTATION_STATUS_LABELS[q.status] ?? q.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {q.status !== "converted" && (
                            <button
                              type="button"
                              onClick={() => setConvertTarget(q)}
                              title="Konversi ke Nota"
                              className="px-2 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-xs font-bold inline-flex items-center gap-1 transition"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span className="hidden xl:inline">Jadi Nota</span>
                            </button>
                          )}
                          <Link
                            href={`/quotations/${q.id}`}
                            title="Lihat / Cetak Surat"
                            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-brand inline-flex items-center justify-center transition"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </Link>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Kirim WA"
                            className="w-8 h-8 rounded-lg hover:bg-emerald-50 text-emerald-600 inline-flex items-center justify-center transition"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(q)}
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
                    Belum ada surat penawaran harga.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ConvertQuotationModal
        open={Boolean(convertTarget)}
        quotation={convertTarget}
        items={convertTarget?.quotation_items ?? []}
        currency={currency}
        onClose={() => setConvertTarget(null)}
        onConverted={(qId, orderId) =>
          setQuotations((prev) =>
            prev.map((q) =>
              q.id === qId
                ? { ...q, status: "converted", converted_order_id: orderId }
                : q
            )
          )
        }
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Surat Penawaran"
        message={`Hapus surat penawaran ${deleteTarget?.quotation_number}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
