"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, MessageCircle, Printer, ShoppingCart } from "lucide-react";
import { fmtMoney, formatDateTime, PAYMENT_LABELS } from "@/lib/format";
import type {
  PaperSize,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
} from "@/types/database";

interface ReceiptViewProps {
  order: SalesOrder;
  items: SalesOrderItem[];
  settings: StoreSettings;
}

export function ReceiptView({ order, items, settings }: ReceiptViewProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>(
    settings.default_paper_size || "58mm"
  );

  const currency = settings.currency;
  const branch = order.branches;

  const waText = encodeURIComponent(
    [
      `*${settings.store_name}*`,
      branch ? branch.name : "",
      `No. Nota: ${order.invoice_number}`,
      `Tanggal: ${formatDateTime(order.created_at)}`,
      `Pelanggan: ${order.customer_name_snapshot}`,
      "----------------",
      ...items.map(
        (it) =>
          `${it.product_name_snapshot} (${it.qty}x ${fmtMoney(it.unit_price, currency)}) = ${fmtMoney(
            it.line_total,
            currency
          )}`
      ),
      "----------------",
      `TOTAL: ${fmtMoney(order.grand_total, currency)}`,
      `Bayar (${PAYMENT_LABELS[order.payment_method] ?? order.payment_method}): ${fmtMoney(
        order.amount_paid,
        currency
      )}`,
      `Kembali: ${fmtMoney(order.change_amount, currency)}`,
      "",
      settings.receipt_footer,
    ]
      .filter(Boolean)
      .join("\n")
  );

  return (
    <div className="space-y-5 fade-in">
      {/* Toolbar (hidden when printing) */}
      <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <Link
            href="/sales"
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Riwayat
          </Link>
          <Link
            href="/pos"
            className="px-3 py-2 rounded-xl bg-brand-light hover:bg-brand text-brand hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <ShoppingCart className="w-3.5 h-3.5" /> Transaksi Baru
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {(["58mm", "80mm"] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setPaperSize(sz)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  paperSize === sz
                    ? "bg-white text-brand shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                Thermal {sz}
              </button>
            ))}
          </div>

          <a
            href={`https://wa.me/?text=${waText}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
          >
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Struk
          </button>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex justify-center py-2">
        <div
          id="receipt-print-area"
          className={`bg-white shadow-card border border-slate-200 rounded-xl p-4 text-slate-900 ${
            paperSize === "58mm" ? "receipt-paper-58" : "receipt-paper-80"
          }`}
        >
          {/* Header Toko */}
          <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5">
            <h2 className="font-extrabold text-sm tracking-wide uppercase">
              {settings.store_name}
            </h2>
            {branch?.name && <p className="font-semibold">{branch.name}</p>}
            {branch?.address && <p className="text-[10px]">{branch.address}</p>}
            {branch?.phone && <p className="text-[10px]">Telp: {branch.phone}</p>}
          </div>

          {/* Info Transaksi */}
          <div className="space-y-0.5 text-[10.5px] border-b border-dashed border-slate-400 pb-2 mb-2">
            <div className="flex justify-between gap-2">
              <span>No:</span>
              <span className="font-bold">{order.invoice_number}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Tgl:</span>
              <span>{formatDateTime(order.created_at)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Kasir:</span>
              <span>{order.cashier_name_snapshot}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>Plg:</span>
              <span>{order.customer_name_snapshot}</span>
            </div>
            {order.status === "void" && (
              <div className="text-center font-bold border border-black mt-1 py-0.5">
                *** TRANSAKSI VOID ***
              </div>
            )}
          </div>

          {/* Daftar Item */}
          <div className="space-y-1.5 border-b border-dashed border-slate-400 pb-2 mb-2">
            {items.map((it) => (
              <div key={it.id}>
                <div className="font-bold">{it.product_name_snapshot}</div>
                <div className="flex justify-between gap-2 text-[10.5px]">
                  <span>
                    {it.qty} x {fmtMoney(it.unit_price, currency)}
                    {it.discount_per_unit > 0
                      ? ` (-${fmtMoney(it.discount_per_unit, currency)})`
                      : ""}
                  </span>
                  <span className="font-semibold">
                    {fmtMoney(it.line_total, currency)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Total */}
          <div className="space-y-0.5 text-[10.5px] border-b border-dashed border-slate-400 pb-2 mb-2">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{fmtMoney(order.sub_total, currency)}</span>
            </div>
            {order.discount_total > 0 && (
              <div className="flex justify-between">
                <span>Diskon</span>
                <span>-{fmtMoney(order.discount_total, currency)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Pajak</span>
              <span>{fmtMoney(order.tax_total, currency)}</span>
            </div>
            <div className="flex justify-between font-extrabold text-xs pt-1 border-t border-dotted border-slate-400">
              <span>TOTAL</span>
              <span>{fmtMoney(order.grand_total, currency)}</span>
            </div>
            <div className="flex justify-between pt-0.5">
              <span>Bayar ({PAYMENT_LABELS[order.payment_method] ?? order.payment_method})</span>
              <span>{fmtMoney(order.amount_paid, currency)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Kembali</span>
              <span>{fmtMoney(order.change_amount, currency)}</span>
            </div>
          </div>

          {order.notes && (
            <p className="text-[10px] italic mb-2 border-b border-dashed border-slate-400 pb-2">
              Catatan: {order.notes}
            </p>
          )}

          <p className="text-center text-[10px] pt-1 whitespace-pre-line">
            {settings.receipt_footer}
          </p>
        </div>
      </div>
    </div>
  );
}
