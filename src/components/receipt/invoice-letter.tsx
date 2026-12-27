"use client";

import { fmtMoney, formatDate, formatDateTime, PAYMENT_LABELS } from "@/lib/format";
import { STORE_SERVICES_TAGLINE } from "@/lib/branding";
import { getOrderRemaining } from "@/lib/receipt";
import { terbilangRupiah } from "@/lib/terbilang";
import type {
  OrderPayment,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
} from "@/types/database";

interface InvoiceLetterProps {
  order: SalesOrder;
  items: SalesOrderItem[];
  payments?: OrderPayment[];
  settings: StoreSettings;
  id?: string;
}

export function InvoiceLetter({
  order,
  items,
  payments = [],
  settings,
  id = "receipt-print-area",
}: InvoiceLetterProps) {
  const currency = settings.currency;
  const branch = order.branches;
  const customer = order.customers;
  const isTempo = order.payment_method === "tempo";
  const remaining = getOrderRemaining(order);

  const statusText =
    order.status === "void"
      ? "VOID / DIBATALKAN"
      : order.payment_status === "unpaid"
      ? "BELUM LUNAS"
      : order.payment_status === "partial"
      ? "DP / SEBAGIAN"
      : "LUNAS";

  const statusClass =
    order.status === "void"
      ? "border-slate-500 text-slate-600 bg-slate-100"
      : order.payment_status === "unpaid"
      ? "border-red-500 text-red-700 bg-red-50"
      : order.payment_status === "partial"
      ? "border-amber-500 text-amber-700 bg-amber-50"
      : "border-emerald-600 text-emerald-700 bg-emerald-50";

  return (
    <div
      id={id}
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
            {isTempo ? "INVOICE / NOTA TEMPO" : "INVOICE / NOTA PENJUALAN"}
          </h2>
          <p className="font-mono text-xs sm:text-sm font-bold text-slate-800 mt-1">
            No. {order.invoice_number}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Tanggal Terbit: {formatDate(order.created_at)}
          </p>
          <span
            className={`inline-block mt-2 px-3 py-1 rounded border text-[11px] font-extrabold tracking-wider ${statusClass}`}
          >
            {statusText}
          </span>
        </div>
      </div>

      {/* Info Pihak & Syarat Pembayaran */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 text-xs">
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Kepada Yth.
          </p>
          <p className="text-sm font-bold text-slate-900">
            {customer?.name ?? order.customer_name_snapshot}
          </p>
          {customer?.code && (
            <p className="font-mono text-[11px] text-slate-500">Kode: {customer.code}</p>
          )}
          {customer?.phone && <p className="text-slate-600">Telp/WA: {customer.phone}</p>}
          {customer?.email && <p className="text-slate-600">Email: {customer.email}</p>}
          {customer?.address && (
            <p className="text-slate-600 leading-relaxed">{customer.address}</p>
          )}
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Detail & Syarat Pembayaran
          </p>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Metode Bayar</span>
            <strong className="text-slate-800">
              {PAYMENT_LABELS[order.payment_method] ?? order.payment_method}
              {isTempo && order.due_days != null ? ` (${order.due_days} Hari)` : ""}
            </strong>
          </div>
          {isTempo && order.due_date && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Jatuh Tempo</span>
              <strong className="text-red-600">{formatDate(order.due_date)}</strong>
            </div>
          )}
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Kasir / Admin</span>
            <strong className="text-slate-800">{order.cashier_name_snapshot}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Waktu Cetak</span>
            <span className="text-slate-700">{formatDateTime(order.created_at)}</span>
          </div>
          {order.paid_at && order.payment_status === "paid" && isTempo && (
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Tanggal Lunas</span>
              <strong className="text-emerald-700">{formatDate(order.paid_at)}</strong>
            </div>
          )}
        </div>
      </div>

      {/* Tabel Rincian Barang */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10.5px]">
              <th className="py-2.5 px-2.5 border border-slate-300 text-center w-10">No</th>
              <th className="py-2.5 px-2.5 border border-slate-300 w-24">Kode</th>
              <th className="py-2.5 px-3 border border-slate-300">Nama Barang / Jasa</th>
              <th className="py-2.5 px-2.5 border border-slate-300 text-center w-14">Qty</th>
              <th className="py-2.5 px-2.5 border border-slate-300 text-right w-28">
                Harga Satuan
              </th>
              <th className="py-2.5 px-2.5 border border-slate-300 text-right w-24">
                Diskon/Unit
              </th>
              <th className="py-2.5 px-2.5 border border-slate-300 text-center w-16">Pajak</th>
              <th className="py-2.5 px-3 border border-slate-300 text-right w-32">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it, idx) => (
              <tr key={it.id} className="align-top">
                <td className="py-2 px-2.5 border border-slate-300 text-center text-slate-500">
                  {idx + 1}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 font-mono text-[11px] text-slate-500">
                  {it.sku_snapshot || "-"}
                </td>
                <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-800">
                  {it.product_name_snapshot}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 text-center font-bold">
                  {it.qty}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 text-right">
                  {fmtMoney(it.unit_price, currency)}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 text-right text-slate-600">
                  {it.discount_per_unit > 0
                    ? fmtMoney(it.discount_per_unit, currency)
                    : "-"}
                </td>
                <td className="py-2 px-2.5 border border-slate-300 text-center text-slate-600">
                  {it.tax_rate > 0 ? `${it.tax_rate}%` : "-"}
                </td>
                <td className="py-2 px-3 border border-slate-300 text-right font-bold text-slate-900">
                  {fmtMoney(it.line_total, currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Ringkasan, Terbilang & Info Pembayaran */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 mt-5 text-xs">
        <div className="sm:col-span-7 space-y-3">
          {currency === "Rp" && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Terbilang
              </span>
              <p className="font-semibold italic text-slate-800 mt-0.5">
                &ldquo;{terbilangRupiah(order.grand_total)}&rdquo;
              </p>
            </div>
          )}

          {settings.bank_info && (
            <div className="p-3 rounded-lg border border-brand/25 bg-brand-light/40">
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-active block mb-1">
                Informasi Rekening Pembayaran
              </span>
              <p className="whitespace-pre-line font-medium text-slate-800">
                {settings.bank_info}
              </p>
            </div>
          )}

          {order.notes && (
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Catatan / Keterangan
              </span>
              <p className="text-slate-700 mt-0.5 whitespace-pre-line">{order.notes}</p>
            </div>
          )}
        </div>

        <div className="sm:col-span-5">
          <div className="border border-slate-300 rounded-lg overflow-hidden">
            <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-semibold">{fmtMoney(order.sub_total, currency)}</span>
            </div>
            {order.discount_total > 0 && (
              <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 text-emerald-700">
                <span>Total Diskon</span>
                <span className="font-semibold">
                  -{fmtMoney(order.discount_total, currency)}
                </span>
              </div>
            )}
            <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
              <span className="text-slate-500">Pajak</span>
              <span className="font-semibold">{fmtMoney(order.tax_total, currency)}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2.5 bg-slate-100 border-b border-slate-300 font-extrabold text-sm text-slate-900">
              <span>TOTAL TAGIHAN</span>
              <span>{fmtMoney(order.grand_total, currency)}</span>
            </div>
            <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
              <span className="text-slate-600">
                {isTempo ? "DP / Sudah Dibayar" : "Nominal Bayar"}
              </span>
              <span className="font-semibold text-emerald-700">
                {fmtMoney(order.amount_paid, currency)}
              </span>
            </div>
            {isTempo ? (
              <div
                className={`flex justify-between px-3.5 py-2.5 font-extrabold text-sm ${
                  remaining > 0
                    ? "bg-red-50 text-red-700"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                <span>{remaining > 0 ? "SISA TAGIHAN" : "STATUS"}</span>
                <span>{remaining > 0 ? fmtMoney(remaining, currency) : "LUNAS"}</span>
              </div>
            ) : (
              <div className="flex justify-between px-3.5 py-2 font-bold text-slate-700">
                <span>Kembalian</span>
                <span>{fmtMoney(order.change_amount, currency)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Riwayat Pembayaran / Cicilan (jika ada) */}
      {payments.length > 0 && (
        <div className="mt-6">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Riwayat Pembayaran / Cicilan
          </h4>
          <table className="w-full text-left border-collapse border border-slate-200 text-[11px]">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold">
                <th className="py-1.5 px-2.5 border border-slate-200">Tanggal</th>
                <th className="py-1.5 px-2.5 border border-slate-200">Metode</th>
                <th className="py-1.5 px-2.5 border border-slate-200">Keterangan</th>
                <th className="py-1.5 px-2.5 border border-slate-200">Diterima Oleh</th>
                <th className="py-1.5 px-2.5 border border-slate-200 text-right">Nominal</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((pm) => (
                <tr key={pm.id}>
                  <td className="py-1.5 px-2.5 border border-slate-200">
                    {formatDateTime(pm.paid_at)}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-200">
                    {PAYMENT_LABELS[pm.payment_method] ?? pm.payment_method}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-200">{pm.note || "-"}</td>
                  <td className="py-1.5 px-2.5 border border-slate-200">
                    {pm.received_by_name}
                  </td>
                  <td className="py-1.5 px-2.5 border border-slate-200 text-right font-bold text-emerald-700">
                    {fmtMoney(pm.amount, currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tanda Tangan */}
      <div className="grid grid-cols-2 gap-8 mt-10 pt-2 text-xs text-center">
        <div>
          <p className="text-slate-600">Penerima / Pembeli,</p>
          <div className="h-16" />
          <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
            {customer?.name ?? order.customer_name_snapshot}
          </p>
        </div>
        <div>
          <p className="text-slate-600">Hormat Kami,</p>
          <div className="h-16 flex items-end justify-center my-0.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tandatangan.png"
              alt={`Tanda tangan ${order.cashier_name_snapshot}`}
              className="h-16 w-auto max-w-[160px] object-contain mix-blend-multiply"
            />
          </div>
          <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
            {order.cashier_name_snapshot}
          </p>
        </div>
      </div>

      {settings.receipt_footer && (
        <p className="text-center text-[11px] text-slate-400 mt-8 pt-4 border-t border-dashed border-slate-200">
          {settings.receipt_footer}
        </p>
      )}
    </div>
  );
}
