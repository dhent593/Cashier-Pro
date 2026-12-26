"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Building,
  Check,
  CheckCircle2,
  Minus,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  Trash2,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import {
  CheckoutConfirmModal,
  ReceiptPreviewModal,
} from "@/components/pos/checkout-modals";
import type {
  Branch,
  Category,
  Customer,
  PaymentMethod,
  ProductWithStock,
  SalesOrder,
  SalesOrderItem,
  StoreSettings,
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
  activeBranch: Branch | null;
  settings: StoreSettings;
  cashierName: string;
}

export function POSClient({
  products: initialProducts,
  categories,
  initialCustomers,
  activeBranch,
  settings,
  cashierName,
}: POSClientProps) {
  const activeBranchId = activeBranch?.id ?? null;
  const activeBranchName = activeBranch?.name ?? "-";
  const currency = settings.currency;
  const defaultTaxRate = Number(settings.default_tax_rate) || 0;

  const searchRef = useRef<HTMLInputElement>(null);
  const custBoxRef = useRef<HTMLDivElement>(null);

  const [products, setProducts] = useState<ProductWithStock[]>(initialProducts);
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  // Default ke Walk-in Customer ("") agar tidak salah tercatat ke pelanggan tertentu
  const [customerId, setCustomerId] = useState<string>("");
  const [custQuery, setCustQuery] = useState("");
  const [custDropdownOpen, setCustDropdownOpen] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Confirm & Receipt Preview Modals (tetap di /pos!)
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [completedReceipt, setCompletedReceipt] = useState<{
    order: SalesOrder;
    items: SalesOrderItem[];
    customerPhone: string | null;
  } | null>(null);

  // Mobile cart sheet
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Quick add customer modal
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [custForm, setCustForm] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
  });
  const [savingCust, setSavingCust] = useState(false);

  // Tutup dropdown pelanggan saat klik di luar
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (custBoxRef.current && !custBoxRef.current.contains(e.target as Node)) {
        setCustDropdownOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCustDropdownOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? null,
    [customers, customerId]
  );

  const filteredCustomers = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, custQuery]);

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

  const openConfirm = useCallback(() => {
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
    setConfirmOpen(true);
  }, [activeBranchId, cart.length, amountPaid, totals.grandTotal]);

  // Shortcut kasir: Ctrl+Enter atau F9 membuka popup konfirmasi pembayaran
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (confirmOpen || completedReceipt || custModalOpen) return;
      if ((e.ctrlKey && e.key === "Enter") || e.key === "F9") {
        e.preventDefault();
        openConfirm();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmOpen, completedReceipt, custModalOpen, openConfirm]);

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

  const selectCustomer = (id: string) => {
    setCustomerId(id);
    setCustQuery("");
    setCustDropdownOpen(false);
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
      setCustQuery("");
      setCustForm({ name: "", phone: "", email: "", address: "" });
      setCustModalOpen(false);
      toast.success("Pelanggan ditambahkan & dipilih");
    }
    setSavingCust(false);
  };

  const handleConfirmCheckout = async () => {
    if (!activeBranchId || !cart.length || submitting) return;
    const finalPaid = amountPaid === "" ? totals.grandTotal : Number(amountPaid) || 0;

    setSubmitting(true);
    const supabase = createClient();
    const snapshotCart = [...cart];
    const snapshotCustomer = selectedCustomer;
    const snapshotNotes = notes.trim();
    const snapshotMethod = paymentMethod;

    const { data, error } = await supabase.rpc("create_sales_order", {
      p_branch_id: activeBranchId,
      p_customer_id: snapshotCustomer?.id ?? null,
      p_payment_method: snapshotMethod,
      p_amount_paid: finalPaid,
      p_items: snapshotCart.map((it) => ({
        product_id: it.product_id,
        qty: it.qty,
        discount_per_unit: it.discount_per_unit,
        tax_rate: it.tax_rate,
      })),
      p_notes: snapshotNotes,
      p_is_manual_receipt: false,
    });

    if (error || !data) {
      toast.error(error?.message || "Gagal menyelesaikan transaksi.");
      setSubmitting(false);
      return;
    }

    // Kurangi stok produk secara optimistik agar daftar barang kiri langsung akurat
    setProducts((prev) =>
      prev.map((p) => {
        const bought = snapshotCart.find((c) => c.product_id === p.id);
        if (!bought) return p;
        return { ...p, stock: Math.max(0, p.stock - bought.qty) };
      })
    );

    // Bangun objek nota instan untuk Popup Preview tanpa fetch ulang
    const builtItems: SalesOrderItem[] = snapshotCart.map((it, idx) => {
      const disc = Math.min(it.discount_per_unit, it.unit_price);
      const base = (it.unit_price - disc) * it.qty;
      const tax = Math.round(base * (it.tax_rate / 100) * 100) / 100;
      return {
        id: `tmp-${idx}`,
        order_id: data.id,
        product_id: it.product_id,
        product_name_snapshot: it.name,
        sku_snapshot: it.sku,
        unit_price: it.unit_price,
        unit_cost: 0,
        discount_per_unit: disc,
        qty: it.qty,
        tax_rate: it.tax_rate,
        line_total: base + tax,
      };
    });

    const builtOrder: SalesOrder = {
      id: data.id,
      branch_id: activeBranchId,
      invoice_number: data.invoice_number,
      customer_id: snapshotCustomer?.id ?? null,
      customer_name_snapshot: snapshotCustomer?.name ?? "Walk-in Customer",
      cashier_id: null,
      cashier_name_snapshot: cashierName,
      payment_method: snapshotMethod,
      payment_status: "paid",
      sub_total: totals.subTotal,
      discount_total: totals.discountTotal,
      tax_total: totals.taxTotal,
      grand_total: Number(data.grand_total ?? totals.grandTotal),
      amount_paid: finalPaid,
      change_amount: Number(data.change_amount ?? totals.change),
      total_profit: 0,
      status: "completed",
      void_reason: null,
      voided_at: null,
      voided_by: null,
      is_manual_receipt: false,
      notes: snapshotNotes,
      created_at: new Date().toISOString(),
      branches: activeBranch
        ? {
            id: activeBranch.id,
            code: activeBranch.code,
            name: activeBranch.name,
            address: activeBranch.address,
            phone: activeBranch.phone,
          }
        : null,
      customers: snapshotCustomer
        ? {
            id: snapshotCustomer.id,
            code: snapshotCustomer.code,
            name: snapshotCustomer.name,
            phone: snapshotCustomer.phone,
            email: snapshotCustomer.email,
            address: snapshotCustomer.address,
          }
        : null,
    };

    setConfirmOpen(false);
    setMobileCartOpen(false);
    setSubmitting(false);
    setCompletedReceipt({
      order: builtOrder,
      items: builtItems,
      customerPhone: snapshotCustomer?.phone ?? null,
    });
    toast.success(`Transaksi ${data.invoice_number} tersimpan!`);
  };

  const handleCloseReceipt = () => {
    setCompletedReceipt(null);
    // Reset kasir untuk transaksi berikutnya & tetap di /pos
    setCart([]);
    setAmountPaid("");
    setNotes("");
    setPaymentMethod("cash");
    setCustomerId("");
    setCustQuery("");
    setTimeout(() => searchRef.current?.focus(), 60);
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
    <div className="bg-white rounded-2xl shadow-card flex flex-col md:h-full md:min-h-0">
      {/* Header Cart + Searchable Customer Picker */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-light text-brand flex items-center justify-center">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-800 leading-tight">
                Perhitungan Kasir ({totals.totalQty} item)
              </h3>
              <p className="text-[11px] text-slate-400">Cabang {activeBranchName}</p>
            </div>
          </div>
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setCart([]);
                setAmountPaid("");
              }}
              className="text-xs font-semibold text-red-500 hover:bg-red-50 px-2.5 py-1 rounded-lg transition"
            >
              Kosongkan
            </button>
          )}
        </div>

        {/* Searchbar Pilih Pelanggan */}
        <div className="flex gap-2 items-start">
          <div ref={custBoxRef} className="relative flex-1">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={
                  custDropdownOpen
                    ? custQuery
                    : selectedCustomer
                    ? `${selectedCustomer.name} (${selectedCustomer.code})`
                    : ""
                }
                onFocus={() => {
                  setCustQuery("");
                  setCustDropdownOpen(true);
                }}
                onChange={(e) => {
                  setCustQuery(e.target.value);
                  setCustDropdownOpen(true);
                }}
                placeholder="Walk-in Customer — cari nama, kode, HP, email..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand transition"
              />
              {(customerId || custQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerId("");
                    setCustQuery("");
                    setCustDropdownOpen(true);
                  }}
                  title="Reset ke Walk-in Customer"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {selectedCustomer && !custDropdownOpen && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 px-1">
                <span className="inline-flex items-center gap-1 font-medium text-brand-active">
                  <User className="w-3 h-3" /> {selectedCustomer.code}
                </span>
                {selectedCustomer.phone && <span>· {selectedCustomer.phone}</span>}
                {selectedCustomer.email && (
                  <span className="truncate">· {selectedCustomer.email}</span>
                )}
              </div>
            )}

            {custDropdownOpen && (
              <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white rounded-xl shadow-xl border border-slate-200 max-h-60 overflow-y-auto py-1">
                <button
                  type="button"
                  onClick={() => selectCustomer("")}
                  className={`w-full text-left px-3 py-2 text-xs hover:bg-brand-light/50 flex items-center justify-between gap-2 ${
                    !customerId
                      ? "bg-brand-light/40 text-brand-active font-semibold"
                      : "text-slate-700"
                  }`}
                >
                  <span>Walk-in Customer (Umum)</span>
                  {!customerId && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
                </button>

                <div className="border-t border-slate-100 my-1" />

                {filteredCustomers.length ? (
                  filteredCustomers.map((c) => {
                    const active = customerId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => selectCustomer(c.id)}
                        className={`w-full text-left px-3 py-2 hover:bg-brand-light/50 flex items-center justify-between gap-2 transition ${
                          active ? "bg-brand-light/40" : ""
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 truncate">
                            {c.name}{" "}
                            <span className="font-mono font-semibold text-brand text-[10px]">
                              {c.code}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {[c.phone, c.email].filter(Boolean).join(" · ") || "-"}
                          </div>
                        </div>
                        {active && <Check className="w-3.5 h-3.5 text-brand shrink-0" />}
                      </button>
                    );
                  })
                ) : (
                  <p className="px-3 py-4 text-center text-xs text-slate-400">
                    Pelanggan tidak ditemukan.
                  </p>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setCustModalOpen(true)}
            title="Tambah pelanggan cepat"
            className="px-3 py-2 rounded-xl bg-brand-light text-brand hover:bg-brand hover:text-white transition shrink-0 h-[38px] flex items-center justify-center"
          >
            <UserPlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Cart Items Table/List */}
      <div className="flex-1 min-h-0 overflow-auto max-h-[42vh] md:max-h-none p-4 space-y-2.5">
        {cart.length === 0 ? (
          <div className="h-full min-h-[150px] flex flex-col items-center justify-center text-slate-400">
            <ShoppingCart className="w-9 h-9 mb-2 opacity-30" />
            <p className="text-xs sm:text-sm font-medium">
              Klik barang di daftar kiri untuk menambahkan
            </p>
            <p className="text-[11px] mt-1">Atau scan barcode & tekan Enter</p>
          </div>
        ) : (
          cart.map((it, idx) => {
            const lineBase = (it.unit_price - it.discount_per_unit) * it.qty;
            const lineTotal = lineBase + lineBase * (it.tax_rate / 100);
            return (
              <div
                key={it.product_id}
                className="p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition"
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-400">
                        {idx + 1}.
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                        {it.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-400 pl-5">
                      {it.sku} · {fmtMoney(it.unit_price, currency)} · Stok {it.max_stock}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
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

                    <div className="w-24 text-right text-xs sm:text-sm font-extrabold text-slate-900">
                      {fmtMoney(lineTotal, currency)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(it.product_id)}
                      className="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center transition"
                      title="Hapus item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 mt-2.5 pt-2 border-t border-slate-200/60 pl-0 sm:pl-5">
                  <label className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="shrink-0">Diskon/unit ({currency})</span>
                    <input
                      type="number"
                      min={0}
                      value={it.discount_per_unit}
                      onChange={(e) =>
                        updateCartItem(it.product_id, "discount_per_unit", e.target.value)
                      }
                      className="w-28 px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-right focus:outline-none focus:ring-2 focus:ring-brand/25"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="shrink-0">Pajak (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={it.tax_rate}
                      onChange={(e) =>
                        updateCartItem(it.product_id, "tax_rate", e.target.value)
                      }
                      className="w-20 px-2 py-1 rounded-lg border border-slate-200 bg-white text-xs text-right focus:outline-none focus:ring-2 focus:ring-brand/25"
                    />
                  </label>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Checkout Summary & Payment Footer */}
      <div className="p-4 sm:p-5 border-t border-slate-100 space-y-3.5 bg-white rounded-b-2xl shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-xs text-slate-500">
          <span>
            Subtotal:{" "}
            <strong className="text-slate-700">{fmtMoney(totals.subTotal, currency)}</strong>
          </span>
          {totals.discountTotal > 0 && (
            <span className="text-emerald-600">
              Diskon: <strong>-{fmtMoney(totals.discountTotal, currency)}</strong>
            </span>
          )}
          <span>
            Pajak:{" "}
            <strong className="text-slate-700">{fmtMoney(totals.taxTotal, currency)}</strong>
          </span>
        </div>

        {/* Total Harus Dibayar */}
        <div className="rounded-2xl bg-brand-light/70 border border-brand/20 px-4 py-3 flex items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-active block">
              Total Harus Dibayar
            </span>
            <span className="text-[11px] text-slate-500">
              {totals.totalQty} item · {paymentMethod.toUpperCase()}
            </span>
          </div>
          <div className="text-2xl sm:text-3xl xl:text-4xl font-extrabold text-brand-active tracking-tight text-right">
            {fmtMoney(totals.grandTotal, currency)}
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
              className={`py-2.5 rounded-xl border-2 text-xs font-bold flex items-center justify-center gap-1.5 transition ${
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

        {/* Nominal Bayar & Kembalian */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">
              Nominal Bayar ({currency})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              placeholder={String(Math.round(totals.grandTotal))}
              value={amountPaid}
              onChange={(e) => setAmountPaid(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base sm:text-lg font-extrabold focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
          </div>
          <div>
            <label className="text-[11px] font-semibold text-slate-500 block mb-1">
              Kembalian
            </label>
            <div className="w-full px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-base sm:text-lg font-extrabold truncate">
              {fmtMoney(totals.change, currency)}
            </div>
          </div>
        </div>

        {paymentMethod === "cash" && totals.grandTotal > 0 && quickAmounts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setAmountPaid(String(Math.round(totals.grandTotal)))}
              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              Uang Pas
            </button>
            {quickAmounts.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmountPaid(String(amt))}
                className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
              >
                {fmtMoney(amt, currency)}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <input
            type="text"
            placeholder="Catatan nota (opsional)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
          />
          <button
            type="button"
            onClick={openConfirm}
            disabled={submitting || !cart.length}
            title="Shortcut: F9 atau Ctrl+Enter"
            className="sm:w-56 py-3 rounded-xl bg-brand hover:bg-brand-dark text-white font-bold text-sm shadow-md shadow-brand/25 transition flex items-center justify-center gap-2 disabled:opacity-50 shrink-0"
          >
            <CheckCircle2 className="w-4 h-4" />
            Bayar & Cetak Nota
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="md:h-full md:min-h-0 flex flex-col fade-in">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:flex-1 md:min-h-0">
        {/* LEFT: DAFTAR BARANG (LIST KE BAWAH) */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card flex flex-col md:h-full md:min-h-0">
          <div className="p-4 border-b border-slate-100 space-y-3 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                ref={searchRef}
                type="text"
                autoFocus
                placeholder="Cari barang / scan SKU lalu Enter..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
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
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition ${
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

          <div className="flex-1 min-h-0 overflow-y-auto max-h-[55vh] md:max-h-none divide-y divide-slate-100">
            {filteredProducts.length ? (
              filteredProducts.map((p) => {
                const inCart = cart.find((i) => i.product_id === p.id);
                const out = p.stock <= 0;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addToCart(p)}
                    disabled={out}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition ${
                      out
                        ? "opacity-50 cursor-not-allowed bg-slate-50/40"
                        : inCart
                        ? "bg-brand-light/40 hover:bg-brand-light/60"
                        : "hover:bg-slate-50 active:bg-brand-light/30"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-slate-400">
                          {p.sku}
                        </span>
                        {p.categories?.name && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                            {p.categories.name}
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-800 truncate mt-0.5">
                        {p.name}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <div className="text-right">
                        <div className="text-xs sm:text-sm font-extrabold text-brand-active">
                          {fmtMoney(p.selling_price, currency)}
                        </div>
                        <div
                          className={`text-[10px] font-semibold ${
                            out
                              ? "text-red-500"
                              : p.stock <= p.branch_min_stock
                              ? "text-amber-600"
                              : "text-slate-400"
                          }`}
                        >
                          {out ? "Stok habis" : `Stok: ${p.stock}`}
                        </div>
                      </div>

                      {inCart ? (
                        <span className="w-7 h-7 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shadow-sm">
                          {inCart.qty}
                        </span>
                      ) : (
                        <span className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
                          <Plus className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-10 text-center text-slate-400 text-sm">
                Tidak ada produk yang cocok.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: PERHITUNGAN KASIR */}
        <div className="hidden lg:block lg:col-span-7 xl:col-span-8 md:h-full md:min-h-0">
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
        <div className="lg:hidden fixed inset-0 z-[70] bg-slate-900/50 backdrop-blur-[2px] flex flex-col justify-end no-print">
          <div className="bg-surface rounded-t-3xl max-h-[92vh] flex flex-col overflow-hidden fade-in">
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

      {/* POPUP KONFIRMASI PEMBAYARAN (Enter untuk simpan & buka preview nota) */}
      <CheckoutConfirmModal
        open={confirmOpen}
        loading={submitting}
        customerName={selectedCustomer?.name ?? "Walk-in Customer"}
        itemCount={totals.totalQty}
        paymentMethod={paymentMethod}
        grandTotal={totals.grandTotal}
        amountPaid={totals.paidVal}
        change={totals.change}
        currency={currency}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={handleConfirmCheckout}
      />

      {/* POPUP PREVIEW NOTA (tetap di /pos saat ditutup!) */}
      <ReceiptPreviewModal
        open={Boolean(completedReceipt)}
        order={completedReceipt?.order ?? null}
        items={completedReceipt?.items ?? []}
        settings={settings}
        customerPhone={completedReceipt?.customerPhone}
        onClose={handleCloseReceipt}
      />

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
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white"
            >
              {savingCust ? "Menyimpan..." : "Simpan & Pilih"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
