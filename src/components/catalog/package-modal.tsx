"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
import { DescriptionChecklist } from "@/components/catalog/description-checklist";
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
  unit_price: string;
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
  const descRef = useRef<HTMLTextAreaElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [comparePrice, setComparePrice] = useState("");
  const [discountPct, setDiscountPct] = useState("");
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
      if (
        editing.compare_price > 0 &&
        editing.package_price > 0 &&
        editing.package_price < editing.compare_price
      ) {
        const pct =
          ((editing.compare_price - editing.package_price) / editing.compare_price) * 100;
        const rounded = Math.round(pct * 100) / 100;
        setDiscountPct(String(rounded));
      } else {
        setDiscountPct("");
      }
      setHidePrice(Boolean(editing.hide_price));
      setIsActive(Boolean(editing.is_active));
      const existing = editing.catalog_package_items ?? [];
      setItems(
        existing.length
          ? existing.map((it) => {
              const prod = it.product_id
                ? products.find((p) => p.id === it.product_id)
                : null;
              return {
                id: it.id,
                product_id: it.product_id,
                item_name: it.item_name,
                qty: formatDays(it.qty).replace(",", "."),
                unit: it.unit || "pcs",
                unit_price: prod
                  ? formatThousandInput(String(Math.round(prod.selling_price)))
                  : "",
                note: it.note ?? "",
              };
            })
          : [
              {
                id: `row-${Date.now()}`,
                product_id: null,
                item_name: "",
                qty: "1",
                unit: "unit",
                unit_price: "",
                note: "",
              },
            ]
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
      setDiscountPct("");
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
          unit_price: "",
          note: "",
        },
      ]);
    }
  }, [open, editing, categories, products]);

  // Auto-expand tinggi textarea deskripsi mengikuti jumlah baris & panjang teks
  useEffect(() => {
    const el = descRef.current;
    if (!el || !open) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(84, el.scrollHeight)}px`;
  }, [description, open]);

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
      const uPrice = parseThousandInput(it.unit_price);
      if (it.product_id) {
        const prod = productMap.get(it.product_id);
        if (prod) {
          normalRetail += (uPrice > 0 ? uPrice : Number(prod.selling_price) || 0) * q;
          estCost += (Number(prod.cost_price) || 0) * q;
          continue;
        }
      }
      normalRetail += uPrice * q;
    }
    const compareVal = parseThousandInput(comparePrice);
    const pkgPrice = parseThousandInput(packagePrice);
    const estProfit = pkgPrice - estCost;
    const savings = Math.max(0, compareVal - pkgPrice);
    return {
      normalRetail: Math.round(normalRetail),
      estCost: Math.round(estCost),
      compareVal,
      pkgPrice,
      estProfit: Math.round(estProfit),
      savings: Math.round(savings),
    };
  }, [items, productMap, comparePrice, packagePrice]);

  // Sinkronkan Harga Coret & Harga Jual otomatis saat list barang paket berubah
  const syncTotalsFromItems = (nextItems: DraftPkgItem[], curDisc = discountPct) => {
    let total = 0;
    for (const it of nextItems) {
      const q = parseDecimalInput(it.qty);
      const uPrice = parseThousandInput(it.unit_price);
      if (it.product_id) {
        const prod = productMap.get(it.product_id);
        if (prod) {
          total += (uPrice > 0 ? uPrice : Number(prod.selling_price) || 0) * q;
          continue;
        }
      }
      total += uPrice * q;
    }
    const roundedTotal = Math.round(total);
    setComparePrice(
      roundedTotal > 0 ? formatThousandInput(String(roundedTotal)) : ""
    );
    const disc = Math.min(100, Math.max(0, parseDecimalInput(curDisc)));
    const finalPrice = Math.round(roundedTotal * (1 - disc / 100));
    setPackagePrice(finalPrice > 0 ? formatThousandInput(String(finalPrice)) : "");
  };

  const handleComparePriceChange = (rawVal: string) => {
    const formatted = formatThousandInput(rawVal);
    setComparePrice(formatted);
    const base = parseThousandInput(formatted);
    const disc = Math.min(100, Math.max(0, parseDecimalInput(discountPct)));
    const finalPrice = Math.round(base * (1 - disc / 100));
    setPackagePrice(finalPrice > 0 ? formatThousandInput(String(finalPrice)) : "");
  };

  const handleDiscountChange = (rawVal: string) => {
    const clean = sanitizeDecimalInput(rawVal);
    const clampedNum = Math.min(100, parseDecimalInput(clean));
    const display =
      clean === "" ? "" : clampedNum === 100 && parseDecimalInput(clean) > 100 ? "100" : clean;
    setDiscountPct(display);
    const base = parseThousandInput(comparePrice);
    if (base > 0) {
      const finalPrice = Math.round(base * (1 - clampedNum / 100));
      setPackagePrice(finalPrice > 0 ? formatThousandInput(String(finalPrice)) : "0");
    }
  };

  const handlePackagePriceChange = (rawVal: string) => {
    const formatted = formatThousandInput(rawVal);
    setPackagePrice(formatted);
    const base = parseThousandInput(comparePrice);
    const sell = parseThousandInput(formatted);
    if (base > 0 && sell <= base) {
      const pct = Math.round(((base - sell) / base) * 10000) / 100;
      setDiscountPct(pct > 0 ? String(pct) : "");
    } else {
      setDiscountPct("");
    }
  };

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: null,
        item_name: "",
        qty: "1",
        unit: "pcs",
        unit_price: "",
        note: "",
      },
    ]);
  };

  const removeItem = (rowId: string) => {
    setItems((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((r) => r.id !== rowId);
      syncTotalsFromItems(next);
      return next;
    });
  };

  const pickProduct = (rowId: string, pid: string) => {
    const prod = products.find((p) => p.id === pid);
    setItems((prev) => {
      const next = prev.map((r) => {
        if (r.id !== rowId) return r;
        if (!prod) return { ...r, product_id: null, unit_price: "" };
        return {
          ...r,
          product_id: prod.id,
          item_name: prod.name,
          unit: prod.unit || "pcs",
          unit_price: formatThousandInput(String(Math.round(prod.selling_price))),
        };
      });
      syncTotalsFromItems(next);
      return next;
    });
  };

  const updateItem = (rowId: string, field: keyof DraftPkgItem, val: string) => {
    setItems((prev) => {
      const next = prev.map((r) => {
        if (r.id !== rowId) return r;
        if (field === "qty") return { ...r, qty: sanitizeDecimalInput(val) };
        if (field === "unit_price") return { ...r, unit_price: formatThousandInput(val) };
        return { ...r, [field]: val };
      });
      if (field === "qty" || field === "unit_price") {
        syncTotalsFromItems(next);
      }
      return next;
    });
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
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-semibold text-slate-600">
              Deskripsi Singkat / Garansi
            </label>
            <span className="text-[10.5px] text-slate-400">
              Tekan Enter untuk list centang hijau otomatis
            </span>
          </div>
          <textarea
            ref={descRef}
            rows={3}
            placeholder={"Contoh:\n- Garansi resmi produk 1 tahun\n- Garansi jasa instalasi & setting 3 bulan\n- Tidak mencakup petir, korsleting, atau air"}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm leading-relaxed min-h-[84px] max-h-[260px] overflow-y-auto resize-none"
          />
          {description.trim() && (
            <div className="mt-2 p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Preview Tampilan di Kartu
              </p>
              <DescriptionChecklist text={description} variant="compact" />
            </div>
          )}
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
            {items.map((it, idx) => {
              const rowSubtotal = Math.round(
                parseDecimalInput(it.qty) * parseThousandInput(it.unit_price)
              );
              return (
                <div
                  key={it.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-500">
                      Item #{idx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-brand-active tabular-nums">
                        {fmtMoney(rowSubtotal, currency)}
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
                            {p.sku} — {p.name} ({fmtMoney(p.selling_price, currency)})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        required
                        placeholder="Nama barang / jasa..."
                        value={it.item_name}
                        onChange={(e) => updateItem(it.id, "item_name", e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        placeholder="Qty"
                        value={it.qty}
                        onChange={(e) => updateItem(it.id, "qty", e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white font-bold text-center"
                      />
                    </div>
                    <div className="sm:col-span-1">
                      <input
                        type="text"
                        placeholder="unit"
                        value={it.unit}
                        onChange={(e) => updateItem(it.id, "unit", e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Harga satuan"
                        value={it.unit_price}
                        onChange={(e) => updateItem(it.id, "unit_price", e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white font-semibold"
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
              );
            })}
          </div>
        </div>

        {/* Harga Coret | Diskon (%) | Harga Jual Paket */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-5">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600">
                Harga Coret / Normal ({currency})
              </label>
              {calc.normalRetail > 0 && calc.normalRetail !== calc.compareVal && (
                <button
                  type="button"
                  onClick={() =>
                    handleComparePriceChange(formatThousandInput(String(calc.normalRetail)))
                  }
                  className="text-[10.5px] font-bold text-brand hover:underline"
                >
                  Hitung ulang
                </button>
              )}
            </div>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Otomatis dari list item"
              value={comparePrice}
              onChange={(e) => handleComparePriceChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Diskon (%)
            </label>
            <div className="relative">
              <input
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={discountPct}
                onChange={(e) => handleDiscountChange(e.target.value)}
                className="w-full pl-3 pr-7 py-2 rounded-xl border border-slate-200 text-sm font-bold text-emerald-700"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 pointer-events-none">
                %
              </span>
            </div>
            {calc.savings > 0 && (
              <span className="text-[10px] font-semibold text-emerald-700 block mt-0.5 truncate">
                −{fmtMoney(calc.savings, currency)}
              </span>
            )}
          </div>

          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Harga Jual Paket ({currency}) *
            </label>
            <input
              type="text"
              inputMode="numeric"
              required={!hidePrice}
              placeholder="Otomatis dari harga coret − diskon"
              value={packagePrice}
              onChange={(e) => handlePackagePriceChange(e.target.value)}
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
