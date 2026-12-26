"use client";

import { useEffect, useState } from "react";
import { Banknote, Building, CheckCircle2, QrCode } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney, formatDate, formatDateTime, PAYMENT_LABELS } from "@/lib/format";
import { getOrderRemaining } from "@/lib/receipt";
import { Modal } from "@/components/ui/modal";
import type {
  CurrencySymbol,
  OrderPayment,
  PaymentStatus,
  SalesOrder,
  SettlementMethod,
} from "@/types/database";

interface SettlePaymentModalProps {
  open: boolean;
  order: SalesOrder | null;
  currency: CurrencySymbol;
  onClose: () => void;
  onSettled: (updated: {
    order_id: string;
    amount_paid: number;
    payment_status: PaymentStatus;
  }) => void;
}

export function SettlePaymentModal({
  open,
  order,
  currency,
  onClose,
  onSettled,
}: SettlePaymentModalProps) {
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<SettlementMethod>("transfer");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [history, setHistory] = useState<OrderPayment[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const remaining = order ? getOrderRemaining(order) : 0;

  useEffect(() => {
    if (!open || !order) return;
    setAmount(String(Math.round(getOrderRemaining(order))));
    setMethod("transfer");
    setNote("");

    let cancelled = false;
    setLoadingHistory(true);
    const supabase = createClient();
    supabase
      .from("order_payments")
      .select("*")
      .eq("order_id", order.id)
      .order("paid_at", { ascending: false })
      .then(({ data }) => {
        if (!cancelled) {
          setHistory((data ?? []) as OrderPayment[]);
          setLoadingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, order]);

  if (!order) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount) || 0;
    if (numAmount <= 0) {
      toast.warning("Nominal pembayaran harus lebih dari 0.");
      return;
    }
    if (numAmount > remaining) {
      toast.error(`Nominal melebihi sisa tagihan (${fmtMoney(remaining, currency)}).`);
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("settle_tempo_order", {
      p_order_id: order.id,
      p_amount: numAmount,
      p_method: method,
      p_note: note.trim(),
    });

    if (error || !data) {
      toast.error(error?.message || "Gagal mencatat pembayaran.");
      setSubmitting(false);
      return;
    }

    const newStatus = data.payment_status as PaymentStatus;
    toast.success(
      newStatus === "paid"
        ? `Nota ${order.invoice_number} LUNAS!`
        : `Cicilan ${fmtMoney(numAmount, currency)} tercatat untuk ${order.invoice_number}`
    );
    onSettled({
      order_id: order.id,
      amount_paid: Number(data.amount_paid),
      payment_status: newStatus,
    });
    setSubmitting(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Pelunasan / Cicilan — ${order.invoice_number}`}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5">
        {/* Ringkasan Tagihan */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Pelanggan</span>
            <strong className="text-slate-800">{order.customer_name_snapshot}</strong>
          </div>
          {order.due_date && (
            <div className="flex justify-between">
              <span className="text-slate-500">Jatuh Tempo</span>
              <strong className="text-red-600">{formatDate(order.due_date)}</strong>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Total Tagihan</span>
            <strong className="text-slate-800">
              {fmtMoney(order.grand_total, currency)}
            </strong>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Sudah Dibayar / DP</span>
            <strong className="text-emerald-700">
              {fmtMoney(order.amount_paid, currency)}
            </strong>
          </div>
          <div className="flex justify-between items-baseline pt-2 border-t border-slate-200">
            <span className="text-xs font-bold text-slate-700">Sisa Tagihan</span>
            <span className="text-xl font-extrabold text-red-600">
              {fmtMoney(remaining, currency)}
            </span>
          </div>
        </div>

        {/* Form Pembayaran */}
        {remaining > 0 && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-600">
                  Nominal Pembayaran ({currency}) *
                </label>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(remaining / 2)))}
                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-700"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmount(String(Math.round(remaining)))}
                    className="px-2 py-0.5 rounded bg-brand-light hover:bg-brand text-[10px] font-bold text-brand-active hover:text-white transition"
                  >
                    Bayar Lunas
                  </button>
                </div>
              </div>
              <input
                type="number"
                required
                min={1}
                max={remaining}
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-lg font-extrabold focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1.5">
                Metode Pelunasan
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "cash", label: "Cash", icon: Banknote },
                    { id: "transfer", label: "Transfer", icon: Building },
                    { id: "qris", label: "QRIS", icon: QrCode },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`py-2 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      method === m.id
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

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                Catatan (opsional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Transfer BCA tahap 1"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-brand hover:bg-brand-dark text-white inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                {submitting ? "Menyimpan..." : "Simpan Pembayaran"}
              </button>
            </div>
          </form>
        )}

        {/* Riwayat Pembayaran Sebelumnya */}
        <div className="pt-3 border-t border-slate-100">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Riwayat Pembayaran ({history.length})
          </h4>
          {loadingHistory ? (
            <p className="text-xs text-slate-400 py-3">Memuat riwayat...</p>
          ) : history.length ? (
            <div className="divide-y divide-slate-100 max-h-40 overflow-y-auto">
              {history.map((pm) => (
                <div
                  key={pm.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-800">
                      {PAYMENT_LABELS[pm.payment_method] ?? pm.payment_method}{" "}
                      <span className="font-normal text-slate-400">
                        · {pm.note || "-"}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatDateTime(pm.paid_at)} · {pm.received_by_name}
                    </div>
                  </div>
                  <strong className="text-emerald-700 shrink-0">
                    +{fmtMoney(pm.amount, currency)}
                  </strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-2">
              Belum ada pembayaran masuk untuk nota ini.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
