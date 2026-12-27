"use client";

import Link from "next/link";
import { ArrowLeft, Copy, MessageCircle, Printer } from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, formatDate } from "@/lib/format";
import { STORE_SERVICES_TAGLINE } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import { terbilangRupiah } from "@/lib/terbilang";
import type {
  PurchaseOrder,
  PurchaseOrderItem,
  StoreSettings,
} from "@/types/database";

interface POLetterProps {
  po: PurchaseOrder;
  items: PurchaseOrderItem[];
  settings: StoreSettings;
  createdByName?: string;
}

export function buildPOText(
  po: PurchaseOrder,
  items: PurchaseOrderItem[],
  settings: StoreSettings
): string {
  const currency = settings.currency;
  const branch = po.branches;
  const vendor = po.vendors;
  const lines = [
    `*PURCHASE ORDER (PO) — ${settings.store_name}*`,
    branch?.name ? `Cabang: ${branch.name}` : "",
    `No. PO: *${po.po_number}*`,
    `Tanggal: ${formatDate(po.created_at)}`,
    `Kepada: ${vendor?.name ?? po.vendor_name_snapshot}`,
    "----------------",
    ...items.map(
      (it, idx) =>
        `${idx + 1}. ${it.product_name_snapshot}${it.sku_snapshot ? ` [${it.sku_snapshot}]` : ""} — ${it.qty}x ${fmtMoney(it.unit_cost, currency)} = ${fmtMoney(it.line_total, currency)}`
    ),
    "----------------",
    `*TOTAL PO: ${fmtMoney(po.total_cost, currency)}*`,
    po.notes ? `Catatan: ${po.notes}` : "",
    branch?.address ? `\nAlamat Pengiriman:\n${branch.name} — ${branch.address}` : "",
    "",
    "Mohon konfirmasi ketersediaan barang dan jadwal pengiriman. Terima kasih.",
  ];
  return lines.filter(Boolean).join("\n");
}

export function POLetter({
  po,
  items,
  settings,
  createdByName,
}: POLetterProps) {
  const currency = settings.currency;
  const branch = po.branches;
  const vendor = po.vendors;

  const waPhone = normalizeWaPhone(vendor?.phone);
  const waText = encodeURIComponent(buildPOText(po, items, settings));
  const waUrl = waPhone
    ? `https://wa.me/${waPhone}?text=${waText}`
    : `https://wa.me/?text=${waText}`;

  const totalQty = items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);

  const statusLabel =
    po.status === "received"
      ? "DITERIMA / RECEIVED"
      : po.status === "cancelled"
      ? "DIBATALKAN"
      : "MENUNGGU / PENDING";

  const statusClass =
    po.status === "received"
      ? "border-emerald-600 text-emerald-700 bg-emerald-50"
      : po.status === "cancelled"
      ? "border-slate-500 text-slate-600 bg-slate-100"
      : "border-amber-500 text-amber-700 bg-amber-50";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildPOText(po, items, settings));
      toast.success("Rincian PO disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin rincian PO");
    }
  };

  return (
    <div className="space-y-5 fade-in">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <Link
          href="/purchase-orders"
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 w-fit"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Purchase Orders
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
            <MessageCircle className="w-3.5 h-3.5" /> Kirim WA Vendor
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Surat PO (A4)
          </button>
        </div>
      </div>

      {/* Surat PO A4 */}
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
                PURCHASE ORDER (PO)
              </h2>
              <p className="font-mono text-xs sm:text-sm font-bold text-slate-800 mt-1">
                No. {po.po_number}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Tanggal Order: {formatDate(po.created_at)}
              </p>
              <span
                className={`inline-block mt-2 px-3 py-1 rounded border text-[11px] font-extrabold tracking-wider ${statusClass}`}
              >
                {statusLabel}
              </span>
            </div>
          </div>

          {/* Info Vendor & Alamat Pengiriman */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Kepada Yth. Vendor / Supplier
              </p>
              <p className="text-sm font-bold text-slate-900">
                {vendor?.name ?? (po.vendor_name_snapshot || "-")}
              </p>
              {vendor?.code && (
                <p className="font-mono text-[11px] text-slate-500">Kode: {vendor.code}</p>
              )}
              {vendor?.contact_person && (
                <p className="text-slate-600">UP: {vendor.contact_person}</p>
              )}
              {vendor?.phone && <p className="text-slate-600">Telp/WA: {vendor.phone}</p>}
              {vendor?.email && <p className="text-slate-600">Email: {vendor.email}</p>}
              {vendor?.address && (
                <p className="text-slate-600 leading-relaxed">{vendor.address}</p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Alamat Pengiriman & Detail Order
              </p>
              <p className="text-sm font-bold text-slate-900">
                {settings.store_name} {branch?.name ? `— ${branch.name}` : ""}
              </p>
              {branch?.address && (
                <p className="text-slate-600 leading-relaxed">{branch.address}</p>
              )}
              {branch?.phone && <p className="text-slate-600">Telp/WA: {branch.phone}</p>}
              <div className="pt-1.5 border-t border-slate-200 flex justify-between gap-2">
                <span className="text-slate-500">Jumlah Jenis / Qty</span>
                <strong className="text-slate-800">
                  {items.length} item ({totalQty} unit)
                </strong>
              </div>
              {po.received_at && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Tanggal Diterima</span>
                  <strong className="text-emerald-700">{formatDate(po.received_at)}</strong>
                </div>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-600 mb-3 leading-relaxed">
            Dengan hormat, bersama surat Purchase Order ini kami mengajukan pemesanan barang
            dengan rincian sebagai berikut:
          </p>

          {/* Tabel Rincian Barang PO */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10.5px]">
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-10">No</th>
                  <th className="py-2.5 px-2.5 border border-slate-300 w-28">Kode SKU</th>
                  <th className="py-2.5 px-3 border border-slate-300">Nama Barang</th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-16">Qty</th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-right w-32">
                    Harga Satuan
                  </th>
                  <th className="py-2.5 px-3 border border-slate-300 text-right w-36">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it, idx) => (
                  <tr key={it.id} className="align-top">
                    <td className="py-2.5 px-2.5 border border-slate-300 text-center text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 font-mono text-[11px] text-slate-500">
                      {it.sku_snapshot || "-"}
                    </td>
                    <td className="py-2.5 px-3 border border-slate-300 font-semibold text-slate-800">
                      {it.product_name_snapshot}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 text-center font-bold">
                      {it.qty}
                    </td>
                    <td className="py-2.5 px-2.5 border border-slate-300 text-right">
                      {fmtMoney(it.unit_cost, currency)}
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
                    &ldquo;{terbilangRupiah(po.total_cost)}&rdquo;
                  </p>
                </div>
              )}

              {po.notes && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Catatan / Instruksi Pengiriman
                  </span>
                  <p className="text-slate-700 mt-0.5 whitespace-pre-line">{po.notes}</p>
                </div>
              )}
            </div>

            <div className="sm:col-span-5">
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
                  <span className="text-slate-500">Total Qty</span>
                  <span className="font-semibold">{totalQty} unit</span>
                </div>
                <div className="flex justify-between px-3.5 py-3 bg-slate-100 font-extrabold text-sm text-slate-900">
                  <span>TOTAL BIAYA PO</span>
                  <span>{fmtMoney(po.total_cost, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Tanda Tangan */}
          <div className="grid grid-cols-2 gap-8 mt-10 pt-2 text-xs text-center">
            <div>
              <p className="text-slate-600">Konfirmasi Vendor / Supplier,</p>
              <div className="h-16" />
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {vendor?.contact_person || vendor?.name || po.vendor_name_snapshot}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Hormat Kami / Pemesan,</p>
              <div className="h-16 flex items-end justify-center my-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tandatangan.png"
                  alt="Tanda tangan"
                  className="h-16 w-auto max-w-[160px] object-contain mix-blend-multiply"
                />
              </div>
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {createdByName || settings.store_name}
              </p>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400 mt-8 pt-4 border-t border-dashed border-slate-200">
            Mohon cantumkan nomor PO <strong>{po.po_number}</strong> pada surat jalan dan nota
            penagihan Anda.
          </p>
        </div>
      </div>
    </div>
  );
}
