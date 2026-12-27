"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  FileSpreadsheet,
  Plus,
  Printer,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatDate,
  formatThousandInput,
  parseThousandInput,
} from "@/lib/format";
import { CustomerPicker } from "@/components/customers/customer-picker";
import { Modal } from "@/components/ui/modal";
import type { CurrencySymbol, Customer, Product } from "@/types/database";

interface QuoteDraftItem {
  id: string;
  product_id: string | null;
  name: string;
  sku: string;
  unit: string;
  unit_price: string;
  discount_per_unit: string;
  qty: string;
  tax_rate: string;
}

const DEFAULT_TERMS = [
  "1. Harga berlaku sesuai masa berlaku surat penawaran.",
  "2. Waktu pengerjaan / pengiriman dikonfirmasi setelah PO atau persetujuan diterima.",
  "3. Pembayaran dapat dilakukan melalui transfer ke rekening resmi kami.",
].join("\n");

interface QuotationFormProps {
  customers: Customer[];
  products: Product[];
  activeBranchId: string | null;
  activeBranchName: string;
  currency: CurrencySymbol;
  defaultTaxRate: number;
  userId: string;
  userName: string;
}

export function QuotationForm({
  customers: initialCustomers,
  products,
  activeBranchId,
  activeBranchName,
  currency,
  defaultTaxRate,
  userId,
  userName,
}: QuotationFormProps) {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);
  const [customerId, setCustomerId] = useState("");
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custForm, setCustForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [savingCust, setSavingCust] = useState(false);

  const [subject, setSubject] = useState("Penawaran Harga Barang & Jasa");
  const [introText, setIntroText] = useState(
    "Dengan hormat, bersama surat ini kami bermaksud menyampaikan penawaran harga terbaik untuk kebutuhan Bapak/Ibu sebagai berikut:"
  );
  const [validDays, setValidDays] = useState("14");
  const [customValidUntil, setCustomValidUntil] = useState("");
  const [terms, setTerms] = useState(DEFAULT_TERMS);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [items, setItems] = useState<QuoteDraftItem[]>([
    {
      id: "row-1",
      product_id: null,
      name: "",
      sku: "CUSTOM",
      unit: "pcs",
      unit_price: "",
      discount_per_unit: "",
      qty: "1",
      tax_rate: String(defaultTaxRate),
    },
  ]);

  const computedValidUntil = useMemo(() => {
    if (customValidUntil) return customValidUntil;
    const days = Math.max(0, Math.floor(Number(validDays) || 0));
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  }, [validDays, customValidUntil]);

  const computedValidDays = useMemo(() => {
    if (!customValidUntil) return Math.max(0, Math.floor(Number(validDays) || 0));
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(`${customValidUntil}T00:00:00`);
    return Math.max(0, Math.round((target.getTime() - today.getTime()) / 86400000));
  }, [validDays, customValidUntil]);

  const totals = useMemo(() => {
    let subTotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let itemCount = 0;
    for (const it of items) {
      const price = parseThousandInput(it.unit_price);
      const disc = Math.min(price, parseThousandInput(it.discount_per_unit));
      const qty = parseThousandInput(it.qty);
      const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
      const base = (price - disc) * qty;
      subTotal += base;
      discountTotal += disc * qty;
      taxTotal += Math.round(base * (taxRate / 100) * 100) / 100;
      itemCount += qty;
    }
    return {
      subTotal,
      discountTotal,
      taxTotal,
      grandTotal: subTotal + taxTotal,
      itemCount,
    };
  }, [items]);

  const addRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: null,
        name: "",
        sku: "CUSTOM",
        unit: "pcs",
        unit_price: "",
        discount_per_unit: "",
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
          return { ...r, product_id: null, sku: "CUSTOM" };
        }
        return {
          ...r,
          product_id: prod.id,
          name: prod.name,
          sku: prod.sku,
          unit: prod.unit || "pcs",
          unit_price: formatThousandInput(String(Math.round(prod.selling_price))),
        };
      })
    );
  };

  const updateRow = (rowId: string, field: keyof QuoteDraftItem, val: string) => {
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
      toast.error("Pilih cabang aktif terlebih dahulu.");
      return;
    }

    const validItems = items.filter(
      (it) => it.name.trim() && parseThousandInput(it.qty) > 0
    );
    if (!validItems.length) {
      toast.warning("Isi minimal 1 item penawaran dengan nama dan qty > 0.");
      return;
    }

    setSaving(true);
    const supabase = createClient();

    const { data: quotationNumber, error: seqErr } = await supabase.rpc(
      "next_quotation_number",
      { p_branch_id: activeBranchId }
    );
    if (seqErr || !quotationNumber) {
      toast.error(seqErr?.message || "Gagal membuat nomor penawaran.");
      setSaving(false);
      return;
    }

    const selectedCustomer = customers.find((c) => c.id === customerId) ?? null;

    const { data: quotation, error: qErr } = await supabase
      .from("quotations")
      .insert({
        branch_id: activeBranchId,
        quotation_number: quotationNumber,
        customer_id: selectedCustomer?.id ?? null,
        customer_name_snapshot: selectedCustomer?.name ?? "Walk-in Customer",
        customer_phone_snapshot: selectedCustomer?.phone ?? "",
        customer_email_snapshot: selectedCustomer?.email ?? "",
        customer_address_snapshot: selectedCustomer?.address ?? "",
        subject: subject.trim() || "Penawaran Harga Barang & Jasa",
        intro_text: introText.trim(),
        valid_days: computedValidDays,
        valid_until: computedValidUntil,
        sub_total: totals.subTotal,
        discount_total: totals.discountTotal,
        tax_total: totals.taxTotal,
        grand_total: totals.grandTotal,
        status: "draft",
        notes: notes.trim(),
        terms: terms.trim(),
        created_by: userId,
        created_by_name: userName,
      })
      .select("id, quotation_number")
      .single();

    if (qErr || !quotation) {
      toast.error(qErr?.message || "Gagal menyimpan surat penawaran.");
      setSaving(false);
      return;
    }

    const payloadItems = validItems.map((it, idx) => {
      const price = parseThousandInput(it.unit_price);
      const disc = Math.min(price, parseThousandInput(it.discount_per_unit));
      const qty = Math.max(1, parseThousandInput(it.qty));
      const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
      const base = (price - disc) * qty;
      const lineTotal = base + Math.round(base * (taxRate / 100) * 100) / 100;
      return {
        quotation_id: quotation.id,
        product_id: it.product_id,
        product_name_snapshot: it.name.trim(),
        sku_snapshot: it.sku.trim() || "CUSTOM",
        unit: it.unit.trim() || "pcs",
        unit_price: price,
        discount_per_unit: disc,
        qty,
        tax_rate: taxRate,
        line_total: lineTotal,
        sort_order: idx,
      };
    });

    const { error: itemErr } = await supabase
      .from("quotation_items")
      .insert(payloadItems);

    if (itemErr) {
      // Rollback header penawaran agar tidak tersisa data kosong (orphan)
      await supabase.from("quotations").delete().eq("id", quotation.id);
      toast.error(itemErr.message);
      setSaving(false);
      return;
    }

    toast.success(`Penawaran ${quotation.quotation_number} berhasil dibuat!`);
    router.push(`/quotations/${quotation.id}`);
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="w-full md:h-full md:min-h-0 flex flex-col fade-in"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full md:flex-1 md:min-h-0">
          {/* LEFT: Header, Customer, Intro & Item List */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl shadow-card flex flex-col md:h-full md:min-h-0">
            <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-slate-800">
                      Buat Surat Penawaran Harga
                    </h3>
                    <p className="text-xs text-slate-400">
                      Cabang: <strong className="text-slate-600">{activeBranchName}</strong> ·
                      Tidak memotong stok sampai dikonversi menjadi Nota.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    href="/quotations"
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Kembali
                  </Link>
                  <button
                    type="button"
                    onClick={addRow}
                    className="px-3.5 py-2 rounded-xl bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-bold transition inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Tambah Baris
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Kepada Pelanggan
                  </label>
                  <CustomerPicker
                    customers={customers}
                    value={customerId}
                    onChange={setCustomerId}
                    onQuickAdd={() => setCustModalOpen(true)}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Perihal Surat *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Contoh: Penawaran Pengadaan CCTV 8 Kamera"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
                  />
                </div>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto max-h-[55vh] md:max-h-none p-4 sm:p-5 space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Kalimat Pembuka Surat
                </label>
                <textarea
                  rows={2}
                  value={introText}
                  onChange={(e) => setIntroText(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
              </div>

              {items.map((it, idx) => {
                const price = parseThousandInput(it.unit_price);
                const disc = Math.min(price, parseThousandInput(it.discount_per_unit));
                const qty = parseThousandInput(it.qty);
                const taxRate = Math.min(100, Math.max(0, Number(it.tax_rate) || 0));
                const base = (price - disc) * qty;
                const lineTotal = base + Math.round(base * (taxRate / 100) * 100) / 100;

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

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                      <label className="md:col-span-4 text-[11px] font-semibold text-slate-500 block">
                        Katalog / Custom
                        <select
                          value={it.product_id ?? ""}
                          onChange={(e) => pickProduct(it.id, e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800"
                        >
                          <option value="">-- Item Jasa / Custom --</option>
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} — {p.name} ({fmtMoney(p.selling_price, currency)})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="md:col-span-6 text-[11px] font-semibold text-slate-500 block">
                        Nama Barang / Jasa / Spesifikasi *
                        <input
                          type="text"
                          required
                          placeholder="Ketik nama barang, tipe, atau jasa..."
                          value={it.name}
                          onChange={(e) => updateRow(it.id, "name", e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800"
                        />
                      </label>
                      <label className="md:col-span-2 text-[11px] font-semibold text-slate-500 block">
                        Satuan
                        <input
                          type="text"
                          placeholder="pcs"
                          value={it.unit}
                          onChange={(e) => updateRow(it.id, "unit", e.target.value)}
                          className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-normal text-slate-800"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <label className="text-[11px] font-semibold text-slate-500">
                        Harga ({currency})
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={it.unit_price}
                          onChange={(e) =>
                            updateRow(
                              it.id,
                              "unit_price",
                              formatThousandInput(e.target.value)
                            )
                          }
                          className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-200 text-xs sm:text-sm bg-white font-semibold text-slate-800"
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

          {/* RIGHT: Validity, Terms, Summary & Submit */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card p-5 flex flex-col justify-between gap-4 md:h-full md:overflow-y-auto">
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-700">
                  <span className="font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-brand" /> Masa Berlaku
                  </span>
                  <strong className="text-brand-active">
                    s/d {formatDate(computedValidUntil)}
                  </strong>
                </div>
                <div className="flex gap-1.5">
                  {["7", "14", "30"].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setValidDays(d);
                        setCustomValidUntil("");
                      }}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                        !customValidUntil && validDays === d
                          ? "bg-brand text-white"
                          : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {d} Hari
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[10.5px] font-semibold text-slate-600">
                    Custom Hari
                    <input
                      type="text"
                      inputMode="numeric"
                      value={validDays}
                      onChange={(e) => {
                        setValidDays(
                          e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "")
                        );
                        setCustomValidUntil("");
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                    />
                  </label>
                  <label className="text-[10.5px] font-semibold text-slate-600">
                    Pilih Tanggal
                    <input
                      type="date"
                      value={customValidUntil}
                      onChange={(e) => setCustomValidUntil(e.target.value)}
                      className="mt-1 w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs"
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Syarat & Ketentuan Surat
                </label>
                <textarea
                  rows={4}
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Garansi unit 1 tahun resmi..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand/25"
                />
              </div>
            </div>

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
              </div>

              <div className="p-4 rounded-2xl bg-brand-light/70 border border-brand/20">
                <span className="text-[11px] font-bold uppercase tracking-wider text-brand-active block">
                  Total Penawaran
                </span>
                <div className="text-2xl sm:text-3xl font-extrabold text-brand-active tracking-tight mt-0.5">
                  {fmtMoney(totals.grandTotal, currency)}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-bold shadow-md shadow-brand/25 transition inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Printer className="w-4 h-4" />
                {saving ? "Menyimpan..." : "Simpan & Buka Surat Penawaran A4"}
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
              Nama Lengkap / Instansi *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: PT Maju Bersama"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP / WA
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
                placeholder="Contoh: info@perusahaan.com"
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
              placeholder="Contoh: Jl. Sudirman No. 12, Yogyakarta"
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
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand text-white disabled:opacity-60"
            >
              {savingCust ? "Menyimpan..." : "Simpan & Pilih"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
