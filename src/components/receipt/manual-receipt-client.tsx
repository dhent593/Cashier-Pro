"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney } from "@/lib/format";
import type { CurrencySymbol, Customer, PaymentMethod, Product } from "@/types/database";

interface ManualItem {
  id: string;
  product_id: string | null;
  name: string;
  sku: string;
  unit_price: string;
  discount_per_unit: string;
  qty: string;
  tax_rate: string;
}

interface ManualReceiptClientProps {
  customers: Customer[];
  products: Product[];
  activeBranchId: string | null;
  activeBranchName: string;
  currency: CurrencySymbol;
  defaultTaxRate: number;
}

export function ManualReceiptClient({
  customers,
  products,
  activeBranchId,
  activeBranchName,
  currency,
  defaultTaxRate,
}: ManualReceiptClientProps) {
  const router = useRouter();
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [items, setItems] = useState<ManualItem[]>([
    {
      id: "row-1",
      product_id: null,
      name: "",
      sku: "MANUAL",
      unit_price: "0",
      discount_per_unit: "0",
      qty: "1",
      tax_rate: String(defaultTaxRate),
    },
  ]);

  const totals = useMemo(() => {
    let subTotal = 0;
    let taxTotal = 0;
    for (const it of items) {
      const price = Math.max(0, Number(it.unit_price) || 0);
      const disc = Math.min(price, Math.max(0, Number(it.discount_per_unit) || 0));
      const qty = Math.max(0, Math.floor(Number(it.qty) || 0));
      const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
      const base = (price - disc) * qty;
      subTotal += base;
      taxTotal += Math.round(base * (taxRate / 100) * 100) / 100;
    }
    const grandTotal = subTotal + taxTotal;
    const paidVal = amountPaid === "" ? grandTotal : Number(amountPaid) || 0;
    return { subTotal, taxTotal, grandTotal, paidVal, change: Math.max(0, paidVal - grandTotal) };
  }, [items, amountPaid]);

  const addRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}`,
        product_id: null,
        name: "",
        sku: "MANUAL",
        unit_price: "0",
        discount_per_unit: "0",
        qty: "1",
        tax_rate: String(defaultTaxRate),
      },
    ]);
  };

  const pickProduct = (rowId: string, pid: string) => {
    const prod = products.find((p) => p.id === pid);
    setItems((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (!prod) {
          return { ...r, product_id: null, sku: "MANUAL" };
        }
        return {
          ...r,
          product_id: prod.id,
          name: prod.name,
          sku: prod.sku,
          unit_price: String(prod.selling_price),
        };
      })
    );
  };

  const updateRow = (rowId: string, field: keyof ManualItem, val: string) => {
    setItems((prev) => prev.map((r) => (r.id === rowId ? { ...r, [field]: val } : r)));
  };

  const removeRow = (rowId: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      toast.error("Tidak ada cabang aktif.");
      return;
    }
    const validItems = items.filter((it) => it.name.trim() && Number(it.qty) > 0);
    if (!validItems.length) {
      toast.warning("Isi minimal 1 item nota dengan nama dan qty > 0.");
      return;
    }
    if (totals.paidVal < totals.grandTotal) {
      toast.error("Nominal bayar kurang dari total nota.");
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("create_sales_order", {
      p_branch_id: activeBranchId,
      p_customer_id: customerId || null,
      p_payment_method: paymentMethod,
      p_amount_paid: totals.paidVal,
      p_items: validItems.map((it) => ({
        product_id: it.product_id,
        name: it.name.trim(),
        sku: it.sku.trim() || "MANUAL",
        unit_price: Math.max(0, Number(it.unit_price) || 0),
        discount_per_unit: Math.max(0, Number(it.discount_per_unit) || 0),
        qty: Math.max(1, Math.floor(Number(it.qty) || 1)),
        tax_rate: Math.min(100, Math.max(0, Number(it.tax_rate) || 0)),
      })),
      p_notes: notes.trim(),
      p_is_manual_receipt: true,
    });

    if (error || !data) {
      toast.error(error?.message || "Gagal membuat nota.");
      setSaving(false);
      return;
    }

    toast.success(`Nota ${data.invoice_number} berhasil dibuat!`);
    router.push(`/sales/${data.id}/receipt`);
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-4xl space-y-5 fade-in">
      <div className="bg-white rounded-2xl shadow-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center">
            <FilePlus2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Buat Nota Manual / Cepat</h3>
            <p className="text-xs text-slate-400">
              Cabang: <strong>{activeBranchName}</strong>. Bisa memilih barang katalog (otomatis
              potong stok) atau menulis item jasa/custom.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Pelanggan</label>
            <select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">Walk-in Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Metode Pembayaran
            </label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="cash">Cash</option>
              <option value="transfer">Transfer</option>
              <option value="qris">QRIS</option>
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
              Daftar Item Nota
            </h4>
            <button
              type="button"
              onClick={addRow}
              className="px-3 py-1.5 rounded-xl bg-brand-light text-brand hover:bg-brand hover:text-white text-xs font-semibold transition inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Baris
            </button>
          </div>

          {items.map((it, idx) => (
            <div
              key={it.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-500">Item #{idx + 1}</span>
                {items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRow(it.id)}
                    className="text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={it.product_id ?? ""}
                  onChange={(e) => pickProduct(it.id, e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                >
                  <option value="">-- Item Manual / Custom --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} ({fmtMoney(p.selling_price, currency)})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Nama barang / jasa..."
                  value={it.name}
                  onChange={(e) => updateRow(it.id, "name", e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="text-[10px] font-semibold text-slate-500">
                  Harga ({currency})
                  <input
                    type="number"
                    min="0"
                    step="any"
                    readOnly={Boolean(it.product_id)}
                    value={it.unit_price}
                    onChange={(e) => updateRow(it.id, "unit_price", e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white read-only:bg-slate-100"
                  />
                </label>
                <label className="text-[10px] font-semibold text-slate-500">
                  Diskon/unit
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={it.discount_per_unit}
                    onChange={(e) => updateRow(it.id, "discount_per_unit", e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                </label>
                <label className="text-[10px] font-semibold text-slate-500">
                  Qty
                  <input
                    type="number"
                    min="1"
                    value={it.qty}
                    onChange={(e) => updateRow(it.id, "qty", e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white font-bold"
                  />
                </label>
                <label className="text-[10px] font-semibold text-slate-500">
                  Pajak (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={it.tax_rate}
                    onChange={(e) => updateRow(it.id, "tax_rate", e.target.value)}
                    className="mt-0.5 w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan tambahan..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nominal Bayar ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="any"
              placeholder={String(Math.round(totals.grandTotal))}
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
            />
          </div>
          <div className="p-3 rounded-xl bg-brand-light/50 flex flex-col justify-center">
            <span className="text-[11px] text-brand-active font-medium">Grand Total</span>
            <strong className="text-lg font-extrabold text-brand">
              {fmtMoney(totals.grandTotal, currency)}
            </strong>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-bold shadow-md shadow-brand/25 transition inline-flex items-center gap-2 disabled:opacity-60"
          >
            <Printer className="w-4 h-4" />
            {saving ? "Menyimpan..." : "Simpan & Buka Nota Thermal"}
          </button>
        </div>
      </div>
    </form>
  );
}
