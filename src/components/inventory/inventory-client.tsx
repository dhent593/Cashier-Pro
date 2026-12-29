"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Box,
  Coins,
  History,
  ImagePlus,
  Layers,
  PackagePlus,
  Pencil,
  SlidersHorizontal,
  Tag,
  Trash2,
  Warehouse,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatBytes, optimizeAndCropImage } from "@/lib/image-optimize";
import {
  fmtMoney,
  formatDateTime,
  formatThousandInput,
  MOVEMENT_LABELS,
  parseThousandInput,
} from "@/lib/format";
import { KpiCard } from "@/components/ui/kpi-card";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CategoryManagerModal } from "@/components/inventory/category-manager-modal";
import type {
  Category,
  CurrencySymbol,
  ProductWithStock,
  StockMovement,
  UserRole,
} from "@/types/database";

interface InventoryClientProps {
  initialProducts: ProductWithStock[];
  categories: Category[];
  activeBranchId: string | null;
  activeBranchName: string;
  currency: CurrencySymbol;
  role: UserRole;
}

type SortKey = "sku" | "name" | "category" | "stock" | "cost_price" | "selling_price";

export function InventoryClient({
  initialProducts,
  categories: initialCategories,
  activeBranchId,
  activeBranchName,
  currency,
  role,
}: InventoryClientProps) {
  const canEdit = ["owner", "admin", "gudang"].includes(role);

  const [products, setProducts] = useState<ProductWithStock[]>(initialProducts);
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "out">("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Edit Product Modal
  const [editTarget, setEditTarget] = useState<ProductWithStock | null>(null);
  const [editForm, setEditForm] = useState({
    sku: "",
    name: "",
    category_id: "",
    unit: "pcs",
    cost_price: "0",
    selling_price: "0",
    min_stock: "5",
    image_url: null as string | null,
  });
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Stock Adjust Modal
  const [adjustTarget, setAdjustTarget] = useState<ProductWithStock | null>(null);
  const [adjustQty, setAdjustQty] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");
  const [savingAdjust, setSavingAdjust] = useState(false);

  // History Modal
  const [historyTarget, setHistoryTarget] = useState<ProductWithStock | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<ProductWithStock | null>(null);

  const invValue = useMemo(
    () => products.reduce((s, p) => s + p.stock * p.cost_price, 0),
    [products]
  );
  const salableValue = useMemo(
    () => products.reduce((s, p) => s + p.stock * p.selling_price, 0),
    [products]
  );

  // Filtering & sorting via useMemo — tidak pernah menghilangkan fokus input!
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const maxP = maxPrice === "" ? null : Number(maxPrice);

    const list = products.filter((p) => {
      const matchQ =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q);
      const matchCat = catFilter === "all" || p.category_id === catFilter;
      const matchStock =
        stockFilter === "all" ||
        (stockFilter === "low" && p.stock > 0 && p.stock <= p.branch_min_stock) ||
        (stockFilter === "out" && p.stock <= 0);
      const matchPrice = maxP === null || p.selling_price <= maxP;
      return matchQ && matchCat && matchStock && matchPrice;
    });

    return list.sort((a, b) => {
      let av: string | number = "";
      let bv: string | number = "";
      if (sortBy === "category") {
        av = (a.categories?.name ?? "").toLowerCase();
        bv = (b.categories?.name ?? "").toLowerCase();
      } else {
        av = a[sortBy];
        bv = b[sortBy];
        if (typeof av === "string") av = av.toLowerCase();
        if (typeof bv === "string") bv = bv.toLowerCase();
      }
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
  }, [products, search, catFilter, stockFilter, maxPrice, sortBy, sortDir]);

  const toggleSort = (col: SortKey) => {
    if (sortBy === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortBy(col);
      setSortDir("asc");
    }
  };

  const openEdit = (p: ProductWithStock) => {
    setEditTarget(p);
    setEditForm({
      sku: p.sku,
      name: p.name,
      category_id: p.category_id ?? "",
      unit: p.unit,
      cost_price: formatThousandInput(String(Math.round(p.cost_price))),
      selling_price: formatThousandInput(String(Math.round(p.selling_price))),
      min_stock: formatThousandInput(String(Math.max(0, Math.round(p.min_stock)))),
      image_url: p.image_url ?? null,
    });
  };

  const handleEditImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingEditImg(true);
    try {
      const opt = await optimizeAndCropImage(file, {
        targetWidth: 800,
        targetHeight: 800,
        quality: 0.8,
      });

      const supabase = createClient();
      const ext = opt.file.type === "image/webp" ? "webp" : "jpg";
      const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(filePath, opt.file, {
          upsert: false,
          contentType: opt.file.type,
          cacheControl: "31536000",
        });

      if (error) {
        toast.error("Upload gagal: " + error.message);
      } else {
        const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
        setEditForm((prev) => ({ ...prev, image_url: data.publicUrl }));
        toast.success(
          `Foto dioptimalkan (${formatBytes(opt.originalSize)} → ${formatBytes(
            opt.optimizedSize
          )}, ${opt.width}×${opt.height}px)!`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses foto produk.");
    } finally {
      setUploadingEditImg(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSavingEdit(true);
    const supabase = createClient();

    const payload = {
      sku: editForm.sku.trim().toUpperCase(),
      name: editForm.name.trim(),
      category_id: editForm.category_id || null,
      unit: editForm.unit.trim() || "pcs",
      cost_price: parseThousandInput(editForm.cost_price),
      selling_price: parseThousandInput(editForm.selling_price),
      min_stock: parseThousandInput(editForm.min_stock),
      image_url: editForm.image_url,
    };

    const { error } = await supabase
      .from("products")
      .update(payload)
      .eq("id", editTarget.id);

    if (error) {
      toast.error(error.message);
    } else {
      const cat = categories.find((c) => c.id === payload.category_id) ?? null;
      setProducts((prev) =>
        prev.map((p) =>
          p.id === editTarget.id
            ? {
                ...p,
                ...payload,
                categories: cat ? { id: cat.id, name: cat.name } : null,
                branch_min_stock: payload.min_stock,
              }
            : p
        )
      );
      toast.success("Produk berhasil diperbarui");
      setEditTarget(null);
    }
    setSavingEdit(false);
  };

  const openAdjust = (p: ProductWithStock) => {
    setAdjustTarget(p);
    setAdjustQty("0");
    setAdjustNote("");
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget || !activeBranchId) return;
    const qtyChange = Math.trunc(Number(adjustQty) || 0);
    if (qtyChange === 0) {
      toast.warning("Perubahan stok tidak boleh 0");
      return;
    }

    setSavingAdjust(true);
    const supabase = createClient();
    const { data: newStock, error } = await supabase.rpc("adjust_branch_stock", {
      p_branch_id: activeBranchId,
      p_product_id: adjustTarget.id,
      p_qty_change: qtyChange,
      p_note: adjustNote.trim(),
    });

    if (error) {
      toast.error(error.message);
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === adjustTarget.id ? { ...p, stock: Number(newStock) } : p))
      );
      toast.success(`Stok ${adjustTarget.name} disesuaikan menjadi ${newStock}`);
      setAdjustTarget(null);
    }
    setSavingAdjust(false);
  };

  const openHistory = async (p: ProductWithStock) => {
    if (!activeBranchId) return;
    setHistoryTarget(p);
    setLoadingHistory(true);
    const supabase = createClient();
    const { data } = await supabase
      .from("stock_movements")
      .select("*, profiles(id, full_name)")
      .eq("branch_id", activeBranchId)
      .eq("product_id", p.id)
      .order("created_at", { ascending: false })
      .limit(30);
    setMovements((data ?? []) as StockMovement[]);
    setLoadingHistory(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();

    // Cek apakah produk pernah dipakai di transaksi penjualan atau PO
    const [{ count: salesCount }, { count: poCount }] = await Promise.all([
      supabase
        .from("sales_order_items")
        .select("id", { count: "exact", head: true })
        .eq("product_id", deleteTarget.id),
      supabase
        .from("purchase_order_items")
        .select("id", { count: "exact", head: true })
        .eq("product_id", deleteTarget.id),
    ]);

    const hasHistory = (salesCount ?? 0) > 0 || (poCount ?? 0) > 0;

    if (hasHistory) {
      // Soft delete agar riwayat nota & PO lama tetap utuh
      const { error } = await supabase
        .from("products")
        .update({ is_active: false })
        .eq("id", deleteTarget.id);

      if (error) {
        toast.error(error.message);
      } else {
        setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        toast.success(
          `Barang "${deleteTarget.name}" dihapus dari katalog aktif (riwayat transaksi/PO lama tetap aman).`
        );
      }
    } else {
      // Belum pernah dipakai di transaksi/PO → hapus permanen dari database (SKU bisa dipakai lagi)
      const { error } = await supabase
        .from("products")
        .delete()
        .eq("id", deleteTarget.id);

      if (error) {
        toast.error(error.message);
      } else {
        setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
        toast.success(`Barang "${deleteTarget.name}" berhasil dihapus permanen.`);
      }
    }

    setDeleteTarget(null);
  };

  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 fade-in">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <KpiCard
          label="Nilai Inventori"
          value={fmtMoney(invValue, currency)}
          title={fmtMoney(invValue, currency)}
          subLabel={`Modal stok (${activeBranchName})`}
          icon={Warehouse}
        />
        <KpiCard
          label="Kategori"
          value={`#${categories.length}`}
          subLabel="Kategori aktif"
          icon={Layers}
        />
        <KpiCard
          label="Jumlah Produk"
          value={`#${products.length}`}
          subLabel="Master SKU aktif"
          icon={Box}
        />
        <KpiCard
          label="Nilai Jual"
          value={fmtMoney(salableValue, currency)}
          title={fmtMoney(salableValue, currency)}
          subLabel="Potensi omzet stok"
          icon={Coins}
        />
      </div>

      {/* Table Card */}
      <div className="bg-white rounded-2xl shadow-card p-4 sm:p-5 flex-1 min-h-0 flex flex-col">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 flex-1">
            <input
              type="text"
              placeholder="Cari SKU atau nama barang..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as "all" | "low" | "out")}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25"
            >
              <option value="all">Semua Stok</option>
              <option value="low">Stok Menipis</option>
              <option value="out">Stok Habis (0)</option>
            </select>
            <input
              type="number"
              placeholder="Harga Jual Maks."
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>

          {canEdit && (
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCatManagerOpen(true)}
                className="px-3.5 py-2.5 rounded-xl bg-brand-light hover:bg-brand text-brand-active hover:text-white text-xs sm:text-sm font-semibold transition inline-flex items-center justify-center gap-1.5"
              >
                <Tag className="w-4 h-4" /> Kategori
              </button>
              <Link
                href="/inventory/new"
                className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2"
              >
                <PackagePlus className="w-4 h-4" /> Input Barang
              </Link>
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand"
                  onClick={() => toggleSort("sku")}
                >
                  <span className="inline-flex items-center gap-1">
                    SKU <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand"
                  onClick={() => toggleSort("name")}
                >
                  <span className="inline-flex items-center gap-1">
                    Nama Barang <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand"
                  onClick={() => toggleSort("category")}
                >
                  <span className="inline-flex items-center gap-1">
                    Kategori <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand text-right"
                  onClick={() => toggleSort("stock")}
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Stok <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand text-right"
                  onClick={() => toggleSort("cost_price")}
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Harga Modal <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                <th
                  className="py-3 px-3 cursor-pointer hover:text-brand text-right"
                  onClick={() => toggleSort("selling_price")}
                >
                  <span className="inline-flex items-center gap-1 justify-end">
                    Harga Jual <ArrowUpDown className="w-3 h-3" />
                  </span>
                </th>
                {canEdit && <th className="py-3 px-3 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length ? (
                filtered.map((p) => {
                  const isOut = p.stock <= 0;
                  const isLow = !isOut && p.stock <= p.branch_min_stock;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-3 px-3 font-mono text-xs text-slate-500">{p.sku}</td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{p.name}</div>
                        <div className="text-[11px] text-slate-400">
                          Satuan: {p.unit} · Min: {p.branch_min_stock}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-xs font-medium">
                          {p.categories?.name ?? "Umum"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`font-extrabold ${
                            isOut
                              ? "text-red-600"
                              : isLow
                              ? "text-amber-600"
                              : "text-slate-700"
                          }`}
                        >
                          {p.stock}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-slate-500 text-xs">
                        {fmtMoney(p.cost_price, currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-slate-800">
                        {fmtMoney(p.selling_price, currency)}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openAdjust(p)}
                            title="Sesuaikan Stok"
                            className="w-8 h-8 rounded-lg hover:bg-amber-50 text-slate-400 hover:text-amber-600 inline-flex items-center justify-center transition"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openHistory(p)}
                            title="Riwayat Stok"
                            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 inline-flex items-center justify-center transition"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit Barang"
                            className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 inline-flex items-center justify-center transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            title="Hapus Barang"
                            className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={canEdit ? 7 : 6} className="py-10 text-center text-slate-400 text-sm">
                    Produk tidak ditemukan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title="Edit Barang"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">SKU *</label>
              <input
                type="text"
                required
                value={editForm.sku}
                onChange={(e) => setEditForm({ ...editForm, sku: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Kategori</label>
              <select
                value={editForm.category_id}
                onChange={(e) => setEditForm({ ...editForm, category_id: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="">-- Umum --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nama Barang *</label>
            <input
              type="text"
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Satuan</label>
              <input
                type="text"
                value={editForm.unit}
                onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Min. Stok</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={editForm.min_stock}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    min_stock: formatThousandInput(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Modal</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={editForm.cost_price}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    cost_price: formatThousandInput(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Harga Jual</label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={editForm.selling_price}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    selling_price: formatThousandInput(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Foto Produk (Opsional — otomatis crop 1:1 & kompres WebP)
            </label>
            <div className="flex items-center gap-3">
              {editForm.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={editForm.image_url}
                  alt="Preview produk"
                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-300 shrink-0">
                  <ImagePlus className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 flex items-center gap-2">
                <label className="flex-1 px-3.5 py-2.5 rounded-xl border border-dashed border-slate-300 hover:border-brand text-xs font-semibold text-slate-600 hover:text-brand cursor-pointer inline-flex items-center justify-center gap-1.5 transition">
                  <ImagePlus className="w-4 h-4" />
                  {uploadingEditImg
                    ? "Mengoptimalkan & mengunggah..."
                    : editForm.image_url
                    ? "Ganti Foto Produk"
                    : "Upload Foto Produk"}
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingEditImg}
                    className="hidden"
                    onChange={handleEditImageUpload}
                  />
                </label>
                {editForm.image_url && (
                  <button
                    type="button"
                    onClick={() => setEditForm((prev) => ({ ...prev, image_url: null }))}
                    title="Hapus foto"
                    className="w-10 h-10 rounded-xl hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center transition shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingEdit || uploadingEditImg}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {savingEdit ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust Stock Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title={`Penyesuaian Stok — ${adjustTarget?.name ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAdjustStock} className="space-y-4">
          <div className="p-3 rounded-xl bg-slate-50 text-xs flex justify-between">
            <span className="text-slate-500">Cabang</span>
            <strong className="text-slate-800">{activeBranchName}</strong>
          </div>
          <div className="p-3 rounded-xl bg-brand-light/60 text-xs flex justify-between">
            <span className="text-brand-active font-medium">Stok Saat Ini</span>
            <strong className="text-brand-active text-sm">
              {adjustTarget?.stock ?? 0} {adjustTarget?.unit}
            </strong>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Perubahan Stok (gunakan tanda minus untuk mengurangi)
            </label>
            <input
              type="number"
              required
              value={adjustQty}
              onChange={(e) => setAdjustQty(e.target.value)}
              placeholder="Contoh: +10 atau -3"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan / Alasan
            </label>
            <input
              type="text"
              value={adjustNote}
              onChange={(e) => setAdjustNote(e.target.value)}
              placeholder="Contoh: Stok opname / barang rusak"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingAdjust}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {savingAdjust ? "Memproses..." : "Terapkan Penyesuaian"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Stock Movement History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={`Riwayat Stok — ${historyTarget?.name ?? ""}`}
        maxWidthClass="max-w-xl"
      >
        {loadingHistory ? (
          <p className="py-8 text-center text-sm text-slate-400">Memuat riwayat...</p>
        ) : movements.length ? (
          <div className="divide-y divide-slate-100 text-xs">
            {movements.map((m) => (
              <div key={m.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-800">
                    {MOVEMENT_LABELS[m.type] ?? m.type}{" "}
                    {m.reference_id ? (
                      <span className="font-mono text-slate-400">({m.reference_id})</span>
                    ) : null}
                  </div>
                  <p className="text-slate-500 mt-0.5">{m.note || "-"}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {formatDateTime(m.created_at)} · {m.profiles?.full_name ?? "Sistem"}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span
                    className={`font-extrabold text-sm ${
                      m.qty_change >= 0 ? "text-emerald-600" : "text-red-600"
                    }`}
                  >
                    {m.qty_change >= 0 ? `+${m.qty_change}` : m.qty_change}
                  </span>
                  <div className="text-[11px] text-slate-400">Sisa: {m.stock_after}</div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-slate-400">
            Belum ada pergerakan stok tercatat.
          </p>
        )}
      </Modal>

      <CategoryManagerModal
        open={catManagerOpen}
        categories={categories}
        onClose={() => setCatManagerOpen(false)}
        onChange={(nextCats, deletedId) => {
          setCategories(nextCats);
          const nameMap = new Map(nextCats.map((c) => [c.id, c.name]));
          setProducts((prev) =>
            prev.map((p) => {
              if (!p.category_id) return p;
              if (deletedId && p.category_id === deletedId) {
                return { ...p, category_id: null, categories: null };
              }
              const updatedName = nameMap.get(p.category_id);
              return updatedName
                ? { ...p, categories: { id: p.category_id, name: updatedName } }
                : p;
            })
          );
          if (deletedId && catFilter === deletedId) {
            setCatFilter("all");
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Barang"
        message={`Hapus "${deleteTarget?.name}" dari katalog barang? Jika barang belum pernah ada di transaksi/PO, data akan dihapus permanen; jika sudah pernah bertransaksi, riwayat lama tetap disimpan aman.`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
