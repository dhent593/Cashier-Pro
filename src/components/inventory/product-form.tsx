"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ImagePlus,
  PackagePlus,
  Settings2,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatBytes, optimizeAndCropImage } from "@/lib/image-optimize";
import { fmtMoney, formatThousandInput, parseThousandInput } from "@/lib/format";
import { CategoryManagerModal } from "@/components/inventory/category-manager-modal";
import type { Branch, Category, CurrencySymbol } from "@/types/database";

interface ProductFormProps {
  categories: Category[];
  branches: Branch[];
  activeBranchId: string | null;
  currency: CurrencySymbol;
}

export function ProductForm({
  categories: initialCategories,
  branches,
  activeBranchId,
  currency,
}: ProductFormProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>(initialCategories);
  const [catManagerOpen, setCatManagerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState(initialCategories[0]?.id ?? "");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [unit, setUnit] = useState("pcs");
  const [costPrice, setCostPrice] = useState("0");
  const [sellingPrice, setSellingPrice] = useState("0");
  const [minStock, setMinStock] = useState("5");
  const [initialStock, setInitialStock] = useState("0");
  const [branchId, setBranchId] = useState(activeBranchId ?? branches[0]?.id ?? "");
  const [imageUrl, setImageUrl] = useState("");

  const costNum = parseThousandInput(costPrice);
  const sellNum = parseThousandInput(sellingPrice);
  const minStockNum = parseThousandInput(minStock);
  const stockNum = parseThousandInput(initialStock);
  const unitProfit = sellNum - costNum;
  const marginPct = sellNum > 0 ? (unitProfit / sellNum) * 100 : 0;
  const totalCostVal = costNum * stockNum;
  const totalSellVal = sellNum * stockNum;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploading(true);
    try {
      // Auto crop tengah 1:1 (800x800) & kompres WebP agar hemat storage & ringan dibuka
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
        setImageUrl(data.publicUrl);
        toast.success(
          `Foto dioptimalkan (${formatBytes(opt.originalSize)} → ${formatBytes(
            opt.optimizedSize
          )}, ${opt.width}×${opt.height}px) & diunggah!`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses foto produk.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();

    try {
      let finalCategoryId: string | null = categoryId || null;

      if (newCategoryName.trim()) {
        const { data: catData, error: catErr } = await supabase
          .from("categories")
          .insert({ name: newCategoryName.trim() })
          .select("*")
          .single();
        if (catErr) {
          toast.error("Gagal membuat kategori baru: " + catErr.message);
          setSaving(false);
          return;
        }
        finalCategoryId = catData.id;
        setCategories((prev) => [...prev, catData as Category]);
      }

      const { data: product, error } = await supabase
        .from("products")
        .insert({
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          category_id: finalCategoryId,
          unit: unit.trim() || "pcs",
          cost_price: costNum,
          selling_price: sellNum,
          min_stock: minStockNum,
          image_url: imageUrl.trim() || null,
          is_active: true,
        })
        .select("*")
        .single();

      if (error || !product) {
        toast.error(error?.message || "Gagal menyimpan barang.");
        setSaving(false);
        return;
      }

      // Inisialisasi stok awal melalui RPC adjust_branch_stock agar aman terhadap RLS
      const targetBranchId = branchId || activeBranchId;
      if (targetBranchId) {
        if (stockNum > 0) {
          const { error: stockErr } = await supabase.rpc("adjust_branch_stock", {
            p_branch_id: targetBranchId,
            p_product_id: product.id,
            p_qty_change: stockNum,
            p_note: "Stok awal input barang baru",
          });
          if (stockErr) {
            toast.warning(
              "Barang tersimpan, tetapi gagal mencatat stok awal: " + stockErr.message
            );
          }
        } else {
          await supabase.from("branch_stocks").upsert({
            branch_id: targetBranchId,
            product_id: product.id,
            stock: 0,
          });
        }
      }

      toast.success(`Barang "${product.name}" berhasil ditambahkan!`);
      router.push("/inventory");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan saat menyimpan barang.");
      setSaving(false);
    }
  };

  return (
    <>
    <form
      onSubmit={handleSubmit}
      className="w-full md:h-full md:min-h-0 flex flex-col gap-4 fade-in"
    >
      <div className="flex items-center justify-between gap-3 shrink-0">
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand transition"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Manajemen Barang
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full md:flex-1 md:min-h-0">
        {/* LEFT COLUMN: FORM INFORMASI UTAMA BARANG */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white rounded-2xl shadow-card p-5 sm:p-6 lg:p-7 space-y-5 md:h-full md:overflow-y-auto">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Input Barang Baru</h3>
              <p className="text-xs text-slate-400">
                Tambahkan master barang dan stok awal untuk cabang terpilih.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                SKU / Kode Barang *
              </label>
              <input
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Contoh: SKU-001"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Satuan *
              </label>
              <input
                type="text"
                required
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="pcs / box / kg / set"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nama Barang *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Linen Batik Premium"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-slate-600">
                  Kategori
                </label>
                <button
                  type="button"
                  onClick={() => setCatManagerOpen(true)}
                  className="text-[11px] font-bold text-brand hover:underline inline-flex items-center gap-1"
                >
                  <Settings2 className="w-3 h-3" /> Kelola
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              >
                <option value="">-- Tanpa Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Atau Buat Kategori Baru
              </label>
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Kosongkan jika pilih dari daftar"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Modal ({currency}) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={costPrice}
                onChange={(e) => setCostPrice(formatThousandInput(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Harga Jual ({currency}) *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(formatThousandInput(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold text-brand-active focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Batas Stok Minimum *
              </label>
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="5"
                value={minStock}
                onChange={(e) => setMinStock(formatThousandInput(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Cabang Penempatan Stok Awal
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand/25"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Stok Awal di Cabang Ini
              </label>
              <input
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={initialStock}
                onChange={(e) => setInitialStock(formatThousandInput(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-extrabold focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: FOTO PRODUK, RINGKASAN MARGIN & AKSI */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-card p-5 sm:p-6 flex flex-col justify-between gap-5 md:h-full md:overflow-y-auto">
          <div className="space-y-5">
            {/* Foto Produk */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                Foto Produk (Opsional)
              </h4>

              {imageUrl ? (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[4/3] flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageUrl}
                    alt="Preview produk"
                    className="w-full h-full object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 hover:bg-red-50 text-slate-500 hover:text-red-600 shadow flex items-center justify-center transition"
                    title="Hapus gambar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="w-full aspect-[4/3] max-h-56 rounded-2xl border-2 border-dashed border-slate-200 hover:border-brand bg-slate-50/70 hover:bg-brand-light/20 cursor-pointer flex flex-col items-center justify-center gap-2 p-4 text-center transition">
                  <div className="w-11 h-11 rounded-full bg-brand-light text-brand flex items-center justify-center">
                    <ImagePlus className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    {uploading ? "Mengunggah gambar..." : "Klik untuk pilih foto produk"}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Format JPG, PNG, atau WebP (maks. 2 MB)
                  </p>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleImageUpload}
                    disabled={uploading}
                  />
                </label>
              )}
            </div>

            {/* Estimasi Margin & Nilai Stok Awal (Live) */}
            <div className="rounded-2xl bg-brand-light/50 border border-brand/15 p-4 space-y-3">
              <div className="flex items-center gap-2 text-brand-active">
                <TrendingUp className="w-4 h-4" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Estimasi Margin & Stok
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-white rounded-xl p-3 border border-slate-100">
                  <span className="text-[10.5px] text-slate-400 block">
                    Untung / {unit || "unit"}
                  </span>
                  <strong
                    className={`text-sm font-extrabold ${
                      unitProfit < 0 ? "text-red-600" : "text-emerald-700"
                    }`}
                  >
                    {fmtMoney(unitProfit, currency)}
                  </strong>
                </div>
                <div className="bg-white rounded-xl p-3 border border-slate-100">
                  <span className="text-[10.5px] text-slate-400 block">Margin Laba</span>
                  <strong
                    className={`text-sm font-extrabold ${
                      marginPct < 0 ? "text-red-600" : "text-brand-active"
                    }`}
                  >
                    {marginPct.toFixed(1)}%
                  </strong>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-2 border-t border-brand/15">
                <div className="flex justify-between">
                  <span className="text-slate-500">Total Modal Stok Awal</span>
                  <strong className="text-slate-700">
                    {fmtMoney(totalCostVal, currency)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Potensi Omzet Stok Awal</span>
                  <strong className="text-brand-active">
                    {fmtMoney(totalSellVal, currency)}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-2.5 pt-4 border-t border-slate-100">
            <Link
              href="/inventory"
              className="xl:w-32 py-3 rounded-xl text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 text-center transition"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={saving || uploading}
              className="flex-1 py-3 rounded-xl text-sm font-bold bg-brand hover:bg-brand-dark text-white shadow-md shadow-brand/25 transition disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan Barang"}
            </button>
          </div>
        </div>
      </div>
    </form>

    <CategoryManagerModal
      open={catManagerOpen}
      categories={categories}
      onClose={() => setCatManagerOpen(false)}
      onChange={(nextCats, deletedId) => {
        setCategories(nextCats);
        if (deletedId && categoryId === deletedId) {
          setCategoryId("");
        }
      }}
    />
    </>
  );
}
