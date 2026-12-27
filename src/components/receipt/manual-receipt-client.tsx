"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Banknote,
  Building,
  CalendarClock,
  FilePlus2,
  Plus,
  Printer,
  QrCode,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney, formatDate, formatThousandInput, parseThousandInput } from "@/lib/format";
import { CustomerPicker } from "@/components/customers/customer-picker";
import { Modal } from "@/components/ui/modal";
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

function getTodayDateInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function ManualReceiptClient({
  customers: initialCustomers,
  products,
  activeBranchId,
  activeBranchName,
  currency,
  defaultTaxRate,
}: ManualReceiptClientProps) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);
  const [customerId, setCustomerId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(getTodayDateInput);
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custForm, setCustForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [savingCust, setSavingCust] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [dueDays, setDueDays] = useState("14");
  const [customDueDate, setCustomDueDate] = useState("");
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

  const isTempo = paymentMethod === "tempo";

  const computedDueDate = useMemo(() => {
    if (customDueDate) return customDueDate;
    const days = Math.max(0, Math.floor(Number(dueDays) || 0));
    const base = invoiceDate ? new Date(`${invoiceDate}T00:00:00`) : new Date();
    base.setDate(base.getDate() + days);
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(
      base.getDate()
    ).padStart(2, "0")}`;
  }, [dueDays, customDueDate, invoiceDate]);

  const totals = useMemo(() => {
    let subTotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    for (const it of items) {
      const price = parseThousandInput(it.unit_price);
      const disc = Math.min(price, parseThousandInput(it.discount_per_unit));
      const qty = parseThousandInput(it.qty);
      const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
      const base = (price - disc) * qty;
      subTotal += base;
      discountTotal += disc * qty;
      taxTotal += Math.round(base * (taxRate / 100) * 100) / 100;
    }
    const grandTotal = subTotal + taxTotal;
    const paidVal = isTempo
      ? parseThousandInput(amountPaid)
      : amountPaid === ""
      ? grandTotal
      : parseThousandInput(amountPaid);
    const remaining = isTempo ? Math.max(0, grandTotal - paidVal) : 0;
    const shortfall = Math.max(0, grandTotal - paidVal);
    const overpaid = Math.max(0, paidVal - grandTotal);
    return {
      subTotal,
      discountTotal,
      taxTotal,
      grandTotal,
      paidVal,
      remaining,
      shortfall,
      overpaid,
      change: isTempo ? 0 : overpaid,
      itemCount: items.reduce((s, it) => s + parseThousandInput(it.qty), 0),
    };
  }, [items, amountPaid, isTempo]);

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
          unit_price: formatThousandInput(String(Math.round(prod.selling_price))),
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

  const handleQuickCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCust(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("customers")
      .insert({
        name: custForm.name.trim(),
        phone: custForm.phone.trim(),
        email: custForm.email.trim(),
        address: custForm.address.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message || "Gagal menambah pelanggan");
    } else {
      setCustomers((prev) => [data as Customer, ...prev]);
      setCustomerId(data.id);
      setCustForm({ name: "", phone: "", email: "", address: "" });
      setCustModalOpen(false);
      toast.success("Pelanggan ditambahkan & dipilih");
    }
    setSavingCust(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      toast.error("Tidak ada cabang aktif.");
      return;
    }
    const validItems = items.filter((it) => it.name.trim() && parseThousandInput(it.qty) > 0);
    if (!validItems.length) {
      toast.warning("Isi minimal 1 item nota dengan nama dan qty > 0.");
      return;
    }
    if (isTempo && totals.paidVal > totals.grandTotal) {
      toast.error("Uang muka (DP) tidak boleh melebihi total nota.");
      return;
    }
    if (!isTempo && totals.paidVal < totals.grandTotal) {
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
        unit_price: parseThousandInput(it.unit_price),
        discount_per_unit: parseThousandInput(it.discount_per_unit),
        qty: Math.max(1, parseThousandInput(it.qty)),
        tax_rate: Math.min(100, Math.max(0, Number(it.tax_rate) || 0)),
      })),
      p_notes: notes.trim(),
      p_is_manual_receipt: true,
      p_due_days: isTempo && !customDueDate ? Math.max(0, Math.floor(Number(dueDays) || 7)) : null,
      p_due_date: isTempo ? computedDueDate : null,
    });

    if (error || !data) {
      toast.error(error?.message || "Gagal membuat nota.");
      setSaving(false);
      return;
    }

    // Jika tanggal nota berbeda dari hari ini, sinkronkan created_at melalui API server
    if (invoiceDate && invoiceDate !== getTodayDateInput()) {
      const dateRes = await fetch("/api/receipts/date", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: data.id, orderDate: invoiceDate }),
      });
      if (!dateRes.ok) {
        const errJson = await dateRes.json().catch(() => null);
        toast.warning(
          errJson?.error ||
            "Nota tersimpan, tetapi tanggal nota gagal disesuaikan ke tanggal pilihan."
        );
      }
    }

    toast.success(`Nota ${data.invoice_number} berhasil dibuat!`);
    router.push(`/sales/${data.id}/receipt?format=a4`);
  };

  return (
    <>
    <form
      onSubmit={handleSubmit}
      className="w-full md:h-full md:min-h-0 flex flex-col fade-in"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full md:flex-1 md:min-h-0">
        {/* LEFT COLUMN: HEADER, PELANGGAN & DAFTAR ITEM NOTA (FULL & SCROLLABLE) */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl shadow-card flex flex-col md:h-full md:min-h-0">
          {/* Header & Customer */}
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0">
                  <FilePlus2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">
                    Buat Nota / Surat Invoice (Tunai & Tempo)
                  </h3>
                  <p className="text-xs text-slate-400">
                    Cabang: <strong className="text-slate-600">{activeBranchName}</strong> ·
                    Otomatis terbuka format <strong>Surat / Invoice A4</strong> setelah disimpan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={addRow}
                className="px-3.5 py-2 rounded-xl bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-bold transition inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> Tambah Baris Item
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-8">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Pelanggan {isTempo ? "(Disarankan pilih pelanggan)" : ""}
                </label>
                <CustomerPicker
                  customers={customers}
                  value={customerId}
                  onChange={setCustomerId}
                  onQuickAdd={() => setCustModalOpen(true)}
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Tanggal Nota
                </label>
                <input
                  type="date"
                  required
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
              </div>
            </div>
          </div>

          {/* Scrollable Item List */}
          <div className="flex-1 min-h-0 overflow-y-auto max-h-[55vh] md:max-h-none p-4 sm:p-5 space-y-3">
            {items.map((it, idx) => {
              const price = parseThousandInput(it.unit_price);
              const disc = Math.min(price, parseThousandInput(it.discount_per_unit));
              const qty = parseThousandInput(it.qty);
              const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
              const lineBase = (price - disc) * qty;
              const lineTotal = lineBase + Math.round(lineBase * (taxRate / 100) * 100) / 100;

              return (
                <div
                  key={it.id}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-600">
                      Item #{idx + 1}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs sm:text-sm font-extrabold text-brand-active">
                        {fmtMoney(lineTotal, currency)}
                      </span>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(it.id)}
                          className="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center transition"
                          title="Hapus baris"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    <label className="text-[11px] font-semibold text-slate-500 block">
                      Ambil dari Katalog / Manual
                      <select
                        value={it.product_id ?? ""}
                        onChange={(e) => pickProduct(it.id, e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand/25"
                      >
                        <option value="">-- Item Manual / Custom --</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name} ({fmtMoney(p.selling_price, currency)})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500 block">
                      Nama Barang / Jasa *
                      <input
                        type="text"
                        required
                        placeholder="Ketik nama barang / jasa..."
                        value={it.name}
                        onChange={(e) => updateRow(it.id, "name", e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand/25"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <label className="text-[11px] font-semibold text-slate-500">
                      Harga ({currency})
                      <input
                        type="text"
                        inputMode="numeric"
                        readOnly={Boolean(it.product_id)}
                        placeholder="0"
                        value={it.unit_price}
                        onChange={(e) =>
                          updateRow(it.id, "unit_price", formatThousandInput(e.target.value))
                        }
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800 read-only:bg-slate-100"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      Diskon/unit
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={it.discount_per_unit}
                        onChange={(e) =>
                          updateRow(
                            it.id,
                            "discount_per_unit",
                            formatThousandInput(e.target.value)
                          )
                        }
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white text-slate-800"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      Qty
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="1"
                        value={it.qty}
                        onChange={(e) =>
                          updateRow(it.id, "qty", formatThousandInput(e.target.value))
                        }
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white font-bold text-slate-800"
                      />
                    </label>
                    <label className="text-[11px] font-semibold text-slate-500">
                      Pajak (%)
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={it.tax_rate}
                        onChange={(e) => updateRow(it.id, "tax_rate", e.target.value)}
                        className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white text-slate-800"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: METODE PEMBAYARAN, TEMPO, RINGKASAN & SUBMIT */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card p-5 flex flex-col justify-between gap-4 md:h-full md:overflow-y-auto">
          <div className="space-y-4">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Metode Pembayaran
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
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
                      if (m.id === "tempo") setAmountPaid("0");
                      else setAmountPaid("");
                    }}
                    className={`py-2.5 px-3 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      paymentMethod === m.id
                        ? "border-brand bg-brand-light/50 text-brand-active"
                        : "border-slate-200 text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    <m.icon className="w-4 h-4" />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Panel Khusus Pembayaran Tempo */}
            {isTempo && (
              <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-3">
                <div className="flex items-center justify-between gap-2 text-amber-800">
                  <span className="text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4" /> Jatuh Tempo
                  </span>
                  <strong className="text-xs">{formatDate(computedDueDate)}</strong>
                </div>

                {!customerId && (
                  <div className="flex items-start gap-2 text-[11px] text-amber-800 bg-white/80 p-2.5 rounded-xl border border-amber-200">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Nota masih atas nama <strong>Walk-in Customer</strong>. Sebaiknya pilih
                      pelanggan agar piutang & pengingat WA tercatat rapi.
                    </span>
                  </div>
                )}

                <div className="flex gap-1.5">
                  {["7", "14", "30"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setDueDays(d);
                        setCustomDueDate("");
                      }}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                        !customDueDate && dueDays === d
                          ? "bg-amber-600 text-white"
                          : "bg-white border border-amber-200 text-amber-800 hover:bg-amber-100"
                      }`}
                    >
                      {d} Hari
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[10.5px] font-semibold text-amber-900">
                    Custom Hari
                    <input
                      type="text"
                      inputMode="numeric"
                      value={dueDays}
                      onChange={(e) => {
                        setDueDays(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, ""));
                        setCustomDueDate("");
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-xs font-bold"
                    />
                  </label>
                  <label className="text-[10.5px] font-semibold text-amber-900">
                    Pilih Tanggal
                    <input
                      type="date"
                      value={customDueDate}
                      onChange={(e) => setCustomDueDate(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white text-xs"
                    />
                  </label>
                </div>
              </div>
            )}

            {/* Nominal Bayar / DP (font besar + kalkulasi live kekurangan/kembalian) */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  {isTempo ? "Uang Muka / DP" : "Nominal Bayar"}
                </label>
                <div className="flex gap-1.5">
                  {isTempo ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setAmountPaid("0")}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                      >
                        DP 0
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setAmountPaid(
                            formatThousandInput(String(Math.round(totals.grandTotal / 2)))
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                      >
                        50%
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setAmountPaid(
                          formatThousandInput(String(Math.round(totals.grandTotal)))
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-brand-light hover:bg-brand text-[11px] font-bold text-brand-active hover:text-white transition"
                    >
                      Uang Pas
                    </button>
                  )}
                </div>
              </div>

              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-base font-extrabold text-slate-400 pointer-events-none">
                  {currency}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={
                    isTempo
                      ? "0"
                      : formatThousandInput(String(Math.round(totals.grandTotal)))
                  }
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(formatThousandInput(e.target.value))}
                  className={`w-full pl-12 pr-4 py-3 rounded-xl border-2 text-2xl sm:text-3xl font-extrabold tracking-tight focus:outline-none focus:ring-2 transition ${
                    totals.shortfall > 0 && !isTempo
                      ? "border-red-300 bg-red-50/40 text-red-700 focus:ring-red-200"
                      : totals.overpaid > 0 && isTempo
                      ? "border-red-300 bg-red-50/40 text-red-700 focus:ring-red-200"
                      : "border-slate-200 bg-white text-slate-900 focus:ring-brand/25 focus:border-brand"
                  }`}
                />
              </div>

              {/* Kalkulasi Live Kekurangan / Sisa / Kembalian */}
              {totals.grandTotal > 0 && (
                <>
                  {totals.shortfall > 0 ? (
                    <div
                      className={`p-3 rounded-xl border flex flex-col gap-1.5 ${
                        isTempo
                          ? "bg-amber-50 border-amber-200 text-amber-800"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {isTempo ? "Sisa Tagihan (Tempo)" : "Kurang Bayar"}
                        </span>
                        <span className="text-lg sm:text-xl font-extrabold">
                          {fmtMoney(totals.shortfall, currency)}
                        </span>
                      </div>
                      {!isTempo && (
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span>Ubah ke Tempo jika dibayar sebagian/nanti.</span>
                          <button
                            type="button"
                            onClick={() => setPaymentMethod("tempo")}
                            className="font-bold underline hover:opacity-80 shrink-0"
                          >
                            Pakai Tempo →
                          </button>
                        </div>
                      )}
                    </div>
                  ) : totals.overpaid > 0 ? (
                    isTempo ? (
                      <div className="p-3 rounded-xl border bg-red-50 border-red-200 text-red-700 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          DP Melebihi Total
                        </span>
                        <span className="text-lg font-extrabold">
                          +{fmtMoney(totals.overpaid, currency)}
                        </span>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-700 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          Kembalian
                        </span>
                        <span className="text-lg sm:text-xl font-extrabold">
                          {fmtMoney(totals.overpaid, currency)}
                        </span>
                      </div>
                    )
                  ) : (
                    <div className="p-3 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-700 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider">
                        Status Pembayaran
                      </span>
                      <span className="text-sm font-extrabold">Lunas (Uang Pas)</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Catatan */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Catatan / Syarat Surat
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Contoh: Pembayaran transfer sebelum tanggal jatuh tempo..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
          </div>

          {/* Ringkasan Keuangan & Tombol Simpan */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal ({totals.itemCount} qty)</span>
                <span className="font-semibold text-slate-700">
                  {fmtMoney(totals.subTotal, currency)}
                </span>
              </div>
              {totals.discountTotal > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Total Diskon</span>
                  <span className="font-semibold">
                    -{fmtMoney(totals.discountTotal, currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-slate-500">
                <span>Pajak</span>
                <span className="font-semibold text-slate-700">
                  {fmtMoney(totals.taxTotal, currency)}
                </span>
              </div>
              {!isTempo && totals.change > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold">
                  <span>Kembalian</span>
                  <span>{fmtMoney(totals.change, currency)}</span>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-brand-light/70 border border-brand/20">
              <span className="text-[11px] font-bold uppercase tracking-wider text-brand-active block">
                {isTempo ? "Sisa Tagihan Tempo" : "Grand Total"}
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-brand-active tracking-tight mt-0.5">
                {fmtMoney(isTempo ? totals.remaining : totals.grandTotal, currency)}
              </div>
              {isTempo && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Total Invoice: {fmtMoney(totals.grandTotal, currency)} · DP:{" "}
                  {fmtMoney(totals.paidVal, currency)}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-bold shadow-md shadow-brand/25 transition inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Printer className="w-4 h-4" />
              {saving ? "Menyimpan..." : "Simpan & Buka Surat Invoice A4"}
            </button>
          </div>
        </div>
      </div>
    </form>

    <Modal
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title="Tambah Pelanggan Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleQuickCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Lengkap *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Budi Santoso"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP
              </label>
              <input
                type="text"
                placeholder="Contoh: 081234567890"
                value={custForm.phone}
                onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email
              </label>
              <input
                type="email"
                placeholder="Contoh: budi@email.com"
                value={custForm.email}
                onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat</label>
            <input
              type="text"
              placeholder="Contoh: Jl. Malioboro No. 10, Yogyakarta"
              value={custForm.address}
              onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCust}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {savingCust ? "Menyimpan..." : "Simpan & Pilih"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
