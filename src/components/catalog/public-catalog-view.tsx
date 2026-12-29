"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Copy,
  ImageOff,
  LayoutGrid,
  List,
  MessageCircle,
  Printer,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { fmtMoney, formatDays } from "@/lib/format";
import { STORE_SERVICES_TAGLINE, STORE_WA_INTL } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import { PublicPackageCard } from "@/components/catalog/public-package-card";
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
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");

  const filteredProducts = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return products.filter((p) => {
      if (activeCategory && p.category_id !== activeCategory.id) return false;
      if (!kw) return true;
      return (
        p.name.toLowerCase().includes(kw) ||
        p.sku.toLowerCase().includes(kw) ||
        p.category_name.toLowerCase().includes(kw) ||
        p.catalog_description.toLowerCase().includes(kw)
      );
    });
  }, [products, activeCategory, search]);

  const filteredPackages = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return packages.filter((pk) => {
      if (activeCategory && pk.category_id !== activeCategory.id) return false;
      if (!kw) return true;
      const inItems = pk.items.some((it) => it.item_name.toLowerCase().includes(kw));
      return (
        pk.name.toLowerCase().includes(kw) ||
        pk.description.toLowerCase().includes(kw) ||
        inItems
      );
    });
  }, [packages, activeCategory, search]);

  const isSearching = search.trim().length > 0;
  const visiblePackages =
    packagesOnly || isSearching ? filteredPackages : filteredPackages.slice(0, 3);
  const hasMorePackages =
    !packagesOnly && !isSearching && filteredPackages.length > 3;

  const waPhone = normalizeWaPhone(store.phone) || STORE_WA_INTL;
  const storeWaUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(
    `Halo *${store.store_name}*, saya ingin bertanya tentang ${
      packagesOnly
        ? "paket bundling"
        : `katalog & pricelist${activeCategory ? ` ${activeCategory.name}` : ""}`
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

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link pricelist disalin!");
    } catch {
      toast.error("Gagal menyalin link.");
    }
  };

  return (
    <div className="min-h-screen w-full bg-surface text-slate-800">
      {/* Header Publik Branded IN-TECH (fixed agar tidak ikut ter-scroll) */}
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 fixed top-0 left-0 right-0 z-40 shadow-xs no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Link href="/katalog" className="flex items-center gap-3 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-10 sm:h-11 w-auto object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-slate-800 truncate">
                {packagesOnly
                  ? "Paket Bundling"
                  : activeCategory
                  ? `Katalog ${activeCategory.name}`
                  : "Pricelist & Katalog"}
              </p>
              <p className="text-[9.5px] sm:text-[10px] font-semibold text-slate-500 truncate max-w-md">
                {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
              </p>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Copy className="w-3.5 h-3.5" /> Salin Link
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-brand-light hover:bg-brand text-brand-active hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <Printer className="w-3.5 h-3.5" /> Cetak Pricelist
            </button>
            <a
              href={storeWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <MessageCircle className="w-3.5 h-3.5" /> Hubungi WA
            </a>
          </div>
        </div>
      </header>

      {/* Main Content (printable area A4) */}
      <main
        id="receipt-print-area"
        className="invoice-paper-a4 max-w-7xl mx-auto px-4 sm:px-6 pt-[124px] sm:pt-[86px] pb-6 print:pt-0 space-y-6"
      >
        {/* Kop Khusus Print */}
        <div className="hidden print:flex items-start justify-between pb-4 border-b-2 border-slate-800">
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-12 w-auto object-contain mb-1"
            />
            <p className="text-[10px] font-bold text-slate-600">{STORE_SERVICES_TAGLINE}</p>
            {store.address && <p className="text-xs text-slate-500">{store.address}</p>}
            {store.phone && <p className="text-xs text-slate-500">WA/Telp: {store.phone}</p>}
          </div>
          <div className="text-right">
            <h1 className="text-lg font-extrabold text-brand-active uppercase">
              {packagesOnly
                ? "PAKET & BUNDLING"
                : activeCategory
                ? `PRICELIST ${activeCategory.name}`
                : "DAFTAR HARGA & PAKET"}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Harga dapat berubah sewaktu-waktu tanpa pemberitahuan.
            </p>
          </div>
        </div>

        {/* Hero Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-[#c94c52] to-[#963036] text-white p-5 sm:p-8 shadow-sidebar overflow-hidden no-print">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-2 min-w-0 flex-1">
              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight break-words">
                {packagesOnly
                  ? `Paket Bundling ${store.store_name}`
                  : activeCategory
                  ? `Katalog ${activeCategory.name}`
                  : `Katalog & Pricelist ${store.store_name}`}
              </h1>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {STORE_SERVICES_TAGLINE.split(",").map((srv) => (
                  <span
                    key={srv}
                    className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] sm:text-[11px] font-semibold text-white/95 whitespace-nowrap"
                  >
                    {srv.trim()}
                  </span>
                ))}
              </div>
              {store.address && (
                <p className="text-xs text-white/80 pt-0.5 break-words">{store.address}</p>
              )}
            </div>
            <div className="flex gap-3 text-center shrink-0">
              {filteredPackages.length > 0 && (
                <div className="px-4 py-3 rounded-2xl bg-white/15 backdrop-blur-xs">
                  <p className="text-xl font-extrabold">{filteredPackages.length}</p>
                  <p className="text-[11px] text-white/80">Paket</p>
                </div>
              )}
              {!packagesOnly && (
                <div className="px-4 py-3 rounded-2xl bg-white/15 backdrop-blur-xs">
                  <p className="text-xl font-extrabold">{filteredProducts.length}</p>
                  <p className="text-[11px] text-white/80">Produk</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Filter Kategori + Search + Toggle View */}
        <div className="bg-white rounded-2xl shadow-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 no-print">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/katalog"
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                !activeCategory && !packagesOnly
                  ? "bg-brand text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Semua Pricelist
            </Link>
            {(packages.length > 0 || packagesOnly) && (
              <Link
                href="/katalog/paket-bundling"
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  packagesOnly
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
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition ${
                  !packagesOnly && activeCategory?.id === cat.id
                    ? "bg-brand text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={packagesOnly ? "Cari paket bundling..." : "Cari produk atau paket..."}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            {!packagesOnly && (
              <div className="inline-flex rounded-xl bg-slate-100 p-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  title="Tampilan Grid Foto"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                    viewMode === "grid" ? "bg-white text-brand shadow-sm" : "text-slate-500"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  title="Tampilan Tabel Pricelist"
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
                    viewMode === "table" ? "bg-white text-brand shadow-sm" : "text-slate-500"
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Section Paket / Bundling */}
        {(filteredPackages.length > 0 || packagesOnly) && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
                {packagesOnly
                  ? `Semua Paket & Bundling (${filteredPackages.length})`
                  : "Paket & Bundling Spesial"}
              </h2>
              {hasMorePackages && (
                <Link
                  href="/katalog/paket-bundling"
                  className="text-xs sm:text-sm font-bold text-brand hover:text-brand-active hover:underline transition shrink-0 no-print"
                >
                  Lihat semua ({filteredPackages.length}) →
                </Link>
              )}
            </div>

            {visiblePackages.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {visiblePackages.map((pkg) => (
                  <PublicPackageCard key={pkg.id} pkg={pkg} store={store} />
                ))}
              </div>
            ) : (
              <div className="bg-white rounded-2xl shadow-card p-10 text-center text-sm text-slate-400">
                Belum ada paket bundling yang cocok dengan pencarian ini.
              </div>
            )}
          </section>
        )}

        {/* Section Produk & Daftar Harga */}
        {!packagesOnly && (
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-extrabold text-slate-800">
            {activeCategory ? `Daftar Produk ${activeCategory.name}` : "Daftar Harga Produk"}
          </h2>

          {filteredProducts.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-card p-10 text-center text-sm text-slate-400">
              Belum ada produk yang cocok dengan filter ini.
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {filteredProducts.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-2xl shadow-card border border-slate-100 overflow-hidden flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-md"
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
                        <ImageOff className="w-8 h-8 text-slate-300" />
                      )}
                      <span
                        className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-extrabold shadow-sm ${
                          p.in_stock
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-600 text-white"
                        }`}
                      >
                        {p.in_stock ? "Tersedia" : "Habis"}
                      </span>
                    </div>

                    <div className="p-3.5 space-y-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {p.category_name} · {p.sku}
                      </p>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 leading-snug">
                        {p.name}
                      </h3>
                      {p.catalog_description && (
                        <p className="text-[11px] text-slate-500 whitespace-pre-line leading-relaxed">
                          {p.catalog_description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 pt-1 space-y-2.5">
                    <p className="text-sm sm:text-base font-extrabold text-brand-active">
                      {p.hide_price ? (
                        "Hubungi Admin"
                      ) : (
                        <>
                          {fmtMoney(p.selling_price, currency)}{" "}
                          <span className="text-[10.5px] font-medium text-slate-400">
                            / {p.unit}
                          </span>
                        </>
                      )}
                    </p>
                    <a
                      href={productWaUrl(p)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition no-print"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Tanya / Pesan
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl shadow-card overflow-hidden border border-slate-100">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-3 w-10 text-center">No</th>
                      <th className="py-3 px-3 w-28">Kode</th>
                      <th className="py-3 px-3">Nama Produk</th>
                      <th className="py-3 px-3">Kategori</th>
                      <th className="py-3 px-3 text-center">Status</th>
                      <th className="py-3 px-3 text-right">Harga</th>
                      <th className="py-3 px-3 text-right no-print">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                    {filteredProducts.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 text-center text-slate-400">{idx + 1}</td>
                        <td className="py-3 px-3 font-mono text-xs text-slate-500">
                          {p.sku}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-bold text-slate-800">{p.name}</p>
                          {p.catalog_description && (
                            <p className="text-[11px] text-slate-500 whitespace-pre-line leading-relaxed">
                              {p.catalog_description}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          {p.category_name}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              p.in_stock
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {p.in_stock ? "Tersedia" : "Habis"}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right font-extrabold text-brand-active whitespace-nowrap">
                          {p.hide_price
                            ? "Hubungi Admin"
                            : `${fmtMoney(p.selling_price, currency)} / ${p.unit}`}
                        </td>
                        <td className="py-3 px-3 text-right no-print">
                          <a
                            href={productWaUrl(p)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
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

        {/* Tabel Ringkasan Paket untuk Print A4 */}
        {filteredPackages.length > 0 && (
          <div className="hidden print:block pt-4">
            <h3 className="text-sm font-extrabold text-slate-800 mb-2">
              Rincian Paket & Bundling
            </h3>
            <table className="w-full text-left border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100 font-bold">
                  <th className="py-2 px-2.5 border border-slate-300">Paket</th>
                  <th className="py-2 px-2.5 border border-slate-300">Rincian Isi</th>
                  <th className="py-2 px-2.5 border border-slate-300 text-right">Harga</th>
                </tr>
              </thead>
              <tbody>
                {filteredPackages.map((pk) => (
                  <tr key={pk.id} className="align-top">
                    <td className="py-2 px-2.5 border border-slate-300 font-bold">
                      {pk.name}
                    </td>
                    <td className="py-2 px-2.5 border border-slate-300">
                      {pk.items
                        .map((it) => `${formatDays(it.qty)} ${it.unit} ${it.item_name}`)
                        .join(", ")}
                    </td>
                    <td className="py-2 px-2.5 border border-slate-300 text-right font-bold">
                      {pk.hide_price ? "Hubungi Admin" : fmtMoney(pk.package_price, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <footer className="text-center text-xs text-slate-400 pt-6 pb-8 border-t border-slate-200">
          <p className="font-semibold text-slate-500">{store.store_name}</p>
          <p className="mt-0.5 break-words">
            {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
          </p>
        </footer>
      </main>
    </div>
  );
}
