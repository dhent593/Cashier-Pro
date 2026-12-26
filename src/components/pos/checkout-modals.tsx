"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  MessageCircle,
  Printer,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { ReceiptPaper } from "@/components/receipt/receipt-paper";
import { buildReceiptText, buildReceiptWaUrl } from "@/lib/receipt";
import { fmtMoney, PAYMENT_LABELS } from "@/lib/format";
import type {
  CurrencySymbol,
  PaperSize,
  PaymentMethod,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
} from "@/types/database";

interface CheckoutConfirmModalProps {
  open: boolean;
  loading: boolean;
  customerName: string;
  itemCount: number;
  paymentMethod: PaymentMethod;
  grandTotal: number;
  amountPaid: number;
  change: number;
  currency: CurrencySymbol;
  onCancel: () => void;
  onConfirm: () => void;
}

export function CheckoutConfirmModal({
  open,
  loading,
  customerName,
  itemCount,
  paymentMethod,
  grandTotal,
  amountPaid,
  change,
  currency,
  onCancel,
  onConfirm,
}: CheckoutConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (!loading) onCancel();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!loading) onConfirm();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel, onConfirm]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 no-print"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden fade-in">
        <div className="px-6 py-4 bg-brand-light/60 border-b border-brand/15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">
                Konfirmasi Pembayaran
              </h3>
              <p className="text-[11px] text-slate-500">
                Tekan <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[10px]">Enter</kbd> untuk simpan & tampilkan nota
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="w-8 h-8 rounded-full hover:bg-white/70 text-slate-500 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Pelanggan</span>
              <strong className="text-slate-800">{customerName}</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Jumlah Item</span>
              <strong className="text-slate-800">{itemCount} item</strong>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Metode Bayar</span>
              <strong className="text-slate-800">
                {PAYMENT_LABELS[paymentMethod] ?? paymentMethod}
              </strong>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
            <div className="flex justify-between items-baseline">
              <span className="text-xs font-semibold text-slate-500">
                Total Tagihan
              </span>
              <span className="text-2xl font-extrabold text-brand-active">
                {fmtMoney(grandTotal, currency)}
              </span>
            </div>
            <div className="flex justify-between text-xs pt-2 border-t border-slate-200">
              <span className="text-slate-500">Nominal Bayar</span>
              <strong className="text-slate-800">
                {fmtMoney(amountPaid, currency)}
              </strong>
            </div>
            <div className="flex justify-between text-sm font-extrabold text-emerald-700">
              <span>Kembalian</span>
              <span>{fmtMoney(change, currency)}</span>
            </div>
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition disabled:opacity-50"
            >
              Batal (Esc)
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onConfirm}
              autoFocus
              className="flex-1 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-bold shadow-md shadow-brand/25 transition disabled:opacity-60"
            >
              {loading ? "Menyimpan..." : "Ya, Simpan & Nota (Enter)"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ReceiptPreviewModalProps {
  open: boolean;
  order: SalesOrder | null;
  items: SalesOrderItem[];
  settings: StoreSettings;
  customerPhone?: string | null;
  onClose: () => void;
}

export function ReceiptPreviewModal({
  open,
  order,
  items,
  settings,
  customerPhone,
  onClose,
}: ReceiptPreviewModalProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>(
    settings.default_paper_size || "58mm"
  );

  useEffect(() => {
    setPaperSize(settings.default_paper_size || "58mm");
  }, [settings.default_paper_size, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !order) return null;

  const waUrl = buildReceiptWaUrl(order, items, settings, customerPhone);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(order, items, settings));
      toast.success("Teks nota berhasil disalin");
    } catch {
      toast.error("Gagal menyalin teks nota");
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4 overflow-y-auto print-modal-root"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg my-auto overflow-hidden fade-in print-modal-root">
        {/* Header sukses (hidden when printing) */}
        <div className="px-5 py-4 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-emerald-900 truncate">
                Transaksi Berhasil — {order.invoice_number}
              </h3>
              <p className="text-xs font-extrabold text-emerald-700">
                Kembalian: {fmtMoney(order.change_amount, settings.currency)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full hover:bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0"
            title="Tutup & Transaksi Baru (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Ukuran Kertas + Tombol Aksi */}
        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 no-print">
          <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5">
            {(["58mm", "80mm"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  paperSize === sz
                    ? "bg-brand text-white"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {sz}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleCopy}
              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              <Copy className="w-3.5 h-3.5" /> Salin
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 rounded-lg bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1 shadow-sm transition"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        {/* Preview Struk Thermal */}
        <div className="p-5 flex justify-center bg-slate-100/70 max-h-[58vh] overflow-y-auto print-modal-root">
          <ReceiptPaper
            order={order}
            items={items}
            settings={settings}
            paperSize={paperSize}
          />
        </div>

        {/* Footer Tutup */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex justify-end bg-white no-print">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-bold transition"
          >
            Tutup & Transaksi Baru (Esc)
          </button>
        </div>
      </div>
    </div>
  );
}
