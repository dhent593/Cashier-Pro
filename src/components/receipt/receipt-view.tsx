"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  Copy,
  FileText,
  MessageCircle,
  Printer,
  ShoppingCart,
} from "lucide-react";
import { toast } from "sonner";
import { ReceiptPaper } from "@/components/receipt/receipt-paper";
import { InvoiceLetter } from "@/components/receipt/invoice-letter";
import { buildReceiptText, buildReceiptWaUrl } from "@/lib/receipt";
import type {
  OrderPayment,
  ReceiptFormat,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
} from "@/types/database";

interface ReceiptViewProps {
  order: SalesOrder;
  items: SalesOrderItem[];
  payments?: OrderPayment[];
  settings: StoreSettings;
  initialFormat?: ReceiptFormat;
}

export function ReceiptView({
  order,
  items,
  payments = [],
  settings,
  initialFormat,
}: ReceiptViewProps) {
  const defaultFmt: ReceiptFormat =
    initialFormat ??
    (order.payment_method === "tempo" || order.is_manual_receipt
      ? "a4"
      : settings.default_paper_size || "58mm");

  const [format, setFormat] = useState<ReceiptFormat>(defaultFmt);
  const waUrl = buildReceiptWaUrl(order, items, settings, order.customers?.phone);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReceiptText(order, items, settings));
      toast.success("Teks nota disalin ke clipboard");
    } catch {
      toast.error("Gagal menyalin teks nota");
    }
  };

  return (
    <div className="space-y-5 fade-in">
      {/* Toolbar (hidden when printing) */}
      <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-2.5">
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
            {(
              [
                { id: "58mm", label: "Thermal 58mm" },
                { id: "80mm", label: "Thermal 80mm" },
                { id: "a4", label: "Surat / A4" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormat(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1 ${
                  format === f.id
                    ? "bg-white text-brand shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {f.id === "a4" && <FileText className="w-3 h-3" />}
                {f.label}
              </button>
            ))}
          </div>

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
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 transition"
          >
            <Printer className="w-3.5 h-3.5" /> Cetak {format === "a4" ? "Invoice A4" : "Struk"}
          </button>
        </div>
      </div>

      {/* Preview Area */}
      <div className="flex justify-center py-2">
        {format === "a4" ? (
          <InvoiceLetter
            order={order}
            items={items}
            payments={payments}
            settings={settings}
          />
        ) : (
          <ReceiptPaper
            order={order}
            items={items}
            settings={settings}
            paperSize={format}
          />
        )}
      </div>
    </div>
  );
}
