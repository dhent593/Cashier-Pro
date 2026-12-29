"use client";

import Link from "next/link";
import { Check, ExternalLink, MessageCircle, Package } from "lucide-react";
import { DescriptionChecklist } from "@/components/catalog/description-checklist";
import { fmtMoney, formatDays } from "@/lib/format";
import { STORE_WA_INTL } from "@/lib/branding";
import { normalizeWaPhone } from "@/lib/receipt";
import type { PublicPackage, PublicStoreInfo } from "@/lib/catalog";

interface PublicPackageCardProps {
  pkg: PublicPackage;
  store: PublicStoreInfo;
}

export function PublicPackageCard({ pkg, store }: PublicPackageCardProps) {
  const currency = store.currency;
  const savings =
    !pkg.hide_price && pkg.compare_price > pkg.package_price && pkg.package_price > 0
      ? pkg.compare_price - pkg.package_price
      : 0;

  const waPhone = normalizeWaPhone(store.phone) || STORE_WA_INTL;
  const waMsg = encodeURIComponent(
    `Halo *${store.store_name}*, saya tertarik dengan paket *${pkg.name}*${
      pkg.hide_price ? "" : ` (${fmtMoney(pkg.package_price, currency)})`
    }. Mohon info ketersediaan dan jadwal pemasangannya.`
  );
  const waUrl = `https://wa.me/${waPhone}?text=${waMsg}`;

  return (
    <div className="bg-white rounded-2xl shadow-card border border-slate-100 overflow-hidden flex flex-col justify-between transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div>
        {/* Image / Banner */}
        <div className="relative h-32 sm:h-36 lg:h-40 bg-gradient-to-br from-[#c94c52] to-[#963036] flex items-center justify-center overflow-hidden">
          {pkg.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pkg.image_url}
              alt={pkg.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-white/90 px-3">
              <Package className="w-8 h-8 mx-auto mb-1 opacity-90" />
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                {pkg.category_name}
              </p>
            </div>
          )}

          <div className="absolute top-2 left-2 flex flex-wrap gap-1">
            {pkg.badge && (
              <span className="px-2 py-0.5 rounded-full bg-white text-brand-active text-[9.5px] sm:text-[10px] font-extrabold shadow-sm">
                {pkg.badge}
              </span>
            )}
            {savings > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] sm:text-[10px] font-extrabold shadow-sm">
                Hemat {fmtMoney(savings, currency)}
              </span>
            )}
          </div>
        </div>

        <div className="p-3 sm:p-3.5 space-y-2">
          <div>
            <p className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-brand">
              {pkg.category_name}
            </p>
            <h3 className="text-[13px] sm:text-sm font-extrabold text-slate-900 mt-0.5 leading-snug">
              {pkg.name}
            </h3>
            {pkg.description && (
              <DescriptionChecklist
                text={pkg.description}
                variant="compact"
                className="mt-1"
              />
            )}
          </div>

          {/* Harga */}
          <div className="px-3 py-2 rounded-xl bg-brand-light">
            {pkg.hide_price ? (
              <p className="text-sm sm:text-base font-extrabold text-brand-active">
                Hubungi Admin
              </p>
            ) : (
              <div>
                {savings > 0 && (
                  <p className="text-[11px] text-slate-500 line-through font-medium leading-tight">
                    {fmtMoney(pkg.compare_price, currency)}
                  </p>
                )}
                <p className="text-lg sm:text-xl font-extrabold text-brand-active tracking-tight leading-tight">
                  {fmtMoney(pkg.package_price, currency)}
                </p>
              </div>
            )}
          </div>

          {/* Checklist Isi Paket */}
          {pkg.items.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <p className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Isi Paket ({pkg.items.length} item):
              </p>
              <ul className="space-y-1 text-[11px] sm:text-[11.5px] text-slate-700">
                {pkg.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                    <span className="leading-snug">
                      <strong>
                        {formatDays(it.qty)} {it.unit}
                      </strong>{" "}
                      {it.item_name}
                      {it.note && (
                        <span className="text-[10.5px] text-slate-400 block">{it.note}</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="p-3 sm:p-3.5 pt-0 flex items-center gap-1.5 no-print">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
        >
          <MessageCircle className="w-3.5 h-3.5" /> Pesan via WA
        </a>
        <Link
          href={`/katalog/paket/${pkg.slug}`}
          className="py-2 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] sm:text-xs font-bold inline-flex items-center justify-center gap-1 transition"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Detail
        </Link>
      </div>
    </div>
  );
}
