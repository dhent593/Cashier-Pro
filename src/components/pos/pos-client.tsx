"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building,
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import type {
  Category,
  CurrencySymbol,
  Customer,
  PaymentMethod,
  ProductWithStock,
} from "@/types/database";

interface CartItem {
  product_id: string;
  sku: string;
  name: string;
  unit_price: number;
  max_stock: number;
  discount_per_unit: number;
  qty: number;
  tax_rate: number;
}

interface POSClientProps {
  products: ProductWithStock[];
  categories: Category[];
  initialCustomers: Customer[];
  activeBranchId: string | null;
  activeBranchName: string;
  currency: CurrencySymbol;
  defaultTaxRate: number;
}

export function POSClient({
  products: initialProducts,
  categories,
  initialCustomers,
  activeBranchId,
  activeBranchName,
  currency,
  defaultTaxRate,
}: POSClientProps) {
  const router = useRouter();
  const searchRef = useRef<HTMLInputElement>(null);

  const [products] = useState<ProductWithStock[]>(initialProducts);
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [customerId, setCustomerId] = useState<string>(initialCustomers[0]?.id ?? "");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Mobile cart sheet
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Quick add customer modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custForm, setCustForm] = useState({ name: "", phone: "", address: "" });
  const [savingCust, setSavingCust] = useState(false);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = selectedCategory === "all" || p.category_id === selectedCategory;
      const matchQ =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [products, search, selectedCategory]);

  const totals = useMemo(() => {
    let subTotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    for (const it of cart) {
      const disc = Math.min(it.discount_per_unit, it.unit_price);
      const base = (it.unit_price - disc) * it.qty;
      const tax = Math.round(base * (it.tax_rate / 100) * 100) / 100;
      subTotal += base;
      discountTotal += disc * it.qty;
      taxTotal += tax;
    }
    const grandTotal = subTotal + taxTotal;
    const paidVal = amountPaid === "" ? grandTotal : Number(amountPaid) || 0;
    const change = Math.max(0, paidVal - grandTotal);
    return {
      subTotal,
      discountTotal,
      taxTotal,
      grandTotal,
      paidVal,
      change,
      totalQty: cart.reduce((s, i) => s + i.qty, 0),
    };
  }, [cart, amountPaid]);

  const addToCart = (p: ProductWithStock) => {
    if (p.stock <= 0) {
      toast.error(`Stok "${p.name}" sedang habis!`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product_id === p.id);
      if (idx > -1) {
        if (prev[idx].qty + 1 > p.stock) {
          toast.warning(`Maksimal stok tersedia: ${p.stock}`);
          return prev;
        }
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: p.id,
          sku: p.sku,
          name: p.name,
          unit_price: p.selling_price,
          max_stock: p.stock,
          discount_per_unit: 0,
          qty: 1,
          tax_rate: defaultTaxRate,
        },
      ];
    });
  };

  // Support tekan Enter di kolom pencarian (untuk barcode scanner USB)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactSku = products.find((p) => p.sku.toLowerCase() === q);
    if (exactSku) {
      addToCart(exactSku);
      setSearch("");
      return;
    }
    if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0]);
      setSearch("");
    }
  };

  const updateCartItem = (
    productId: string,
    field: "qty" | "discount_per_unit" | "tax_rate",
    value: string
  ) => {
    const num = Math.max(0, Number(value) || 0);
    setCart((prev) =>
      prev.map((it) => {
        if (it.product_id !== productId) return it;
        if (field === "qty") {
          const capped = Math.min(Math.max(1, Math.floor(num)), it.max_stock);
          if (num > it.max_stock) toast.warning(`Stok maksimal ${it.max_stock}`);
          return { ...it, qty: capped };
        }
        if (field === "discount_per_unit") {
          return { ...it, discount_per_unit: Math.min(num, it.unit_price) };
        }
        return { ...it, tax_rate: Math.min(100, num) };
      })
    );
  };

  const stepQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const target = prev.find((i) => i.product_id === productId);
      if (!target) return prev;
      const nextQty = target.qty + delta;
      if (nextQty <= 0) return prev.filter((i) => i.product_id !== productId);
      if (nextQty > target.max_stock) {
        toast.warning(`Stok maksimal ${target.max_stock}`);
        return prev;
      }
      return prev.map((i) => (i.product_id === productId ? { ...i, qty: nextQty } : i));
    });
  };

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.product_id !== productId));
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
        address: custForm.address.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message || "Gagal menambah pelanggan");
    } else {
      setCustomers((prev) => [data as Customer, ...prev]);
      setCustomerId(data.id);
      setCustForm({ name: "", phone: "", address: "" });
      setCustModalOpen(false);
      toast.success("Pelanggan ditambahkan & dipilih");
    }
    setSavingCust(false);
  };

  const handleCheckout = async () => {
    if (!activeBranchId) {
      toast.error("Tidak ada cabang aktif.");
      return;
    }
    if (!cart.length) {
      toast.warning("Keranjang belanja masih kosong.");
      return;
    }
    const finalPaid = amountPaid === "" ? totals.grandTotal : Number(amountPaid) || 0;
    if (finalPaid < totals.grandTotal) {
      toast.error("Nominal bayar kurang dari total tagihan.");
      return;
    }

    setSubmitting(true);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("create_sales_order", {
      p_branch_id: activeBranchId,
      p_customer_id: customerId || null,
      p_payment_method: paymentMethod,
      p_amount_paid: finalPaid,
      p_items: cart.map((it) => ({
        product_id: it.product_id,
        qty: it.qty,
        discount_per_unit: it.discount_per_unit,
        tax_rate: it.tax_rate,
      })),
      p_notes: notes.trim(),
      p_is_manual_receipt: false,
    });

    if (error || !data) {
      toast.error(error?.message || "Gagal menyelesaikan transaksi.");
      setSubmitting(false);
      return;
    }

    toast.success(`Transaksi ${data.invoice_number} berhasil!`);
    router.push(`/sales/${data.id}/receipt`);
  };

  const quickAmounts =
    currency === "Rp"
      ? [
          Math.ceil(totals.grandTotal / 10000) * 10000,
          Math.ceil(totals.grandTotal / 50000) * 50000,
          Math.ceil(totals.grandTotal / 100000) * 100000,
        ].filter((v, i, a) => v > totals.grandTotal && a.indexOf(v) === i)
      : [];

  const cartPanel = (
    <div className="bg-white rounded-2xl shadow-card flex flex-col h-full max-h-[calc(100vh-7.5rem)]">
      {/* Header Cart + Customer */}
      <div className="p-4 border-b border-slate-100 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-brand" />
            <h3 className="font-bold text-sm text-slate-800">
              Keranjang ({totals.totalQty})
            </h3>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setAmountPaid("");
              }}
              className="text-xs font-semibold text-red-500 hover:underline"
            >
              Kosongkan
            </button>
          )}
        </div>

        <div className="flex gap-2">
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium bg-white focus:outline-none focus:ring-2 focus:ring-brand/25"
          >
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.phone ? `(${c.phone})` : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setCustModalOpen(true)}
            title="Tambah pelanggan cepat"
            className="px-3 py-2 rounded-xl bg-brand-light text-brand hover:bg-brand hover:text-white transition shrink-0"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {cart.length === 0 ? (
          <div className="py-12 text-center text-slate-400">
            <ShoppingCart className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-xs font-medium">Klik barang di kiri untuk menambahkan</p>
            <p className="text-[11px] mt-1">Atau scan barcode & tekan Enter</p>
          </div>
        ) : (
          cart.map((it) => {
            const lineBase = (it.unit_price - it.discount_per_unit) * it.qty;
            const lineTotal = lineBase + lineBase * (it.tax_rate / 100);
            return (
              <div
                key={it.product_id}
                className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{it.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {it.sku} · {fmtMoney(it.unit_price, currency)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFromCart(it.product_id)}
                    className="text-slate-400 hover:text-red-500 transition shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => stepQty(it.product_id, -1)}
                      className="w-7 h-7 flex items-center justify-center hover:bg-slate-100 rounded-l-lg"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={it.max_stock}
                      value={it.qty}
                      onChange={(e) => updateCartItem(it.product_id, "qty", e.target.value)}
                      className="w-10 text-center text-xs font-bold focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepQty(it.product_id, 1)}
                      className="w-7 h-7 flex items-center justify-center hover:bg-slate-100 rounded-r-lg"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900">
                    {fmtMoney(lineTotal, currency)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <label className="text-[10px] text-slate-500">
                    Diskon / unit ({currency})
                    <input
                      type="number"
                      min={0}
                      value={it.discount_per_unit}
                      onChange={(e) =>
                        updateCartItem(it.product_id, "discount_per_unit", e.target.value)
                      }
                      className="mt-0.5 w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-right"
                    />
                  </label>
                  <label className="text-[10px] text-slate-500">
                    Pajak (%)
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={it.tax_rate}
                      onChange={(e) =>
                        updateCartItem(it.product_id, "tax_rate", e.target.value)
                      }
                      className="mt-0.5 w-full px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-right"
                    />
                  </label>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Checkout Footer */}
      <div className="p-4 border-t border-slate-100 space-y-3 bg-white rounded-b-2xl">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span>{fmtMoney(totals.subTotal, currency)}</span>
          </div>
          {totals.discountTotal > 0 && (
            <div className="flex justify-between text-emerald-600">
              <span>Diskon</span>
              <span>-{fmtMoney(totals.discountTotal, currency)}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-500">
            <span>Pajak</span>
            <span>{fmtMoney(totals.taxTotal, currency)}</span>
          </div>
          <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1.5 border-t border-slate-100">
            <span>Total</span>
            <span className="text-brand">{fmtMoney(totals.grandTotal, currency)}</span>
          </div>
        </div>

        {/* Metode Bayar */}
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
              onClick={() => setPaymentMethod(m.id)}
              className={`py-2 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1 transition ${
                paymentMethod === m.id
                  ? "border-brand bg-brand-light/40 text-brand"
                  : "border-slate-200 text-slate-600 hover:border-slate-300"
              }`}
            >
              <m.icon className="w-3.5 h-3.5" />
              {m.label}
            </button>
          ))}
        </div>

        {/* Nominal Bayar & Kembalian */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="text-[10px] font-semibold text-slate-500 block mb-1">
              Bayar ({currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              placeholder={String(Math.round(totals.grandTotal))}
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <div>
            <label className="text-[10px] font-semibold text-slate-500 block mb-1">
              Kembalian
            </label>
            <div className="w-full px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-extrabold truncate">
              {fmtMoney(totals.change, currency)}
            </div>
          </div>
        </div>

        {paymentMethod === "cash" && totals.grandTotal > 0 && quickAmounts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setAmountPaid(String(Math.round(totals.grandTotal)))}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
            >
              Uang Pas
            </button>
            {quickAmounts.slice(0, 2).map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountPaid(String(amt))}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
              >
                {fmtMoney(amt, currency)}
              </button>
            ))}
          </div>
        )}

        <input
          type="text"
          placeholder="Catatan nota (opsional)..."
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand/25"
        />

        <button
          type="button"
          onClick={handleCheckout}
          disabled={submitting || !cart.length}
          className="w-full py-3 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold text-sm shadow-md shadow-brand/25 transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <CheckCircle2 className="w-4 h-4" />
          {submitting ? "Memproses..." : "Bayar & Cetak Nota"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: KATALOG PRODUK */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          <div className="bg-white rounded-2xl shadow-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchRef}
                  type="text"
                  autoFocus
                  placeholder="Cari nama barang atau scan SKU lalu Enter..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
                />
              </div>
              <span className="text-xs font-semibold text-slate-400 shrink-0 px-2">
                {activeBranchName}
              </span>
            </div>

            {/* Kategori Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  selectedCategory === "all"
                    ? "bg-brand text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Semua
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                    selectedCategory === c.id
                      ? "bg-brand text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          {/* Grid Produk */}
          {filteredProducts.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredProducts.map((p) => {
                const inCart = cart.find((i) => i.product_id === p.id);
                const out = p.stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    disabled={out}
                    className={`relative text-left bg-white rounded-2xl shadow-card p-3.5 border-2 transition flex flex-col justify-between min-h-[118px] ${
                      out
                        ? "opacity-50 border-transparent cursor-not-allowed"
                        : inCart
                        ? "border-brand bg-brand-light/20"
                        : "border-transparent hover:border-brand/40 active:scale-[0.98]"
                    }`}
                  >
                    {inCart && (
                      <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-brand text-white text-[11px] font-bold flex items-center justify-center shadow">
                        {inCart.qty}
                      </span>
                    )}
                    <div>
                      <p className="font-mono text-[10px] text-slate-400">{p.sku}</p>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 mt-0.5 leading-snug">
                        {p.name}
                      </h4>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-1">
                      <span className="text-xs sm:text-sm font-extrabold text-brand">
                        {fmtMoney(p.selling_price, currency)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          out
                            ? "bg-red-50 text-red-600"
                            : p.stock <= p.branch_min_stock
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {out ? "Habis" : `${p.stock}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-card p-10 text-center text-slate-400 text-sm">
              Tidak ada produk yang cocok.
            </div>
          )}
        </div>

        {/* RIGHT: KERANJANG (DESKTOP) */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
          {cartPanel}
        </div>
      </div>

      {/* MOBILE FLOATING CART BAR */}
      {cart.length > 0 && (
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="lg:hidden fixed bottom-20 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-sm bg-slate-900 text-white rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between"
        >
          <span className="flex items-center gap-2 text-xs font-bold">
            <ShoppingCart className="w-4 h-4 text-brand-light" />
            {totals.totalQty} item
          </span>
          <span className="text-sm font-extrabold">
            {fmtMoney(totals.grandTotal, currency)} · Bayar →
          </span>
        </button>
      )}

      {/* MOBILE CART DRAWER */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-[2px] flex flex-col justify-end">
          <div className="bg-surface rounded-t-3xl max-h-[90vh] flex flex-col overflow-hidden fade-in">
            <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-slate-100">
              <span className="text-sm font-bold text-slate-800">Ringkasan Kasir</span>
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto flex-1">{cartPanel}</div>
          </div>
        </div>
      )}

      {/* QUICK ADD CUSTOMER MODAL */}
      <Modal
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title="Tambah Pelanggan Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleQuickCustomer} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Pelanggan *
            </label>
            <input
              type="text"
              required
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">No. HP</label>
            <input
              type="text"
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat</label>
            <input
              type="text"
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
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand text-white"
            >
              {savingCust ? "Menyimpan..." : "Simpan & Pilih"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
