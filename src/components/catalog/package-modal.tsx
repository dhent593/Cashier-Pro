"use client";

import { useEffect, useMemo, useState } from "react";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { formatBytes, optimizeAndCropImage } from "@/lib/image-optimize";
import {
  fmtMoney,
  formatDays,
  formatThousandInput,
  parseDecimalInput,
  parseThousandInput,
  sanitizeDecimalInput,
} from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import type {
  CatalogPackage,
  CatalogPackageItem,
  Category,
  CurrencySymbol,
  Product,
} from "@/types/database";

interface DraftPkgItem {
  id: string;
  product_id: string | null;
  item_name: string;
  qty: string;
  unit: string;
  note: string;
}

function makeSlug(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

interface PackageModalProps {
  open: boolean;
  editing: CatalogPackage | null;
  categories: Category[];
  products: Product[];
  currency: CurrencySymbol;
  onClose: () => void;
  onSaved: (pkg: CatalogPackage, isEdit: boolean) => void;
}

export function PackageModal({
  open,
  editing,
  categories,
  products,
  currency,
  onClose,
  onSaved,
}: PackageModalProps) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [categoryId, setCategoryId] = useState("");
  const [badge, setBadge] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [comparePrice, setComparePrice] = useState("");
  const [packagePrice, setPackagePrice] = useState("");
  const [hidePrice, setHidePrice] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [items, setItems] = useState<DraftPkgItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setSlug(editing.slug);
      setSlugTouched(true);
      setCategoryId(editing.category_id ?? "");
      setBadge(editing.badge ?? "");
      setDescription(editing.description ?? "");
      setImageUrl(editing.image_url ?? null);
      setComparePrice(
        editing.compare_price > 0
          ? formatThousandInput(String(Math.round(editing.compare_price)))
          : ""
      );
      setPackagePrice(
        editing.package_price > 0
          ? formatThousandInput(String(Math.round(editing.package_price)))
          : ""
      );
      setHidePrice(Boolean(editing.hide_price));
      setIsActive(Boolean(editing.is_active));
      const existing = editing.catalog_package_items ?? [];
      setItems(
        existing.length
          ? existing.map((it) => ({
              id: it.id,
              product_id: it.product_id,
              item_name: it.item_name,
              qty: formatDays(it.qty).replace(",", "."),
              unit: it.unit || "pcs",
              note: it.note ?? "",
            }))
          : [{ id: `row-${Date.now()}`, product_id: null, item_name: "", qty: "1", unit: "unit", note: "" }]
      );
    } else {
      setName("");
      setSlug("");
      setSlugTouched(false);
      setCategoryId(categories[0]?.id ?? "");
      setBadge("");
      setDescription("");
      setImageUrl(null);
      setComparePrice("");
      setPackagePrice("");
      setHidePrice(false);
      setIsActive(true);
      setItems([
        {
          id: `row-${Date.now()}`,
          product_id: null,
          item_name: "",
          qty: "1",
          unit: "unit",
          note: "",
        },
      ]);
    }
  }, [open, editing, categories]);

  const productMap = useMemo(() => {
    const m = new Map<string, Product>();
    for (const p of products) m.set(p.id, p);
    return m;
  }, [products]);

  // Kalkulasi internal KHUSUS admin (100% tersembunyi di halaman publik)
  const calc = useMemo(() => {
    let normalRetail = 0;
    let estCost = 0;
    for (const it of items) {
      const q = parseDecimalInput(it.qty);
      if (it.product_id) {
        const prod = productMap.get(it.product_id);
        if (prod) {
          normalRetail += (Number(prod.selling_price) || 0) * q;
          estCost += (Number(prod.cost_price) || 0) * q;
        }
      }
    }
    const pkgPrice = parseThousandInput(packagePrice);
    const estProfit = pkgPrice - estCost;
    return {
      normalRetail: Math.round(normalRetail),
      estCost: Math.round(estCost),
      pkgPrice,
      estProfit: Math.round(estProfit),
    };
  }, [items, productMap, packagePrice]);

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: null,
        item_name: "",
        qty: "1",
        unit: "pcs",
        note: "",
      },
    ]);
  };

  const removeItem = (rowId: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev));
  };

  const pickProduct = (rowId: string, pid: string) => {
    const prod = products.find((p) => p.id === pid);
    setItems((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (!prod) return { ...r, product_id: null };
        return {
          ...r,
          product_id: prod.id,
          item_name: prod.name,
          unit: prod.unit || "pcs",
        };
      })
    );
  };

  const updateItem = (rowId: string, field: keyof DraftPkgItem, val: string) => {
    setItems((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (field === "qty") return { ...r, qty: sanitizeDecimalInput(val) };
        return { ...r, [field]: val };
      })
    );
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingImg(true);
    try {
      // Auto crop tengah 16:10 (960x600) & kompres WebP untuk banner kartu paket
      const opt = await optimizeAndCropImage(file, {
        targetWidth: 960,
        targetHeight: 600,
        quality: 0.8,
      });

      const supabase = createClient();
      const ext = opt.file.type === "image/webp" ? "webp" : "jpg";
      const filePath = `packages/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("product-images")
        .upload(filePath, opt.file, {
          upsert: true,
          contentType: opt.file.type,
          cacheControl: "31536000",
        });

      if (error) {
        toast.error(`Gagal unggah foto: ${error.message}`);
      } else {
        const { data: pub } = supabase.storage.from("product-images").getPublicUrl(filePath);
        setImageUrl(pub.publicUrl);
        toast.success(
          `Foto paket dioptimalkan (${formatBytes(opt.originalSize)} → ${formatBytes(
            opt.optimizedSize
          )}, ${opt.width}×${opt.height}px)!`
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memproses foto paket.");
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanSlug = makeSlug(slug || cleanName);
    if (!cleanName || !cleanSlug) {
      toast.error("Nama paket dan slug wajib diisi.");
      return;
    }

    const validItems = items
      .map((it, idx) => {
        const itemName = it.item_name.trim();
        const qty = parseDecimalInput(it.qty);
        if (!itemName || qty <= 0) return null;
        return {
          product_id: it.product_id,
          item_name: itemName,
          qty,
          unit: it.unit.trim() || "pcs",
          note: it.note.trim(),
          sort_order: idx,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (!validItems.length) {
      toast.warning("Tambahkan minimal 1 barang / jasa ke dalam paket.");
      return;
    }

    const payload = {
      name: cleanName,
      slug: cleanSlug,
      category_id: categoryId || null,
      badge: badge.trim(),
      description: description.trim(),
      image_url: imageUrl,
      compare_price: parseThousandInput(comparePrice),
      package_price: parseThousandInput(packagePrice),
      hide_price: hidePrice,
      is_active: isActive,
    };

    setSaving(true);
    const supabase = createClient();

    if (editing) {
      const oldItemIds = (editing.catalog_package_items ?? []).map((it) => it.id);

      // Insert baru dulu agar data lama tidak hilang bila gagal
      const { data: newItems, error: itemsErr } = await supabase
        .from("catalog_package_items")
        .insert(validItems.map((it) => ({ ...it, package_id: editing.id })))
        .select("*");

      if (itemsErr) {
        toast.error(itemsErr.message);
        setSaving(false);
        return;
      }

      const { data: updated, error: updErr } = await supabase
        .from("catalog_packages")
        .update(payload)
        .eq("id", editing.id)
        .select("*, categories(id, name, slug)")
        .single();

      if (updErr || !updated) {
        const newIds = (newItems ?? []).map((it) => it.id);
        if (newIds.length) {
          await supabase.from("catalog_package_items").delete().in("id", newIds);
        }
        toast.error(updErr?.message || "Gagal memperbarui paket.");
        setSaving(false);
        return;
      }

      if (oldItemIds.length) {
        await supabase.from("catalog_package_items").delete().in("id", oldItemIds);
      }

      onSaved(
        {
          ...(updated as CatalogPackage),
          catalog_package_items: (newItems ?? []) as CatalogPackageItem[],
        },
        true
      );
      toast.success(`Paket "${cleanName}" diperbarui!`);
      setSaving(false);
      onClose();
      return;
    }

    const { data: created, error: createErr } = await supabase
      .from("catalog_packages")
      .insert(payload)
      .select("*, categories(id, name, slug)")
      .single();

    if (createErr || !created) {
      toast.error(createErr?.message || "Gagal membuat paket.");
      setSaving(false);
      return;
    }

    const { data: newItems, error: itemsErr } = await supabase
      .from("catalog_package_items")
      .insert(validItems.map((it) => ({ ...it, package_id: created.id })))
      .select("*");

    if (itemsErr) {
      await supabase.from("catalog_packages").delete().eq("id", created.id);
      toast.error(itemsErr.message);
      setSaving(false);
      return;
    }

    onSaved(
      {
        ...(created as CatalogPackage),
        catalog_package_items: (newItems ?? []) as CatalogPackageItem[],
      },
      false
    );
    toast.success(`Paket "${cleanName}" berhasil dibuat!`);
    setSaving(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit Paket: ${editing.name}` : "Buat Paket / Bundling Baru"}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Paket *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Paket CCTV 1 — 4 Kamera 2MP"
              value={name}
              onChange={(e) => {
                const v = e.target.value;
                setName(v);
                if (!slugTouched) setSlug(makeSlug(v));
              }}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Kategori
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">-- Umum / Semua --</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Badge Promo
            </label>
            <input
              type="text"
              placeholder="Mis. Best Seller"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-7">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Slug Link Publik *
            </label>
            <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden bg-slate-50">
              <span className="px-2.5 text-[11px] font-mono text-slate-400 shrink-0">
                /katalog/paket/
              </span>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(makeSlug(e.target.value));
                }}
                placeholder="paket-cctv-1"
                className="flex-1 px-2.5 py-2 text-xs font-mono bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Foto Paket (Opsional)
            </label>
            <div className="flex items-center gap-2">
              {imageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageUrl}
                  alt="Preview paket"
                  className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                />
              )}
              <label className="flex-1 px-3 py-2 rounded-xl border border-dashed border-slate-300 hover:border-brand text-xs font-semibold text-slate-600 hover:text-brand cursor-pointer inline-flex items-center justify-center gap-1.5 transition">
                <ImagePlus className="w-3.5 h-3.5" />
                {uploadingImg ? "Mengunggah..." : imageUrl ? "Ganti Foto" : "Upload Foto"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadImage}
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-500 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Deskripsi Singkat / Garansi
          </label>
          <textarea
            rows={2}
            placeholder="Contoh: Cocok untuk rumah & toko kecil. Sudah termasuk instalasi, setting HP & garansi resmi 1 tahun."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
          />
        </div>

        {/* List Barang / Jasa dalam Paket */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700">
              Isi Paket / Daftar Barang & Jasa ({items.length} item)
            </label>
            <button
              type="button"
              onClick={addItem}
              className="px-3 py-1.5 rounded-lg bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-bold transition inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Tambah Item
            </button>
          </div>

          <div className="space-y-2 max-h-[30vh] overflow-y-auto pr-1">
            {items.map((it, idx) => (
              <div
                key={it.id}
                className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500">
                    Item #{idx + 1}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(it.id)}
                      className="w-6 h-6 rounded-md hover:bg-red-50 text-slate-400 hover:text-red-500 inline-flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <div className="sm:col-span-4">
                    <select
                      value={it.product_id ?? ""}
                      onChange={(e) => pickProduct(it.id, e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    >
                      <option value="">-- Item Jasa / Manual --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      required
                      placeholder="Nama barang / jasa..."
                      value={it.item_name}
                      onChange={(e) => updateItem(it.id, "item_name", e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="Qty"
                      value={it.qty}
                      onChange={(e) => updateItem(it.id, "qty", e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      placeholder="unit"
                      value={it.unit}
                      onChange={(e) => updateItem(it.id, "unit", e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                    />
                  </div>
                </div>

                <input
                  type="text"
                  placeholder="Catatan spesifikasi singkat (opsional, mis. Audio / Garansi 1 Thn)"
                  value={it.note}
                  onChange={(e) => updateItem(it.id, "note", e.target.value)}
                  className="w-full px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Harga Paket + Kalkulasi Internal Khusus Admin */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600">
                Harga Coret / Normal ({currency})
              </label>
              {calc.normalRetail > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setComparePrice(formatThousandInput(String(calc.normalRetail)))
                  }
                  className="text-[10.5px] font-bold text-brand hover:underline"
                >
                  Pakai {fmtMoney(calc.normalRetail, currency)}
                </button>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Opsional, mis. 3.500.000"
              value={comparePrice}
              onChange={(e) => setComparePrice(formatThousandInput(e.target.value))}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Harga Jual Paket ({currency}) *
            </label>
            <input
              type="text"
              inputMode="numeric"
              required={!hidePrice}
              placeholder="Mis. 2.950.000"
              value={packagePrice}
              onChange={(e) => setPackagePrice(formatThousandInput(e.target.value))}
              className="w-full px-3.5 py-2 rounded-xl border-2 border-brand/40 text-sm font-extrabold text-brand-active"
            />
          </div>
        </div>

        {/* Info Modal & Estimasi Untung Khusus Admin */}
        <div className="p-3 rounded-xl bg-slate-100/90 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-600">
            <strong>Info Internal (tidak tampil ke publik):</strong> Modal barang katalog{" "}
            <strong>{fmtMoney(calc.estCost, currency)}</strong> · Eceran normal{" "}
            <strong>{fmtMoney(calc.normalRetail, currency)}</strong>
          </span>
          <span
            className={`font-extrabold ${
              calc.estProfit >= 0 ? "text-emerald-700" : "text-red-700"
            }`}
          >
            Est. Untung: {fmtMoney(calc.estProfit, currency)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-brand"
            />
            Tampilkan paket di halaman publik
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-700">
            <input
              type="checkbox"
              checked={hidePrice}
              onChange={(e) => setHidePrice(e.target.checked)}
              className="rounded border-slate-300 text-brand"
            />
            Sembunyikan harga (tampilkan &ldquo;Hubungi Admin&rdquo;)
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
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
            className="px-5 py-2 rounded-xl text-sm font-bold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
          >
            {saving ? "Menyimpan..." : editing ? "Simpan Perubahan" : "Simpan Paket"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
