"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Ban, Download, FilePlus2, Plus, Printer, Search, Wallet } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatDate,
  formatDateTime,
  PAYMENT_LABELS,
  PAYMENT_STATUS_LABELS,
  toCsvValue,
} from "@/lib/format";
import { getOrderRemaining, isOrderOverdue } from "@/lib/receipt";
import { Modal } from "@/components/ui/modal";
import { SettlePaymentModal } from "@/components/receivables/settle-payment-modal";
import type {
  CurrencySymbol,
  PaymentStatus,
  SalesOrder,
  UserRole,
} from "@/types/database";

interface SalesClientProps {
  initialOrders: SalesOrder[];
  activeBranchName: string;
  currency: CurrencySymbol;
  role: UserRole;
}

export function SalesClient({
  initialOrders,
  activeBranchName,
  currency,
  role,
}: SalesClientProps) {
  const canVoid = ["owner", "admin"].includes(role);

  const [orders, setOrders] = useState<SalesOrder[]>(initialOrders);
  const [search, setSearch] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [payStatusFilter, setPayStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [voidTarget, setVoidTarget] = useState<SalesOrder | null>(null);
  const [voidReason, setVoidReason] = useState("");
  const [voiding, setVoiding] = useState(false);
  const [settleTarget, setSettleTarget] = useState<SalesOrder | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchQ =
        !q ||
        o.invoice_number.toLowerCase().includes(q) ||
        o.customer_name_snapshot.toLowerCase().includes(q) ||
        o.cashier_name_snapshot.toLowerCase().includes(q);
      const matchPay = paymentFilter === "all" || o.payment_method === paymentFilter;
      const matchStatus = statusFilter === "all" || o.status === statusFilter;
      const ps = o.payment_status ?? "paid";
      const matchPayStatus = payStatusFilter === "all" || ps === payStatusFilter;
      const day = o.created_at.slice(0, 10);
      const matchFrom = !dateFrom || day >= dateFrom;
      const matchTo = !dateTo || day <= dateTo;
      return matchQ && matchPay && matchStatus && matchPayStatus && matchFrom && matchTo;
    });
  }, [orders, search, paymentFilter, statusFilter, payStatusFilter, dateFrom, dateTo]);

  const handleVoid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTarget) return;
    setVoiding(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("void_sales_order", {
      p_order_id: voidTarget.id,
      p_reason: voidReason.trim(),
    });
    if (error) {
      toast.error(error.message);
    } else {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === voidTarget.id
            ? { ...o, status: "void", void_reason: voidReason.trim() || "Dibatalkan" }
            : o
        )
      );
      toast.success(`Transaksi ${voidTarget.invoice_number} dibatalkan & stok dikembalikan.`);
      setVoidTarget(null);
      setVoidReason("");
    }
    setVoiding(false);
  };

  const handleExportCsv = () => {
    const header = [
      "No. Nota",
      "Tanggal",
      "Pelanggan",
      "Kasir",
      "Metode",
      "Subtotal",
      "Diskon",
      "Pajak",
      "Grand Total",
      "Profit",
      "Status",
    ];
    const rows = filtered.map((o) => [
      o.invoice_number,
      formatDateTime(o.created_at),
      o.customer_name_snapshot,
      o.cashier_name_snapshot,
      PAYMENT_LABELS[o.payment_method] ?? o.payment_method,
      o.sub_total,
      o.discount_total,
      o.tax_total,
      o.grand_total,
      o.total_profit,
      o.status,
    ]);
    const csv = [header, ...rows].map((r) => r.map(toCsvValue).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `penjualan-${activeBranchName.replace(/\s+/g, "-").toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col md:h-full md:min-h-0 fade-in">
      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col gap-4">
        <div className="flex flex-col gap-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari no. nota, pelanggan, kasir..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <Link
                href="/receipts/new"
                className="px-3.5 py-2 rounded-xl bg-brand-light hover:bg-brand text-brand hover:text-white text-xs font-semibold transition inline-flex items-center gap-1.5"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> Buat Nota
              </Link>
              <Link
                href="/pos"
                className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm transition inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Kasir
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="all">Semua Metode</option>
              <option value="cash">Cash</option>
              <option value="transfer">Transfer</option>
              <option value="qris">QRIS</option>
              <option value="tempo">Tempo</option>
            </select>
            <select
              value={payStatusFilter}
              onChange={(e) => setPayStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="all">Status Bayar</option>
              <option value="paid">Lunas</option>
              <option value="partial">DP / Sebagian</option>
              <option value="unpaid">Belum Lunas</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
            >
              <option value="all">Status Order</option>
              <option value="completed">Selesai</option>
              <option value="void">Void / Batal</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white min-w-0"
              title="Dari tanggal"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white min-w-0"
              title="Sampai tanggal"
            />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-3">No. Nota</th>
                <th className="py-3 px-3">Waktu</th>
                <th className="py-3 px-3">Pelanggan</th>
                <th className="py-3 px-3">Kasir</th>
                <th className="py-3 px-3">Bayar</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length ? (
                filtered.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3">
                      <span className="font-mono font-semibold text-brand text-xs">
                        {o.invoice_number}
                      </span>
                      {o.is_manual_receipt && (
                        <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px]">
                          Manual
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {formatDateTime(o.created_at)}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-800">
                      {o.customer_name_snapshot}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {o.cashier_name_snapshot}
                    </td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                        {PAYMENT_LABELS[o.payment_method] ?? o.payment_method}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-bold text-slate-800">
                      {fmtMoney(o.grand_total, currency)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {o.status === "void" ? (
                        <span
                          title={o.void_reason ?? ""}
                          className="px-2.5 py-1 rounded-full bg-red-50 text-red-600 text-xs font-semibold"
                        >
                          Void
                        </span>
                      ) : (o.payment_status ?? "paid") === "paid" ? (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          Lunas
                        </span>
                      ) : (
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                              o.payment_status === "partial"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-red-50 text-red-600"
                            }`}
                          >
                            {PAYMENT_STATUS_LABELS[o.payment_status ?? "unpaid"]}
                          </span>
                          {o.due_date && (
                            <span
                              className={`text-[10px] font-medium ${
                                isOrderOverdue(o) ? "text-red-600 font-bold" : "text-slate-400"
                              }`}
                            >
                              JT {formatDate(o.due_date)}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      {o.status === "completed" &&
                        (o.payment_status ?? "paid") !== "paid" &&
                        getOrderRemaining(o) > 0 && (
                          <button
                            type="button"
                            onClick={() => setSettleTarget(o)}
                            title="Lunasi / Cicil Nota"
                            className="w-8 h-8 rounded-lg hover:bg-emerald-50 text-emerald-600 inline-flex items-center justify-center transition"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                          </button>
                        )}
                      <Link
                        href={
                          o.payment_method === "tempo" || o.is_manual_receipt
                            ? `/sales/${o.id}/receipt?format=a4`
                            : `/sales/${o.id}/receipt`
                        }
                        title="Cetak Nota / Surat"
                        className="w-8 h-8 rounded-lg hover:bg-brand-light text-slate-500 hover:text-brand inline-flex items-center justify-center transition"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </Link>
                      {canVoid && o.status === "completed" && (
                        <button
                          type="button"
                          onClick={() => setVoidTarget(o)}
                          title="Void / Batalkan Transaksi"
                          className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400 text-sm">
                    Belum ada transaksi penjualan yang sesuai filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={`Void Transaksi — ${voidTarget?.invoice_number ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleVoid} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Transaksi akan ditandai <strong>Void</strong> dan seluruh stok produk terkait akan
            dikembalikan secara otomatis ke cabang asal.
          </p>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Alasan Pembatalan *
            </label>
            <input
              type="text"
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Contoh: Salah input item / retur pelanggan"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={voiding}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-red-600 hover:bg-red-700 text-white disabled:opacity-60"
            >
              {voiding ? "Memproses..." : "Void & Kembalikan Stok"}
            </button>
          </div>
        </form>
      </Modal>
      <SettlePaymentModal
        open={Boolean(settleTarget)}
        order={settleTarget}
        currency={currency}
        onClose={() => setSettleTarget(null)}
        onSettled={(updated) => {
          setOrders((prev) =>
            prev.map((o) =>
              o.id === updated.order_id
                ? {
                    ...o,
                    amount_paid: updated.amount_paid,
                    payment_status: updated.payment_status as PaymentStatus,
                  }
                : o
            )
          );
        }}
      />
    </div>
  );
}
