"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calculator,
  ChevronRight,
  ImageOff,
  LayoutGrid,
  List,
  MessageCircle,
  Printer,
  Search,
} from "lucide-react";
import { fmtMoney, formatDays } from "@/lib/format";
import { STORE_SERVICES_TAGLINE, STORE_WA_INTL, STORE_WA_NUMBER } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import { PublicPackageCard } from "@/components/catalog/public-package-card";
import { DescriptionChecklist } from "@/components/catalog/description-checklist";
import type {
  PublicCategory,
  PublicPackage,
  PublicProduct,
  PublicStoreInfo,
} from "@/lib/catalog";

interface PublicCatalogViewProps {
  store: PublicStoreInfo;
  categories: PublicCategory[];
  products: PublicProduct[];
  packages: PublicPackage[];
  activeCategory?: PublicCategory | null;
  packagesOnly?: boolean;
}

export function PublicCatalogView({
  store,
  categories,
  products,
  packages,
  activeCategory = null,
  packagesOnly = false,
}: PublicCatalogViewProps) {
  const currency = store.currency;
  const initialTab = packagesOnly
    ? "paket-bundling"
    : activeCategory?.slug ?? "all";
  const [currentTab, setCurrentTab] = useState<string>(initialTab);
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [printDate, setPrintDate] = useState("");

  useEffect(() => {
    setPrintDate(
      new Date().toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    );
  }, []);

  // Sinkronkan state tab jika URL berubah lewat tombol Back / Forward browser
  useEffect(() => {
    const syncFromPath = () => {
      const path = window.location.pathname;
      if (path === "/katalog/paket-bundling") {
        setCurrentTab("paket-bundling");
      } else if (path.startsWith("/katalog/")) {
        const slug = path.replace("/katalog/", "").split("/")[0];
        const found = categories.find((c) => c.slug === slug);
        setCurrentTab(found ? found.slug : "all");
      } else {
        setCurrentTab("all");
      }
    };
    window.addEventListener("popstate", syncFromPath);
    return () => window.removeEventListener("popstate", syncFromPath);
  }, [categories]);

  const isPackagesOnly = currentTab === "paket-bundling";
  const currentCategory = useMemo(
    () =>
      currentTab === "all" || currentTab === "paket-bundling"
        ? null
        : categories.find((c) => c.slug === currentTab) ?? null,
    [categories, currentTab]
  );

  // Perbarui judul tab browser saat berpindah tab secara instan
  useEffect(() => {
    document.title = isPackagesOnly
      ? `Paket Bundling — ${store.store_name}`
      : currentCategory
      ? `Katalog ${currentCategory.name} — ${store.store_name}`
      : `Katalog & Pricelist ${store.store_name}`;
  }, [isPackagesOnly, currentCategory, store.store_name]);

  const switchTab = useCallback(
    (tabSlug: string, href: string, scrollTop = false) =>
      (e: MouseEvent<HTMLAnchorElement>) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        if (tabSlug !== currentTab) {
          setCurrentTab(tabSlug);
          if (window.location.pathname !== href) {
            window.history.pushState(null, "", href);
          }
        }
        if (scrollTop) {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      },
    [currentTab]
  );

  const filteredProducts = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return products.filter((p) => {
      if (currentCategory && p.category_id !== currentCategory.id) return false;
      if (!kw) return true;
      return (
        p.name.toLowerCase().includes(kw) ||
        p.sku.toLowerCase().includes(kw) ||
        p.category_name.toLowerCase().includes(kw) ||
        p.catalog_description.toLowerCase().includes(kw)
      );
    });
  }, [products, currentCategory, search]);

  const filteredPackages = useMemo(() => {
    // Paket bundling hanya ditampilkan di "Semua Pricelist" dan halaman "Paket Bundling"
    if (currentCategory && !isPackagesOnly) return [];
    const kw = search.trim().toLowerCase();
    return packages.filter((pk) => {
      if (!kw) return true;
      const inItems = pk.items.some((it) => it.item_name.toLowerCase().includes(kw));
      return (
        pk.name.toLowerCase().includes(kw) ||
        pk.description.toLowerCase().includes(kw) ||
        inItems
      );
    });
  }, [packages, currentCategory, isPackagesOnly, search]);

  const isSearching = search.trim().length > 0;
  const visiblePackages =
    isPackagesOnly || isSearching ? filteredPackages : filteredPackages.slice(0, 3);
  const hasMorePackages =
    !isPackagesOnly && !isSearching && filteredPackages.length > 3;

  const waPhone = normalizeWaPhone(store.phone) || STORE_WA_INTL;
  const storeWaUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    `Halo *${store.store_name}*, saya ingin bertanya tentang ${
      isPackagesOnly
        ? "paket bundling"
        : `katalog & pricelist${currentCategory ? ` ${currentCategory.name}` : ""}`
    }.`
  )}`;

  const productWaUrl = (p: PublicProduct) => {
    const text = encodeURIComponent(
      `Halo *${store.store_name}*, saya tertarik dengan *${p.name}* (${p.sku})${
        p.hide_price ? "" : ` - ${fmtMoney(p.selling_price, currency)}`
      }. Apakah masih tersedia?`
    );
    return `https://wa.me/${waPhone}?text=${text}`;
  };

  return (
    <div className="min-h-screen w-full bg-surface text-slate-800 print:min-h-0 print:bg-white">
      {/* Header Publik Branded IN-TECH (fixed agar tidak ikut ter-scroll) */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 fixed top-0 left-0 right-0 z-40 shadow-xs no-print">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
          <Link
            href="/katalog"
            onClick={switchTab("all", "/katalog", true)}
            className="flex items-center gap-2.5 sm:gap-3 min-w-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-9 sm:h-10 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                {isPackagesOnly
                  ? "Paket Bundling"
                  : currentCategory
                  ? `Katalog ${currentCategory.name}`
                  : "Pricelist & Katalog"}
              </p>
              <p className="text-[9px] sm:text-[10px] font-semibold text-slate-500 truncate max-w-md">
                {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-brand-light hover:bg-brand text-brand-active hover:text-white text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak Pricelist
            </button>
            <a
              href={storeWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Hubungi WA
            </a>
          </div>
        </div>
      </header>

      {/* Main Content (printable area A4) */}
      <main
        id="receipt-print-area"
        className="pricelist-paper-a4 max-w-7xl mx-auto px-3.5 sm:px-6 pt-[104px] sm:pt-[76px] pb-6 print:p-0 print:max-w-none space-y-4 sm:space-y-5 print:space-y-4"
      >
        {/* Kop Khusus Print */}
        <div className="hidden print:flex items-end justify-between gap-6 pb-3.5 border-b-2 border-[#963036]">
          <div className="min-w-0 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-11 w-auto object-contain mb-1.5"
            />
            <p className="text-[9px] font-bold tracking-wide text-slate-700 leading-snug">
              {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9.5px] text-slate-500 mt-1">
              {store.address && <span>{store.address}</span>}
              {store.phone && (
                <span>
                  {store.address ? "• " : ""}WA/Telp: {store.phone}
                </span>
              )}
            </div>
          </div>
          <div className="text-right shrink-0 max-w-[44%]">
            <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              Dokumen Pricelist Resmi
            </p>
            <h1 className="text-[15px] font-extrabold text-[#963036] uppercase leading-tight mt-0.5">
              {isPackagesOnly
                ? "Paket & Bundling"
                : currentCategory
                ? `Pricelist ${currentCategory.name}`
                : "Daftar Harga & Paket"}
            </h1>
            {printDate && (
              <p className="text-[9.5px] font-semibold text-slate-600 mt-1">
                Per tanggal: {printDate}
              </p>
            )}
            <p className="text-[8.5px] text-slate-400 mt-0.5">
              Harga dapat berubah sewaktu-waktu tanpa pemberitahuan.
            </p>
          </div>
        </div>

        {/* Hero Banner */}
        <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-r from-[#c94c52] to-[#963036] text-white p-4 sm:p-6 shadow-sidebar overflow-hidden no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
            <div className="space-y-1.5 min-w-0 flex-1">
              <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight break-words transition-all duration-200">
                {isPackagesOnly
                  ? `Paket Bundling ${store.store_name}`
                  : currentCategory
                  ? `Katalog ${currentCategory.name}`
                  : `Katalog & Pricelist ${store.store_name}`}
              </h1>
              <div className="flex flex-wrap gap-1 sm:gap-1.5 pt-0.5">
                {STORE_SERVICES_TAGLINE.split(",").map((srv) => (
                  <span
                    key={srv}
                    className="px-1.5 sm:px-2 py-0.5 rounded-full bg-white/15 text-[9.5px] sm:text-[10.5px] font-semibold text-white/95 whitespace-nowrap"
                  >
                    {srv.trim()}
                  </span>
                ))}
              </div>
              {store.address && (
                <p className="text-[11px] sm:text-xs text-white/80 pt-0.5 break-words">
                  {store.address}
                </p>
              )}
            </div>
            <div className="flex gap-2.5 text-center shrink-0">
              {filteredPackages.length > 0 && (
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white/15 backdrop-blur-xs">
                  <p className="text-lg sm:text-xl font-extrabold leading-tight">
                    {filteredPackages.length}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-white/80">Paket</p>
                </div>
              )}
              {!isPackagesOnly && (
                <div className="px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-white/15 backdrop-blur-xs">
                  <p className="text-lg sm:text-xl font-extrabold leading-tight">
                    {filteredProducts.length}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-white/80">Produk</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter Kategori + Search + Toggle View */}
        <div className="bg-white rounded-2xl shadow-card p-2.5 sm:p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/katalog"
              onClick={switchTab("all", "/katalog")}
              className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-200 ease-out active:scale-95 ${
                currentTab === "all"
                  ? "bg-brand text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Semua Pricelist
            </Link>
            {(packages.length > 0 || isPackagesOnly) && (
              <Link
                href="/katalog/paket-bundling"
                onClick={switchTab("paket-bundling", "/katalog/paket-bundling")}
                className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-200 ease-out active:scale-95 ${
                  isPackagesOnly
                    ? "bg-brand text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                Paket Bundling
              </Link>
            )}
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/katalog/${cat.slug}`}
                onClick={switchTab(cat.slug, `/katalog/${cat.slug}`)}
                className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold transition-all duration-200 ease-out active:scale-95 ${
                  currentCategory?.id === cat.id
                    ? "bg-brand text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat.name}
              </Link>
            ))}
            <Link
              href="/katalog/simulasi-rab"
              className="px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold bg-brand-light text-brand-active hover:bg-brand hover:text-white inline-flex items-center gap-1 transition-all duration-200 active:scale-95"
            >
              <Calculator className="w-3 h-3" /> Simulasi RAB
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56 md:w-64">
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  isPackagesOnly
                    ? "Cari paket bundling..."
                    : currentCategory
                    ? `Cari produk ${currentCategory.name}...`
                    : "Cari produk atau paket..."
                }
                className="w-full pl-8 sm:pl-9 pr-3 py-1.5 sm:py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand/25 transition"
              />
            </div>

            {!isPackagesOnly && (
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 sm:p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title="Tampilan Grid Foto"
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-all duration-200 ${
                    viewMode === "grid" ? "bg-white text-brand shadow-sm" : "text-slate-500"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  title="Tampilan Tabel Pricelist"
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center transition-all duration-200 ${
                    viewMode === "table" ? "bg-white text-brand shadow-sm" : "text-slate-500"
                  }`}
                >
                  <List className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Konten Tab Aktif (layar, dengan animasi transisi smooth) */}
        <div key={currentTab} className="space-y-5 sm:space-y-6 catalog-panel-enter no-print">
          {/* CTA Tipis menuju Simulasi RAB */}
          <Link
            href="/katalog/simulasi-rab"
            className="flex items-center justify-between gap-3 p-3 sm:p-3.5 rounded-2xl bg-gradient-to-r from-[#fbecef] to-white shadow-card hover:shadow-md transition duration-200 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-brand text-white flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                  Simulasi RAB Pemasangan CCTV
                </p>
                <p className="text-[10.5px] sm:text-xs text-slate-500 truncate">
                  Hitung estimasi biaya sesuai lokasi, jumlah kamera, kabel & hardisk
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1.5 rounded-xl bg-brand text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 group-hover:bg-brand-dark transition">
              Hitung <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          {/* Section Paket / Bundling (layar) */}
          {(filteredPackages.length > 0 || isPackagesOnly) && (
            <section className="space-y-3 sm:space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                  {isPackagesOnly
                    ? `Semua Paket & Bundling (${filteredPackages.length})`
                    : "Paket & Bundling Spesial"}
                </h2>
                {hasMorePackages && (
                  <Link
                    href="/katalog/paket-bundling"
                    onClick={switchTab("paket-bundling", "/katalog/paket-bundling", true)}
                    className="text-xs sm:text-[13px] font-bold text-brand hover:text-brand-active hover:underline transition shrink-0"
                  >
                    Lihat semua ({filteredPackages.length}) →
                  </Link>
                )}
              </div>

              {visiblePackages.length > 0 ? (
                <div
                  className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 ${
                    isPackagesOnly ? "xl:grid-cols-4" : ""
                  } gap-3 sm:gap-4`}
                >
                  {visiblePackages.map((pkg) => (
                    <PublicPackageCard key={pkg.id} pkg={pkg} store={store} />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl shadow-card p-8 text-center text-xs sm:text-sm text-slate-400">
                  Belum ada paket bundling yang cocok dengan pencarian ini.
                </div>
              )}
            </section>
          )}

          {/* Section Produk & Daftar Harga (layar) */}
          {!isPackagesOnly && (
            <section className="space-y-3 sm:space-y-3.5">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-800">
                {currentCategory ? `Daftar Produk ${currentCategory.name}` : "Daftar Harga Produk"}
              </h2>

              {filteredProducts.length === 0 ? (
                <div className="bg-white rounded-2xl shadow-card p-8 text-center text-xs sm:text-sm text-slate-400">
                  Belum ada produk yang cocok dengan filter ini.
                </div>
              ) : viewMode === "grid" ? (
                <div
                  key="grid"
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3.5 catalog-panel-enter"
                >
                  {filteredProducts.map((p) => (
                    <div
                      key={p.id}
                      className="bg-white rounded-xl sm:rounded-2xl shadow-card border border-slate-100 overflow-hidden flex flex-col justify-between transition duration-200 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div>
                        <div className="relative aspect-square bg-slate-100 flex items-center justify-center overflow-hidden">
                          {p.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.image_url}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageOff className="w-7 h-7 text-slate-300" />
                          )}
                          <span
                            className={`absolute top-2 right-2 px-1.5 py-0.5 rounded-full text-[9px] sm:text-[9.5px] font-extrabold shadow-sm ${
                              p.in_stock
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-600 text-white"
                            }`}
                          >
                            {p.in_stock ? "Tersedia" : "Habis"}
                          </span>
                        </div>

                        <div className="p-2.5 sm:p-3 space-y-0.5 sm:space-y-1">
                          <p className="text-[9px] sm:text-[9.5px] font-bold uppercase tracking-wider text-slate-400 truncate">
                            {p.category_name} · {p.sku}
                          </p>
                          <h3 className="text-[11.5px] sm:text-xs font-bold text-slate-800 line-clamp-2 leading-snug">
                            {p.name}
                          </h3>
                          {p.catalog_description && (
                            <p className="text-[10px] sm:text-[10.5px] text-slate-500 whitespace-pre-line leading-relaxed">
                              {p.catalog_description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-3 pt-0.5 space-y-1.5 sm:space-y-2">
                        <p className="text-xs sm:text-sm font-extrabold text-brand-active leading-tight">
                          {p.hide_price ? (
                            "Hubungi Admin"
                          ) : (
                            <>
                              {fmtMoney(p.selling_price, currency)}{" "}
                              <span className="text-[9.5px] sm:text-[10px] font-medium text-slate-400">
                                / {p.unit}
                              </span>
                            </>
                          )}
                        </p>
                        <a
                          href={productWaUrl(p)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1.5 rounded-lg sm:rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[10.5px] sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 transition no-print"
                        >
                          <MessageCircle className="w-3 h-3" /> Tanya / Pesan
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  key="table"
                  className="bg-white rounded-2xl shadow-card overflow-hidden border border-slate-100 catalog-panel-enter"
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[640px]">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr className="text-[10.5px] sm:text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          <th className="py-2.5 px-3 w-10 text-center">No</th>
                          <th className="py-2.5 px-3 w-28">Kode</th>
                          <th className="py-2.5 px-3">Nama Produk</th>
                          <th className="py-2.5 px-3">Kategori</th>
                          <th className="py-2.5 px-3 text-center">Status</th>
                          <th className="py-2.5 px-3 text-right">Harga</th>
                          <th className="py-2.5 px-3 text-right no-print">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {filteredProducts.map((p, idx) => (
                          <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                            <td className="py-2.5 px-3 text-center text-slate-400">{idx + 1}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                              {p.sku}
                            </td>
                            <td className="py-2.5 px-3">
                              <p className="font-bold text-slate-800">{p.name}</p>
                              {p.catalog_description && (
                                <p className="text-[10.5px] text-slate-500 whitespace-pre-line leading-relaxed">
                                  {p.catalog_description}
                                </p>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-slate-600">
                              {p.category_name}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                                  p.in_stock
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-500"
                                }`}
                              >
                                {p.in_stock ? "Tersedia" : "Habis"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-brand-active whitespace-nowrap">
                              {p.hide_price
                                ? "Hubungi Admin"
                                : `${fmtMoney(p.selling_price, currency)} / ${p.unit}`}
                            </td>
                            <td className="py-2.5 px-3 text-right no-print">
                              <a
                                href={productWaUrl(p)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 transition"
                              >
                                <MessageCircle className="w-3 h-3" /> WA
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Tampilan Cetak A4 Khusus: Paket & Bundling */}
        {filteredPackages.length > 0 && (
          <section className="hidden print:block print-section pt-1">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#963036] flex items-center gap-2">
                <span className="inline-block w-1.5 h-3.5 bg-[#c94c52] rounded-xs" />
                Paket & Bundling Spesial
              </h2>
              <span className="text-[9.5px] font-semibold text-slate-500">
                {filteredPackages.length} Paket
              </span>
            </div>
            <table className="w-full text-left border-collapse text-[10px]">
              <thead>
                <tr className="bg-[#fbecef] text-[#963036] font-bold uppercase text-[9px] tracking-wider">
                  <th className="py-2 px-2 border border-slate-300 w-8 text-center">No</th>
                  <th className="py-2 px-2.5 border border-slate-300 w-[33%]">
                    Nama Paket & Keterangan
                  </th>
                  <th className="py-2 px-2.5 border border-slate-300">Rincian Isi Paket</th>
                  <th className="py-2 px-2.5 border border-slate-300 w-[19%] text-right">
                    Harga Paket
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredPackages.map((pk, idx) => {
                  const hasDiscount =
                    !pk.hide_price &&
                    pk.compare_price > pk.package_price &&
                    pk.package_price > 0;
                  return (
                    <tr
                      key={pk.id}
                      className={`align-top ${idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}`}
                    >
                      <td className="py-2 px-2 border border-slate-300 text-center text-slate-500 font-semibold">
                        {idx + 1}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-300">
                        <p className="text-[8.5px] font-bold uppercase tracking-wide text-[#c94c52]">
                          {pk.category_name}
                          {pk.badge ? ` • ${pk.badge}` : ""}
                        </p>
                        <p className="font-extrabold text-slate-900 leading-snug mt-0.5">
                          {pk.name}
                        </p>
                        {pk.description && (
                          <DescriptionChecklist text={pk.description} variant="print" />
                        )}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-300">
                        {pk.items.length > 0 ? (
                          <ul className="space-y-0.5 text-[9.5px] text-slate-700 leading-snug">
                            {pk.items.map((it) => (
                              <li key={it.id} className="flex gap-1.5">
                                <span className="text-[#c94c52] font-bold">•</span>
                                <span>
                                  <strong>
                                    {formatDays(it.qty)} {it.unit}
                                  </strong>{" "}
                                  {it.item_name}
                                  {it.note ? (
                                    <span className="text-slate-500"> ({it.note})</span>
                                  ) : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-slate-400 italic">-</span>
                        )}
                      </td>
                      <td className="py-2 px-2.5 border border-slate-300 text-right whitespace-nowrap">
                        {pk.hide_price ? (
                          <span className="font-bold text-slate-700">Hubungi Admin</span>
                        ) : (
                          <>
                            {hasDiscount && (
                              <p className="text-[8.5px] text-slate-400 line-through">
                                {fmtMoney(pk.compare_price, currency)}
                              </p>
                            )}
                            <p className="text-[11px] font-extrabold text-[#963036]">
                              {fmtMoney(pk.package_price, currency)}
                            </p>
                            {hasDiscount && (
                              <p className="text-[8.5px] font-semibold text-emerald-700 mt-0.5">
                                Hemat {fmtMoney(pk.compare_price - pk.package_price, currency)}
                              </p>
                            )}
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        )}

        {/* Tampilan Cetak A4 Khusus: Daftar Harga Produk */}
        {!isPackagesOnly && filteredProducts.length > 0 && (
          <section className="hidden print:block print-section pt-2">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#963036] flex items-center gap-2">
                <span className="inline-block w-1.5 h-3.5 bg-[#c94c52] rounded-xs" />
                {currentCategory ? `Daftar Produk ${currentCategory.name}` : "Daftar Harga Produk"}
              </h2>
              <span className="text-[9.5px] font-semibold text-slate-500">
                {filteredProducts.length} Produk
              </span>
            </div>
            <table className="w-full text-left border-collapse text-[10px]">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-bold uppercase text-[9px] tracking-wider">
                  <th className="py-2 px-2 border border-slate-300 w-8 text-center">No</th>
                  <th className="py-2 px-2 border border-slate-300 w-[16%]">Kode</th>
                  <th className="py-2 px-2.5 border border-slate-300">Nama Produk & Deskripsi</th>
                  {!currentCategory && (
                    <th className="py-2 px-2 border border-slate-300 w-[16%]">Kategori</th>
                  )}
                  <th className="py-2 px-2 border border-slate-300 w-[11%] text-center">
                    Status
                  </th>
                  <th className="py-2 px-2.5 border border-slate-300 w-[19%] text-right">
                    Harga
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((p, idx) => (
                  <tr
                    key={p.id}
                    className={`align-top ${idx % 2 === 1 ? "bg-slate-50/70" : "bg-white"}`}
                  >
                    <td className="py-1.5 px-2 border border-slate-300 text-center text-slate-500 font-semibold">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-2 border border-slate-300 font-mono text-[9px] text-slate-600">
                      {p.sku}
                    </td>
                    <td className="py-1.5 px-2.5 border border-slate-300">
                      <p className="font-bold text-slate-900 leading-snug">{p.name}</p>
                      {p.catalog_description && (
                        <p className="text-[8.8px] text-slate-500 whitespace-pre-line leading-relaxed mt-0.5">
                          {p.catalog_description}
                        </p>
                      )}
                    </td>
                    {!currentCategory && (
                      <td className="py-1.5 px-2 border border-slate-300 text-[9px] text-slate-600">
                        {p.category_name}
                      </td>
                    )}
                    <td className="py-1.5 px-2 border border-slate-300 text-center">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded-sm text-[8.5px] font-bold ${
                          p.in_stock
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {p.in_stock ? "Tersedia" : "Habis"}
                      </span>
                    </td>
                    <td className="py-1.5 px-2.5 border border-slate-300 text-right whitespace-nowrap">
                      {p.hide_price ? (
                        <span className="font-semibold text-slate-600">Hubungi Admin</span>
                      ) : (
                        <>
                          <span className="font-extrabold text-[#963036]">
                            {fmtMoney(p.selling_price, currency)}
                          </span>
                          <span className="text-[8.5px] text-slate-500"> / {p.unit}</span>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Footer Khusus Print */}
        <footer className="hidden print:flex items-center justify-between gap-4 pt-3 mt-4 border-t border-slate-300 text-[9px] text-slate-500">
          <div>
            <p className="font-bold text-slate-700">{store.store_name}</p>
            <p className="mt-0.5">{STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-semibold text-slate-700">
              Pemesanan & Konsultasi: WA {store.phone || STORE_WA_NUMBER}
            </p>
            <p className="mt-0.5">Terima kasih atas kepercayaan Anda.</p>
          </div>
        </footer>

        <footer className="text-center text-xs text-slate-400 pt-6 pb-8 border-t border-slate-200 no-print">
          <p className="font-semibold text-slate-500">{store.store_name}</p>
          <p className="mt-0.5 break-words">
            {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
          </p>
        </footer>
      </main>
    </div>
  );
}
