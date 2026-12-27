"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Banknote,
  Building,
  CalendarClock,
  QrCode,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatDate,
  formatThousandInput,
  parseThousandInput,
} from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import type {
  CurrencySymbol,
  PaymentMethod,
  Quotation,
  QuotationItem,
} from "@/types/database";

interface ConvertQuotationModalProps {
  open: boolean;
  quotation: Quotation | null;
  items: QuotationItem[];
  currency: CurrencySymbol;
  onClose: () => void;
  onConverted?: (quotationId: string, orderId: string) => void;
}

export function ConvertQuotationModal({
  open,
  quotation,
  items,
  currency,
  onClose,
  onConverted,
}: ConvertQuotationModalProps) {
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("tempo");
  const [dueDays, setDueDays] = useState("14");
  const [customDueDate, setCustomDueDate] = useState("");
  const [amountPaid, setAmountPaid] = useState("0");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !quotation) return;
    setPaymentMethod("tempo");
    setDueDays("14");
    setCustomDueDate("");
    setAmountPaid("0");
  }, [open, quotation]);

  const isTempo = paymentMethod === "tempo";
  const grandTotal = Number(quotation?.grand_total ?? 0);

  const computedDueDate = useMemo(() => {
    if (customDueDate) return customDueDate;
    const days = Math.max(0, Math.floor(Number(dueDays) || 0));
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }, [dueDays, customDueDate]);

  const paidVal = useMemo(() => {
    if (isTempo) return parseThousandInput(amountPaid);
    if (amountPaid === "") return grandTotal;
    return parseThousandInput(amountPaid);
  }, [isTempo, amountPaid, grandTotal]);

  const remaining = isTempo ? Math.max(0, grandTotal - paidVal) : 0;

  if (!quotation) return null;

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!items.length) {
      toast.error("Surat penawaran tidak memiliki item.");
      return;
    }
    if (isTempo && paidVal > grandTotal) {
      toast.error("Uang muka (DP) tidak boleh melebihi total tagihan.");
      return;
    }
    if (!isTempo && paidVal < grandTotal) {
      toast.error("Nominal bayar kurang dari total tagihan.");
      return;
    }

    setSaving(true);
    const supabase = createClient();

    // Cegah konversi ganda jika penawaran baru saja dikonversi dari tab lain
    const { data: liveQuo } = await supabase
      .from("quotations")
      .select("status, converted_order_id")
      .eq("id", quotation.id)
      .maybeSingle();

    if (liveQuo?.status === "converted") {
      toast.warning("Penawaran ini sudah dikonversi menjadi Nota sebelumnya.");
      setSaving(false);
      onClose();
      if (liveQuo.converted_order_id) {
        router.push(`/sales/${liveQuo.converted_order_id}/receipt?format=a4`);
      }
      return;
    }

    // Cek harga katalog terkini untuk menjaga total invoice sama dengan surat penawaran
    const productIds = Array.from(
      new Set(items.map((it) => it.product_id).filter((x): x is string => Boolean(x)))
    );
    const catalogPriceMap = new Map<string, number>();
    if (productIds.length > 0) {
      const { data: prods } = await supabase
        .from("products")
        .select("id, selling_price")
        .in("id", productIds);
      for (const p of prods ?? []) {
        catalogPriceMap.set(p.id, Number(p.selling_price));
      }
    }

    const rpcItems = items.map((it) => {
      const quotedNetPrice = Math.max(
        0,
        Number(it.unit_price) - Number(it.discount_per_unit || 0)
      );
      if (it.product_id && catalogPriceMap.has(it.product_id)) {
        const dbPrice = catalogPriceMap.get(it.product_id)!;
        // Jika harga penawaran <= harga katalog, gunakan product_id agar stok terpotong otomatis
        if (quotedNetPrice <= dbPrice) {
          return {
            product_id: it.product_id,
            name: it.product_name_snapshot,
            sku: it.sku_snapshot || "ITEM",
            unit_price: dbPrice,
            discount_per_unit: Math.max(0, dbPrice - quotedNetPrice),
            qty: Math.max(1, Number(it.qty) || 1),
            tax_rate: Math.min(100, Math.max(0, Number(it.tax_rate) || 0)),
          };
        }
      }
      // Item custom atau harga negosiasi di atas harga katalog
      return {
        product_id: null,
        name: it.product_name_snapshot,
        sku: it.sku_snapshot || "CUSTOM",
        unit_price: Number(it.unit_price) || 0,
        discount_per_unit: Number(it.discount_per_unit) || 0,
        qty: Math.max(1, Number(it.qty) || 1),
        tax_rate: Math.min(100, Math.max(0, Number(it.tax_rate) || 0)),
      };
    });

    const noteText = [
      `Konversi dari Penawaran ${quotation.quotation_number}`,
      quotation.notes?.trim() ?? "",
    ]
      .filter(Boolean)
      .join(" · ");

    const { data: order, error } = await supabase.rpc("create_sales_order", {
      p_branch_id: quotation.branch_id,
      p_customer_id: quotation.customer_id || null,
      p_payment_method: paymentMethod,
      p_amount_paid: paidVal,
      p_items: rpcItems,
      p_notes: noteText,
      p_is_manual_receipt: true,
      p_due_days:
        isTempo && !customDueDate ? Math.max(0, Math.floor(Number(dueDays) || 7)) : null,
      p_due_date: isTempo && customDueDate ? customDueDate : null,
    });

    if (error || !order) {
      toast.error(error?.message || "Gagal mengonversi penawaran ke nota.");
      setSaving(false);
      return;
    }

    const { error: updErr } = await supabase
      .from("quotations")
      .update({ status: "converted", converted_order_id: order.id })
      .eq("id", quotation.id);

    if (updErr) {
      toast.warning(`Nota ${order.invoice_number} dibuat, namun status penawaran gagal diperbarui.`);
    } else {
      toast.success(
        `Penawaran berhasil dikonversi menjadi Nota ${order.invoice_number}!`
      );
    }

    setSaving(false);
    onConverted?.(quotation.id, order.id);
    onClose();
    router.push(`/sales/${order.id}/receipt?format=a4`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Konversi Penawaran ke Nota / Invoice"
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleConvert} className="space-y-4">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">No. Penawaran</span>
            <strong className="font-mono text-brand-active">
              {quotation.quotation_number}
            </strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Pelanggan</span>
            <strong className="text-slate-800">{quotation.customer_name_snapshot}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Total Tagihan</span>
            <strong className="text-sm text-slate-900">
              {fmtMoney(grandTotal, currency)}
            </strong>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-2">
            Metode Pembayaran Nota
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {(
              [
                { id: "cash", label: "Cash", icon: Banknote },
                { id: "transfer", label: "Transfer", icon: Building },
                { id: "qris", label: "QRIS", icon: QrCode },
                { id: "tempo", label: "Tempo", icon: CalendarClock },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setPaymentMethod(m.id);
                  setAmountPaid(
                    m.id === "tempo"
                      ? "0"
                      : formatThousandInput(String(Math.round(grandTotal)))
                  );
                }}
                className={`py-2 px-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  paymentMethod === m.id
                    ? "border-brand bg-brand-light/50 text-brand-active"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <m.icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {isTempo && (
          <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-amber-800">
              <span className="font-bold">Jatuh Tempo</span>
              <strong>{formatDate(computedDueDate)}</strong>
            </div>
            <div className="flex gap-1.5">
              {["7", "14", "30"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDueDays(d);
                    setCustomDueDate("");
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition ${
                    !customDueDate && dueDays === d
                      ? "bg-amber-600 text-white"
                      : "bg-white border border-amber-200 text-amber-800"
                  }`}
                >
                  {d} Hari
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={dueDays}
                onChange={(e) => {
                  setDueDays(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
                  setCustomDueDate("");
                }}
                placeholder="Hari"
                className="px-3 py-1.5 rounded-lg border border-amber-200 bg-white text-xs font-semibold"
              />
              <input
                type="date"
                value={customDueDate}
                onChange={(e) => setCustomDueDate(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-white text-xs"
              />
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-600">
              {isTempo ? "Uang Muka / DP" : "Nominal Bayar"}
            </label>
            <div className="flex gap-1.5">
              {isTempo ? (
                <>
                  <button
                    type="button"
                    onClick={() => setAmountPaid("0")}
                    className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold"
                  >
                    DP 0
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setAmountPaid(
                        formatThousandInput(String(Math.round(grandTotal / 2)))
                      )
                    }
                    className="px-2 py-0.5 rounded bg-slate-100 text-[11px] font-semibold"
                  >
                    50%
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setAmountPaid(formatThousandInput(String(Math.round(grandTotal))))
                  }
                  className="px-2 py-0.5 rounded bg-brand-light text-brand-active text-[11px] font-bold"
                >
                  Uang Pas
                </button>
              )}
            </div>
          </div>
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
              {currency}
            </span>
            <input
              type="text"
              inputMode="numeric"
              value={amountPaid}
              onChange={(e) => setAmountPaid(formatThousandInput(e.target.value))}
              className="w-full pl-11 pr-4 py-2.5 rounded-xl border-2 border-slate-200 text-xl font-extrabold focus:outline-none focus:border-brand"
            />
          </div>
          {isTempo && (
            <p className="text-[11px] text-amber-800 mt-1.5 font-semibold">
              Sisa Tagihan: {fmtMoney(remaining, currency)}
            </p>
          )}
        </div>

        <p className="text-[11px] text-slate-400">
          Item katalog akan otomatis memotong stok cabang saat nota dibuat.
        </p>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-xl text-sm font-bold bg-brand hover:bg-brand-dark text-white inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <ArrowRightLeft className="w-4 h-4" />
            {saving ? "Mengonversi..." : "Buat Nota & Buka A4"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
