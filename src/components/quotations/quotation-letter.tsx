"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRightLeft,
  Copy,
  FileText,
  MessageCircle,
  Printer,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatDate,
  QUOTATION_STATUS_LABELS,
} from "@/lib/format";
import { STORE_SERVICES_TAGLINE } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import { terbilangRupiah } from "@/lib/terbilang";
import { ConvertQuotationModal } from "@/components/quotations/convert-quotation-modal";
import type {
  Quotation,
  QuotationItem,
  QuotationStatus,
  StoreSettings,
} from "@/types/database";

export function isQuotationExpired(q: Pick<Quotation, "status" | "valid_until">): boolean {
  if (q.status === "converted" || q.status === "approved" || q.status === "rejected") {
    return false;
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const until = new Date(`${q.valid_until}T00:00:00`);
  return until.getTime() < today.getTime();
}

export function buildQuotationText(
  q: Quotation,
  items: QuotationItem[],
  settings: StoreSettings
): string {
  const currency = settings.currency;
  const lines = [
    `*SURAT PENAWARAN HARGA — ${settings.store_name}*`,
    q.branches?.name ? `Cabang: ${q.branches.name}` : "",
    `No. Surat: *${q.quotation_number}*`,
    `Perihal: ${q.subject}`,
    `Kepada: ${q.customer_name_snapshot}`,
    `Berlaku s/d: ${formatDate(q.valid_until)}`,
    "----------------",
    ...items.map(
      (it, idx) =>
        `${idx + 1}. ${it.product_name_snapshot} (${it.qty} ${it.unit || "pcs"} × ${fmtMoney(
          it.unit_price,
          currency
        )}${it.discount_per_unit > 0 ? ` -${fmtMoney(it.discount_per_unit, currency)}` : ""}) = ${fmtMoney(
          it.line_total,
          currency
        )}`
    ),
    "----------------",
    q.discount_total > 0 ? `Diskon: -${fmtMoney(q.discount_total, currency)}` : "",
    q.tax_total > 0 ? `Pajak: ${fmtMoney(q.tax_total, currency)}` : "",
    `*TOTAL PENAWARAN: ${fmtMoney(q.grand_total, currency)}*`,
    settings.bank_info ? `\nInfo Rekening:\n${settings.bank_info}` : "",
    "",
    "Terima kasih atas kesempatan yang diberikan. Silakan hubungi kami apabila ada pertanyaan.",
  ];
  return lines.filter(Boolean).join("\n");
}

interface QuotationLetterProps {
  quotation: Quotation;
  items: QuotationItem[];
  settings: StoreSettings;
}

export function QuotationLetter({
  quotation: initialQuotation,
  items,
  settings,
}: QuotationLetterProps) {
  const [quotation, setQuotation] = useState<Quotation>(initialQuotation);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);

  const currency = settings.currency;
  const branch = quotation.branches;
  const customer = quotation.customers;
  const expired = isQuotationExpired(quotation);

  const phone = normalizeWaPhone(customer?.phone || quotation.customer_phone_snapshot);
  const waText = encodeURIComponent(buildQuotationText(quotation, items, settings));
  const waUrl = phone
    ? `https://wa.me/${phone}?text=${waText}`
    : `https://wa.me/?text=${waText}`;

  const statusBadgeText = expired
    ? "KEDALUWARSA"
    : (QUOTATION_STATUS_LABELS[quotation.status] ?? quotation.status).toUpperCase();

  const statusClass = expired
    ? "border-red-500 text-red-700 bg-red-50"
    : quotation.status === "converted" || quotation.status === "approved"
    ? "border-emerald-600 text-emerald-700 bg-emerald-50"
    : quotation.status === "rejected"
    ? "border-slate-500 text-slate-600 bg-slate-100"
    : quotation.status === "sent"
    ? "border-sky-500 text-sky-700 bg-sky-50"
    : "border-amber-500 text-amber-700 bg-amber-50";

  const handleStatusChange = async (next: QuotationStatus) => {
    setUpdatingStatus(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("quotations")
      .update({ status: next })
      .eq("id", quotation.id);
    if (error) {
      toast.error(error.message);
    } else {
      setQuotation((prev) => ({ ...prev, status: next }));
      toast.success(`Status diperbarui ke ${QUOTATION_STATUS_LABELS[next]}`);
    }
    setUpdatingStatus(false);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildQuotationText(quotation, items, settings));
      toast.success("Ringkasan penawaran disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin ringkasan");
    }
  };

  return (
    <div className="space-y-5 fade-in">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/quotations"
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Daftar Penawaran
          </Link>

          {quotation.status !== "converted" ? (
            <select
              value={quotation.status}
              disabled={updatingStatus}
              onChange={(e) => handleStatusChange(e.target.value as QuotationStatus)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold bg-white text-slate-700"
              aria-label="Ubah status penawaran"
            >
              <option value="draft">Status: Draft</option>
              <option value="sent">Status: Terkirim</option>
              <option value="approved">Status: Disetujui</option>
              <option value="rejected">Status: Ditolak</option>
            </select>
          ) : (
            quotation.converted_order_id && (
              <Link
                href={`/sales/${quotation.converted_order_id}/receipt?format=a4`}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" /> Buka Nota / Invoice
              </Link>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {quotation.status !== "converted" && (
            <button
              type="button"
              onClick={() => setConvertOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Konversi ke Nota
            </button>
          )}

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
            <MessageCircle className="w-3.5 h-3.5" /> Kirim WA
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak Surat A4
          </button>
        </div>
      </div>

      {/* Surat Penawaran A4 */}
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
                SURAT PENAWARAN HARGA
              </h2>
              <p className="font-mono text-xs sm:text-sm font-bold text-slate-800 mt-1">
                No. {quotation.quotation_number}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                Tanggal: {formatDate(quotation.created_at)}
              </p>
              <span
                className={`inline-block mt-2 px-3 py-1 rounded border text-[11px] font-extrabold tracking-wider ${statusClass}`}
              >
                {statusBadgeText}
              </span>
            </div>
          </div>

          {/* Info Pelanggan & Detail Surat */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 py-5 text-xs">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Kepada Yth.
              </p>
              <p className="text-sm font-bold text-slate-900">
                {customer?.name ?? quotation.customer_name_snapshot}
              </p>
              {customer?.code && (
                <p className="font-mono text-[11px] text-slate-500">Kode: {customer.code}</p>
              )}
              {(customer?.phone || quotation.customer_phone_snapshot) && (
                <p className="text-slate-600">
                  Telp/WA: {customer?.phone || quotation.customer_phone_snapshot}
                </p>
              )}
              {(customer?.email || quotation.customer_email_snapshot) && (
                <p className="text-slate-600">
                  Email: {customer?.email || quotation.customer_email_snapshot}
                </p>
              )}
              {(customer?.address || quotation.customer_address_snapshot) && (
                <p className="text-slate-600 leading-relaxed">
                  {customer?.address || quotation.customer_address_snapshot}
                </p>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Informasi Penawaran
              </p>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Perihal</span>
                <strong className="text-slate-800 text-right">{quotation.subject}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Masa Berlaku</span>
                <strong className="text-slate-800">{quotation.valid_days} Hari</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Berlaku Sampai</span>
                <strong className={expired ? "text-red-600" : "text-slate-800"}>
                  {formatDate(quotation.valid_until)}
                </strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Disiapkan Oleh</span>
                <strong className="text-slate-800">{quotation.created_by_name}</strong>
              </div>
            </div>
          </div>

          {quotation.intro_text && (
            <p className="text-xs text-slate-700 leading-relaxed mb-4 whitespace-pre-line">
              {quotation.intro_text}
            </p>
          )}

          {/* Tabel Rincian Penawaran */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[10.5px]">
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-10">No</th>
                  <th className="py-2.5 px-2.5 border border-slate-300 w-24">Kode</th>
                  <th className="py-2.5 px-3 border border-slate-300">
                    Nama Barang / Jasa / Spesifikasi
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-16">
                    Qty
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-right w-28">
                    Harga Satuan
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-right w-24">
                    Diskon/Unit
                  </th>
                  <th className="py-2.5 px-2.5 border border-slate-300 text-center w-16">
                    Pajak
                  </th>
                  <th className="py-2.5 px-3 border border-slate-300 text-right w-32">
                    Jumlah
                  </th>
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
                    <td className="py-2 px-3 border border-slate-300 font-semibold text-slate-800 whitespace-pre-line">
                      {it.product_name_snapshot}
                    </td>
                    <td className="py-2 px-2.5 border border-slate-300 text-center font-bold">
                      {it.qty} {it.unit || ""}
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

          {/* Ringkasan & Terbilang */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 mt-5 text-xs">
            <div className="sm:col-span-7 space-y-3">
              {currency === "Rp" && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Terbilang
                  </span>
                  <p className="font-semibold italic text-slate-800 mt-0.5">
                    &ldquo;{terbilangRupiah(quotation.grand_total)}&rdquo;
                  </p>
                </div>
              )}

              {quotation.terms && (
                <div className="p-3 rounded-lg border border-slate-200 bg-white">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                    Syarat & Ketentuan
                  </span>
                  <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                    {quotation.terms}
                  </p>
                </div>
              )}

              {settings.bank_info && (
                <div className="p-3 rounded-lg border border-brand/25 bg-brand-light/40">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-brand-active block mb-1">
                    Informasi Rekening Resmi
                  </span>
                  <p className="whitespace-pre-line font-medium text-slate-800">
                    {settings.bank_info}
                  </p>
                </div>
              )}

              {quotation.notes && (
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Catatan Tambahan
                  </span>
                  <p className="text-slate-700 mt-0.5 whitespace-pre-line">
                    {quotation.notes}
                  </p>
                </div>
              )}
            </div>

            <div className="sm:col-span-5">
              <div className="border border-slate-300 rounded-lg overflow-hidden">
                <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
                  <span className="text-slate-500">Subtotal</span>
                  <span className="font-semibold">
                    {fmtMoney(quotation.sub_total, currency)}
                  </span>
                </div>
                {quotation.discount_total > 0 && (
                  <div className="flex justify-between px-3.5 py-2 border-b border-slate-200 text-emerald-700">
                    <span>Total Diskon</span>
                    <span className="font-semibold">
                      -{fmtMoney(quotation.discount_total, currency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between px-3.5 py-2 border-b border-slate-200">
                  <span className="text-slate-500">Pajak</span>
                  <span className="font-semibold">
                    {fmtMoney(quotation.tax_total, currency)}
                  </span>
                </div>
                <div className="flex justify-between px-3.5 py-3 bg-slate-100 font-extrabold text-sm text-slate-900">
                  <span>TOTAL PENAWARAN</span>
                  <span>{fmtMoney(quotation.grand_total, currency)}</span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 mt-6 leading-relaxed">
            Demikian surat penawaran ini kami sampaikan. Atas perhatian dan kerja sama yang
            baik, kami ucapkan terima kasih.
          </p>

          {/* Tanda Tangan */}
          <div className="grid grid-cols-2 gap-8 mt-8 pt-2 text-xs text-center">
            <div>
              <p className="text-slate-600">Menyetujui / Pelanggan,</p>
              <div className="h-16" />
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {customer?.name ?? quotation.customer_name_snapshot}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Hormat Kami,</p>
              <div className="h-16 flex items-end justify-center my-0.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/tandatangan.png"
                  alt={`Tanda tangan ${quotation.created_by_name}`}
                  className="h-16 w-auto max-w-[160px] object-contain mix-blend-multiply"
                />
              </div>
              <p className="font-bold text-slate-800 border-t border-slate-400 pt-1.5 inline-block min-w-[160px]">
                {quotation.created_by_name}
              </p>
            </div>
          </div>
        </div>
      </div>

      <ConvertQuotationModal
        open={convertOpen}
        quotation={quotation}
        items={items}
        currency={currency}
        onClose={() => setConvertOpen(false)}
        onConverted={(_, orderId) =>
          setQuotation((prev) => ({
            ...prev,
            status: "converted",
            converted_order_id: orderId,
          }))
        }
      />
    </div>
  );
}
