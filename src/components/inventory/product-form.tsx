"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, PackagePlus, Upload } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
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

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Format gambar harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Ukuran gambar maksimal 2 MB.");
      return;
    }

    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `products/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(filePath, file, { upsert: false });

      if (error) {
        toast.error("Upload gagal: " + error.message);
      } else {
        const { data } = supabase.storage.from("product-images").getPublicUrl(filePath);
        setImageUrl(data.publicUrl);
        toast.success("Gambar produk berhasil diunggah");
      }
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
          cost_price: Math.max(0, Number(costPrice) || 0),
          selling_price: Math.max(0, Number(sellingPrice) || 0),
          min_stock: Math.max(0, Math.floor(Number(minStock) || 0)),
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

      // Inisialisasi stok awal di cabang terpilih melalui RPC adjust_branch_stock
      // (aman terhadap RLS stock_movements & sekaligus mencatat audit trail awal).
      const stockNum = Math.max(0, Math.floor(Number(initialStock) || 0));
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
            toast.warning("Barang tersimpan, tetapi gagal mencatat stok awal: " + stockErr.message);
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
    <div className="max-w-3xl space-y-5 fade-in">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/inventory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand transition"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Manajemen Barang
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-card p-6 sm:p-7 space-y-5"
      >
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
          <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center">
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
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Kategori
            </label>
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
              type="number"
              required
              min="0"
              step="any"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Harga Jual ({currency}) *
            </label>
            <input
              type="number"
              required
              min="0"
              step="any"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Batas Stok Minimum *
            </label>
            <input
              type="number"
              required
              min="0"
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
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
              type="number"
              min="0"
              value={initialStock}
              onChange={(e) => setInitialStock(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Foto Produk (opsional)
          </label>
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
            <label className="px-4 py-2 rounded-xl border border-dashed border-slate-300 hover:border-brand text-xs font-semibold text-slate-600 hover:text-brand cursor-pointer inline-flex items-center gap-2 transition">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? "Mengunggah..." : "Pilih Gambar (maks 2MB)"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleImageUpload}
                disabled={uploading}
              />
            </label>
            {imageUrl && (
              <span className="text-xs text-emerald-600 font-medium truncate max-w-xs">
                Gambar siap digunakan
              </span>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100">
          <Link
            href="/inventory"
            className="px-4 py-2.5 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={saving || uploading}
            className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white shadow-sm transition disabled:opacity-60"
          >
            {saving ? "Menyimpan..." : "Simpan Barang"}
          </button>
        </div>
      </form>
    </div>
  );
}
