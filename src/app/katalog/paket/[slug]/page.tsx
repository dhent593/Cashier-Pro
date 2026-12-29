import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, MessageCircle, Package } from "lucide-react";
import { getPublicCatalogData } from "@/lib/catalog";
import { DescriptionChecklist } from "@/components/catalog/description-checklist";
import { fmtMoney, formatDays } from "@/lib/format";
import { STORE_SERVICES_TAGLINE, STORE_WA_INTL } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { store, packages } = await getPublicCatalogData();
  const pkg = packages.find((p) => p.slug === slug);
  if (!pkg) return { title: "Paket Tidak Ditemukan" };
  const priceText = pkg.hide_price ? "" : ` (${fmtMoney(pkg.package_price, store.currency)})`;
  return {
    title: `${pkg.name} — ${store.store_name}`,
    description: pkg.description || `Detail rincian ${pkg.name}${priceText} dari ${store.store_name}.`,
    openGraph: {
      title: `${pkg.name}${priceText}`,
      description: pkg.description || `Paket spesial dari ${store.store_name}`,
      images: [pkg.image_url || "/logo-in-tech.png"],
    },
  };
}

export default async function PublicPackageDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { store, packages } = await getPublicCatalogData();
  const pkg = packages.find((p) => p.slug === slug);

  if (!pkg) notFound();

  const currency = store.currency;
  const savings =
    !pkg.hide_price && pkg.compare_price > pkg.package_price && pkg.package_price > 0
      ? pkg.compare_price - pkg.package_price
      : 0;

  const waPhone = normalizeWaPhone(store.phone) || STORE_WA_INTL;
  const waMsg = encodeURIComponent(
    `Halo *${store.store_name}*, saya ingin memesan paket *${pkg.name}*${
      pkg.hide_price ? "" : ` (${fmtMoney(pkg.package_price, currency)})`
    }.\n\nIsi paket:\n${pkg.items
      .map((it) => `- ${formatDays(it.qty)} ${it.unit} ${it.item_name}`)
      .join("\n")}\n\nMohon info jadwal & ketersediaannya.`
  );
  const waUrl = `https://wa.me/${waPhone}?text=${waMsg}`;

  return (
    <div className="min-h-screen w-full bg-surface text-slate-800">
      <header className="bg-white/95 backdrop-blur-md border-b border-slate-200/80 fixed top-0 left-0 right-0 z-40 shadow-xs no-print">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <Link href="/katalog" className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt={store.store_name}
              className="h-9 sm:h-10 w-auto object-contain shrink-0"
            />
          </Link>
          <Link
            href="/katalog"
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Semua Pricelist
          </Link>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-[76px] sm:pt-24 pb-8">
        <div className="bg-white rounded-3xl shadow-card border border-slate-100 overflow-hidden">
          {/* Hero / Photo */}
          <div className="relative h-56 sm:h-72 bg-gradient-to-br from-[#c94c52] to-[#963036] flex items-center justify-center overflow-hidden">
            {pkg.image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pkg.image_url}
                alt={pkg.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center text-white/90 px-4">
                <Package className="w-16 h-16 mx-auto mb-2 opacity-90" />
                <p className="text-sm font-bold uppercase tracking-wider opacity-85">
                  {pkg.category_name}
                </p>
              </div>
            )}

            <div className="absolute top-4 left-4 flex flex-wrap gap-2">
              {pkg.badge && (
                <span className="px-3 py-1 rounded-full bg-white text-brand-active text-xs font-extrabold shadow-sm">
                  {pkg.badge}
                </span>
              )}
              {savings > 0 && (
                <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold shadow-sm">
                  Hemat {fmtMoney(savings, currency)}
                </span>
              )}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-brand">
                  {pkg.category_name}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {pkg.name}
                </h1>
                {pkg.description && (
                  <DescriptionChecklist
                    text={pkg.description}
                    variant="detail"
                    className="pt-0.5"
                  />
                )}
              </div>

              <div className="p-4 rounded-2xl bg-brand-light shrink-0 sm:min-w-[220px]">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-brand-active block">
                  Harga Paket
                </span>
                {pkg.hide_price ? (
                  <p className="text-xl font-extrabold text-brand-active mt-0.5">
                    Hubungi Admin
                  </p>
                ) : (
                  <div>
                    {savings > 0 && (
                      <p className="text-xs text-slate-500 line-through font-medium mt-0.5">
                        {fmtMoney(pkg.compare_price, currency)}
                      </p>
                    )}
                    <p className="text-2xl sm:text-3xl font-extrabold text-brand-active tracking-tight">
                      {fmtMoney(pkg.package_price, currency)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Daftar Lengkap Isi Paket */}
            <div className="space-y-3 pt-4 border-t border-slate-100">
              <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
                Rincian Lengkap Isi Paket ({pkg.items.length} Item)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pkg.items.map((it) => (
                  <div
                    key={it.id}
                    className="p-3.5 rounded-2xl bg-slate-50 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-800">
                        {formatDays(it.qty)} {it.unit} — {it.item_name}
                      </p>
                      {it.note && (
                        <p className="text-xs text-slate-500 mt-0.5">{it.note}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CTA */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition"
              >
                <MessageCircle className="w-5 h-5" /> Pesan Paket Ini via WhatsApp
              </a>
              <Link
                href="/katalog"
                className="py-3.5 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold inline-flex items-center justify-center transition"
              >
                Lihat Pricelist Lainnya
              </Link>
            </div>
          </div>
        </div>

        <footer className="text-center text-xs text-slate-400 pt-8 pb-4">
          <p className="font-semibold text-slate-500">{store.store_name}</p>
          <p className="mt-0.5 break-words">
            {STORE_SERVICES_TAGLINE.replace(/,/g, ", ")}
          </p>
        </footer>
      </main>
    </div>
  );
}
