"use client";

import { fmtMoney, formatDate, formatDateTime, PAYMENT_LABELS } from "@/lib/format";
import { STORE_SERVICES_TAGLINE } from "@/lib/branding";
import { getOrderRemaining } from "@/lib/receipt";
import type {
  PaperSize,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
} from "@/types/database";

interface ReceiptPaperProps {
  order: SalesOrder;
  items: SalesOrderItem[];
  settings: StoreSettings;
  paperSize: PaperSize;
  id?: string;
}

export function ReceiptPaper({
  order,
  items,
  settings,
  paperSize,
  id = "receipt-print-area",
}: ReceiptPaperProps) {
  const currency = settings.currency;
  const branch = order.branches;
  const isTempo = order.payment_method === "tempo";
  const remaining = getOrderRemaining(order);

  return (
    <div
      id={id}
      className={`bg-white shadow-card border border-slate-200 rounded-xl p-4 text-slate-900 ${
        paperSize === "58mm" ? "receipt-paper-58" : "receipt-paper-80"
      }`}
    >
      {/* Header Toko */}
      <div className="text-center border-b border-dashed border-slate-400 pb-2.5 mb-2.5">
        <h2 className="font-extrabold text-sm tracking-wide uppercase">
          {settings.store_name}
        </h2>
        <p className="text-[8.5px] font-semibold tracking-tight leading-tight mt-0.5 mb-1 break-words">
          {STORE_SERVICES_TAGLINE}
        </p>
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
          <span className="text-right">{order.customer_name_snapshot}</span>
        </div>
        {isTempo && order.due_date && (
          <div className="flex justify-between gap-2 font-bold">
            <span>Tempo s/d:</span>
            <span>{formatDate(order.due_date)}</span>
          </div>
        )}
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
        {isTempo ? (
          <>
            <div className="flex justify-between pt-0.5">
              <span>DP / Terbayar</span>
              <span>{fmtMoney(order.amount_paid, currency)}</span>
            </div>
            <div className="flex justify-between font-extrabold">
              <span>{remaining > 0 ? "SISA TAGIHAN" : "STATUS"}</span>
              <span>{remaining > 0 ? fmtMoney(remaining, currency) : "LUNAS"}</span>
            </div>
          </>
        ) : (
          <>
            <div className="flex justify-between pt-0.5">
              <span>
                Bayar ({PAYMENT_LABELS[order.payment_method] ?? order.payment_method})
              </span>
              <span>{fmtMoney(order.amount_paid, currency)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Kembali</span>
              <span>{fmtMoney(order.change_amount, currency)}</span>
            </div>
          </>
        )}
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
  );
}
