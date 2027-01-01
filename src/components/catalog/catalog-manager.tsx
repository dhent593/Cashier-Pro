"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  Link2,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney, formatDays } from "@/lib/format";
import { PackageModal } from "@/components/catalog/package-modal";
import { RabManager } from "@/components/catalog/rab-manager";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  CatalogPackage,
  Category,
  CurrencySymbol,
  Product,
  RabItem,
  UserRole,
} from "@/types/database";

interface CatalogManagerProps {
  initialProducts: Product[];
  categories: Category[];
  initialPackages: CatalogPackage[];
  initialRabItems: RabItem[];
  currency: CurrencySymbol;
  storeName: string;
  role: UserRole;
  migrationPending?: boolean;
  rabMigrationPending?: boolean;
}

function makeSlug(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CatalogManager({
  initialProducts,
  categories,
  initialPackages,
  initialRabItems,
  currency,
  storeName,
  role,
  migrationPending = false,
  rabMigrationPending = false,
}: CatalogManagerProps) {
  const canEdit = ["owner", "admin", "gudang"].includes(role);
  const [tab, setTab] = useState<"links" | "packages" | "products" | "rab">("links");
  const [origin, setOrigin] = useState("");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [packages, setPackages] = useState<CatalogPackage[]>(initialPackages);
  const [search, setSearch] = useState("");

  // Package modal
  const [pkgModalOpen, setPkgModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<CatalogPackage | null>(null);
  const [deletePkgTarget, setDeletePkgTarget] = useState<CatalogPackage | null>(null);

  // Edit product catalog description modal
  const [descTarget, setDescTarget] = useState<Product | null>(null);
  const [descText, setDescText] = useState("");
  const descInputRef = useRef<HTMLTextAreaElement>(null);
  const [savingDesc, setSavingDesc] = useState(false);

  useEffect(() => {
    const el = descInputRef.current;
    if (!el || !descTarget) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(100, el.scrollHeight)}px`;
  }, [descText, descTarget]);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const fullUrl = (path: string) => (origin ? `${origin}${path}` : path);

  const handleCopy = async (path: string, label: string) => {
    try {
      await navigator.clipboard.writeText(fullUrl(path));
      toast.success(`Link ${label} disalin!`);
    } catch {
      toast.error("Gagal menyalin link.");
    }
  };

  const makeWaShare = (path: string, title: string) => {
    const text = encodeURIComponent(
      `Halo! Silakan cek *${title}* dari *${storeName}* di link berikut:\n${fullUrl(path)}`
    );
    return `https://wa.me/?text=${text}`;
  };

  const stats = useMemo(() => {
    const visibleProducts = products.filter((p) => p.show_in_catalog !== false).length;
    const hiddenProducts = products.length - visibleProducts;
    const activePackages = packages.filter((p) => p.is_active).length;
    return {
      visibleProducts,
      hiddenProducts,
      activePackages,
      catCount: categories.length,
    };
  }, [products, packages, categories]);

  const filteredProducts = useMemo(() => {
    const kw = search.trim().toLowerCase();
    if (!kw) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(kw) ||
        p.sku.toLowerCase().includes(kw) ||
        (p.categories?.name ?? "").toLowerCase().includes(kw)
    );
  }, [products, search]);

  const toggleProductFlag = async (
    prod: Product,
    field: "show_in_catalog" | "hide_price"
  ) => {
    if (!canEdit) return;
    const nextVal =
      field === "show_in_catalog"
        ? prod.show_in_catalog === false
        : !Boolean(prod.hide_price);
    const supabase = createClient();
    const { error } = await supabase
      .from("products")
      .update({ [field]: nextVal })
      .eq("id", prod.id);
    if (error) {
      toast.error(error.message);
    } else {
      setProducts((prev) =>
        prev.map((p) => (p.id === prod.id ? { ...p, [field]: nextVal } : p))
      );
      toast.success(
        field === "show_in_catalog"
          ? nextVal
            ? `${prod.name} ditampilkan di katalog publik`
            : `${prod.name} disembunyikan dari katalog publik`
          : nextVal
          ? `Harga ${prod.name} disembunyikan ("Hubungi Admin")`
          : `Harga ${prod.name} kembali ditampilkan`
      );
    }
  };

  const handleSaveDesc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!descTarget) return;
    setSavingDesc(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("products")
      .update({ catalog_description: descText.trim() })
      .eq("id", descTarget.id);
    if (error) {
      toast.error(error.message);
    } else {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === descTarget.id ? { ...p, catalog_description: descText.trim() } : p
        )
      );
      toast.success("Deskripsi katalog diperbarui!");
      setDescTarget(null);
    }
    setSavingDesc(false);
  };

  const togglePackageActive = async (pkg: CatalogPackage) => {
    if (!canEdit) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("catalog_packages")
      .update({ is_active: !pkg.is_active })
      .eq("id", pkg.id);
    if (error) toast.error(error.message);
    else {
      setPackages((prev) =>
        prev.map((p) => (p.id === pkg.id ? { ...p, is_active: !pkg.is_active } : p))
      );
      toast.success(
        !pkg.is_active ? `Paket "${pkg.name}" diaktifkan` : `Paket "${pkg.name}" disembunyikan`
      );
    }
  };

  const handleDeletePkg = async () => {
    if (!deletePkgTarget) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("catalog_packages")
      .delete()
      .eq("id", deletePkgTarget.id);
    if (error) toast.error(error.message);
    else {
      setPackages((prev) => prev.filter((p) => p.id !== deletePkgTarget.id));
      toast.success(`Paket "${deletePkgTarget.name}" dihapus`);
    }
    setDeletePkgTarget(null);
  };

  return (
    <div className="flex flex-col gap-5 md:h-full md:min-h-0 fade-in">
      {migrationPending && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 shrink-0">
          <strong>Catatan:</strong> jalankan file migrasi{" "}
          <code className="font-mono font-bold">
            supabase/migrations/0008_public_catalog.sql
          </code>{" "}
          sekali di Supabase SQL Editor untuk mengaktifkan fitur Paket Bundling & saklar
          tampil/sembunyi produk.
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 shrink-0">
        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Produk Publik</span>
            <div className="w-9 h-9 rounded-full bg-brand-light text-brand flex items-center justify-center">
              <Eye className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.visibleProducts}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Tampil di pricelist</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Paket Aktif</span>
            <div className="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.activePackages}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Bundling siap dibagikan</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Kategori</span>
            <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.catCount}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Link katalog per kategori</p>
        </div>

        <div className="kpi-card p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-400">Disembunyikan</span>
            <div className="w-9 h-9 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
              <EyeOff className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-slate-800">{stats.hiddenProducts}</p>
          <div className="kpi-line my-2.5" />
          <p className="text-[11px] text-slate-400">Khusus internal</p>
        </div>
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 shrink-0">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 w-fit max-w-full overflow-x-auto">
            {(
              [
                { id: "links", label: "Link & Katalog", icon: Link2 },
                { id: "packages", label: "Paket / Bundling", icon: Package },
                { id: "products", label: "Produk di Katalog", icon: LayoutGrid },
                { id: "rab", label: "Simulasi RAB", icon: Calculator },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition inline-flex items-center gap-1.5 whitespace-nowrap ${
                  tab === t.id
                    ? "bg-white text-brand shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                <t.icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            ))}
          </div>

          {canEdit && tab === "packages" && (
            <button
              type="button"
              onClick={() => {
                setEditingPkg(null);
                setPkgModalOpen(true);
              }}
              className="px-4 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 shrink-0"
            >
              <Plus className="w-4 h-4" /> Buat Paket
            </button>
          )}
        </div>

        {/* TAB 1: LINK & KATALOG */}
        {tab === "links" && (
          <div className="flex-1 min-h-0 overflow-y-auto space-y-5 pr-1">
            {/* Hero Link: Semua Pricelist */}
            <div className="p-5 rounded-2xl bg-brand-light flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-active">
                  Link Utama — Semua Pricelist & Paket
                </span>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                  Katalog Lengkap {storeName}
                </h3>
                <p className="text-xs font-mono text-brand-active break-all">
                  {fullUrl("/katalog")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy("/katalog", "Semua Pricelist")}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold shadow-sm inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin Link
                </button>
                <a
                  href={makeWaShare("/katalog", `Pricelist & Katalog Lengkap`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Kirim WA
                </a>
                <a
                  href="/katalog"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Buka Preview
                </a>
              </div>
            </div>

            {/* Grid Link per Kategori */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3">
                Link Share per Kategori Katalog
              </h4>
              {categories.length ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {/* Kartu Link Khusus Semua Paket Bundling */}
                  <div className="p-4 rounded-2xl bg-brand-light/45 border border-brand/20 flex flex-col justify-between gap-3">
                    <div>
                      <p className="font-bold text-brand-active text-sm inline-flex items-center gap-1.5">
                        <Package className="w-4 h-4" /> Paket Bundling
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {stats.activePackages} paket aktif (halaman khusus paket)
                      </p>
                      <p className="text-[11px] font-mono text-brand mt-2 break-all">
                        {fullUrl("/katalog/paket-bundling")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy("/katalog/paket-bundling", "Paket Bundling")}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-xs inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Salin
                      </button>
                      <a
                        href={makeWaShare("/katalog/paket-bundling", "Daftar Paket Bundling")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> WA
                      </a>
                      <a
                        href="/katalog/paket-bundling"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <ExternalLink className="w-3 h-3" /> Buka
                      </a>
                    </div>
                  </div>

                  {/* Kartu Link Khusus Simulasi RAB Pemasangan */}
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3">
                    <div>
                      <p className="font-bold text-slate-800 text-sm inline-flex items-center gap-1.5">
                        <Calculator className="w-4 h-4 text-brand" /> Simulasi RAB Pemasangan
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        Kalkulator estimasi biaya pemasangan CCTV untuk pelanggan
                      </p>
                      <p className="text-[11px] font-mono text-brand mt-2 break-all">
                        {fullUrl("/katalog/simulasi-rab")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy("/katalog/simulasi-rab", "Simulasi RAB")}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-xs inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" /> Salin
                      </button>
                      <a
                        href={makeWaShare("/katalog/simulasi-rab", "Simulasi RAB Pemasangan CCTV")}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3 h-3" /> WA
                      </a>
                      <a
                        href="/katalog/simulasi-rab"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-brand text-white hover:bg-brand-dark text-xs font-semibold inline-flex items-center gap-1 transition"
                      >
                        <ExternalLink className="w-3 h-3" /> Buka
                      </a>
                    </div>
                  </div>

                  {categories.map((cat) => {
                    const slug = cat.slug || makeSlug(cat.name);
                    const path = `/katalog/${slug}`;
                    const prodCount = products.filter(
                      (p) => p.category_id === cat.id && p.show_in_catalog !== false
                    ).length;
                    const pkgCount = packages.filter(
                      (pk) => pk.category_id === cat.id && pk.is_active
                    ).length;
                    return (
                      <div
                        key={cat.id}
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-slate-800 text-sm">{cat.name}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {prodCount} produk · {pkgCount} paket aktif
                          </p>
                          <p className="text-[11px] font-mono text-brand mt-2 break-all">
                            {fullUrl(path)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(path, `Katalog ${cat.name}`)}
                            className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold shadow-xs inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Salin
                          </button>
                          <a
                            href={makeWaShare(path, `Katalog ${cat.name}`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" /> WA
                          </a>
                          <a
                            href={path}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-semibold inline-flex items-center gap-1 transition"
                          >
                            <ExternalLink className="w-3 h-3" /> Buka
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400">Belum ada kategori barang.</p>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PAKET / BUNDLING */}
        {tab === "packages" && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1">
            {packages.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {packages.map((pkg) => {
                  const path = `/katalog/paket/${pkg.slug}`;
                  const items = pkg.catalog_package_items ?? [];
                  const savings =
                    pkg.compare_price > pkg.package_price && pkg.package_price > 0
                      ? pkg.compare_price - pkg.package_price
                      : 0;
                  return (
                    <div
                      key={pkg.id}
                      className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition ${
                        pkg.is_active
                          ? "bg-white border-slate-200"
                          : "bg-slate-50 border-dashed border-slate-300 opacity-75"
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              {pkg.badge && (
                                <span className="px-2 py-0.5 rounded-full bg-brand-light text-brand-active text-[10px] font-bold">
                                  {pkg.badge}
                                </span>
                              )}
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  pkg.is_active
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {pkg.is_active ? "Publik" : "Disembunyikan"}
                              </span>
                            </div>
                            <h4 className="font-bold text-slate-800 text-sm">{pkg.name}</h4>
                            <p className="text-[11px] text-slate-400">
                              {pkg.categories?.name ?? "Umum"} · {items.length} item isi paket
                            </p>
                          </div>
                          {pkg.image_url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={pkg.image_url}
                              alt={pkg.name}
                              className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-100"
                            />
                          )}
                        </div>

                        <div>
                          {pkg.hide_price ? (
                            <p className="text-sm font-bold text-brand-active">
                              Hubungi Admin
                            </p>
                          ) : (
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-lg font-extrabold text-brand-active">
                                {fmtMoney(pkg.package_price, currency)}
                              </span>
                              {savings > 0 && (
                                <span className="text-xs text-slate-400 line-through">
                                  {fmtMoney(pkg.compare_price, currency)}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <ul className="space-y-0.5 text-[11px] text-slate-600 max-h-24 overflow-y-auto">
                          {items.map((it) => (
                            <li key={it.id} className="truncate">
                              • {formatDays(it.qty)} {it.unit} {it.item_name}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(path, pkg.name)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" /> Link
                          </button>
                          <a
                            href={makeWaShare(path, pkg.name)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" /> WA
                          </a>
                          <a
                            href={path}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka halaman paket"
                            className="w-7 h-7 rounded-lg bg-brand-light text-brand-active hover:bg-brand hover:text-white inline-flex items-center justify-center transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => togglePackageActive(pkg)}
                              title={pkg.is_active ? "Sembunyikan" : "Tampilkan"}
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-500 inline-flex items-center justify-center"
                            >
                              {pkg.is_active ? (
                                <Eye className="w-3.5 h-3.5" />
                              ) : (
                                <EyeOff className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPkg(pkg);
                                setPkgModalOpen(true);
                              }}
                              title="Edit Paket"
                              className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-brand inline-flex items-center justify-center"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletePkgTarget(pkg)}
                              title="Hapus Paket"
                              className="w-7 h-7 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 text-center space-y-2">
                <Package className="w-10 h-10 mx-auto text-slate-300" />
                <p className="text-sm font-semibold text-slate-600">
                  Belum ada paket / bundling.
                </p>
                <p className="text-xs text-slate-400">
                  Buat paket seperti <strong>Paket CCTV 1</strong> lengkap dengan isi barang
                  dan jasa untuk dibagikan ke pelanggan.
                </p>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PRODUK DI KATALOG */}
        {tab === "products" && (
          <div className="flex-1 min-h-0 flex flex-col gap-3">
            <div className="relative max-w-sm shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari SKU, nama barang, kategori..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-auto max-h-[55vh] md:max-h-none">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
                  <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-3 px-3">SKU</th>
                    <th className="py-3 px-3">Produk</th>
                    <th className="py-3 px-3">Kategori</th>
                    <th className="py-3 px-3 text-right">Harga Jual</th>
                    <th className="py-3 px-3 text-center">Tampil di Katalog</th>
                    <th className="py-3 px-3 text-center">Harga Publik</th>
                    <th className="py-3 px-3 text-right">Deskripsi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredProducts.map((p) => {
                    const shown = p.show_in_catalog !== false;
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-500">
                          {p.sku}
                        </td>
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-slate-800 text-xs sm:text-sm">
                            {p.name}
                          </p>
                          {p.catalog_description && (
                            <p className="text-[11px] text-slate-400 truncate max-w-xs">
                              {p.catalog_description}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600">
                          {p.categories?.name ?? "Umum"}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-800">
                          {fmtMoney(p.selling_price, currency)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleProductFlag(p, "show_in_catalog")}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                              shown
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {shown ? "Tampil" : "Sembunyi"}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            disabled={!canEdit}
                            onClick={() => toggleProductFlag(p, "hide_price")}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                              p.hide_price
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {p.hide_price ? "Hub. Admin" : "Tampil"}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setDescTarget(p);
                                setDescText(p.catalog_description ?? "");
                              }}
                              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-brand-light text-slate-600 hover:text-brand-active text-xs font-semibold transition"
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 4: SIMULASI RAB */}
        {tab === "rab" && (
          <RabManager
            initialItems={initialRabItems}
            products={products}
            currency={currency}
            storeName={storeName}
            origin={origin}
            canEdit={canEdit}
            migrationPending={rabMigrationPending}
            onCopyLink={handleCopy}
            makeWaShare={makeWaShare}
          />
        )}
      </div>

      <PackageModal
        open={pkgModalOpen}
        editing={editingPkg}
        categories={categories}
        products={products}
        currency={currency}
        onClose={() => setPkgModalOpen(false)}
        onSaved={(saved, isEdit) => {
          setPackages((prev) =>
            isEdit ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev]
          );
        }}
      />

      <Modal
        open={Boolean(descTarget)}
        onClose={() => setDescTarget(null)}
        title={`Deskripsi Katalog — ${descTarget?.name ?? ""}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveDesc} className="space-y-4">
          <div className="space-y-1">
            <span className="text-[11px] text-slate-400 block">
              Tekan Enter untuk membuat baris baru / list di halaman katalog.
            </span>
            <textarea
              ref={descInputRef}
              rows={4}
              autoFocus
              value={descText}
              onChange={(e) => setDescText(e.target.value)}
              placeholder={"Tulis spesifikasi singkat, garansi, atau keunggulan produk...\nContoh:\n- Resolusi 2MP\n- Audio / Mic\n- Garansi 1 Tahun"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm leading-relaxed min-h-[100px] max-h-[300px] overflow-y-auto resize-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDescTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingDesc}
              className="px-5 py-2 rounded-xl text-sm font-bold bg-brand text-white disabled:opacity-60"
            >
              {savingDesc ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletePkgTarget)}
        title="Hapus Paket"
        message={`Hapus paket "${deletePkgTarget?.name}" dari katalog publik?`}
        confirmLabel="Hapus"
        onCancel={() => setDeletePkgTarget(null)}
        onConfirm={handleDeletePkg}
      />
    </div>
  );
}
