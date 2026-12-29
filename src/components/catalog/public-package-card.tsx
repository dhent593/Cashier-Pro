"use client";

import Link from "next/link";
import { Check, ExternalLink, MessageCircle, Package } from "lucide-react";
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
    <div className="bg-white rounded-3xl shadow-card border border-slate-100 overflow-hidden flex flex-col justify-between transition hover:-translate-y-0.5 hover:shadow-lg">
      <div>
        {/* Image / Banner */}
        <div className="relative h-44 bg-gradient-to-br from-[#c94c52] to-[#963036] flex items-center justify-center overflow-hidden">
          {pkg.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pkg.image_url}
              alt={pkg.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="text-center text-white/90 px-4">
              <Package className="w-10 h-10 mx-auto mb-1.5 opacity-90" />
              <p className="text-xs font-bold uppercase tracking-wider opacity-85">
                {pkg.category_name}
              </p>
            </div>
          )}

          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            {pkg.badge && (
              <span className="px-2.5 py-1 rounded-full bg-white text-brand-active text-[10.5px] font-extrabold shadow-sm">
                {pkg.badge}
              </span>
            )}
            {savings > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10.5px] font-extrabold shadow-sm">
                Hemat {fmtMoney(savings, currency)}
              </span>
            )}
          </div>
        </div>

        <div className="p-5 space-y-3">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-wider text-brand">
              {pkg.category_name}
            </p>
            <h3 className="text-base font-extrabold text-slate-900 mt-0.5 leading-snug">
              {pkg.name}
            </h3>
            {pkg.description && (
              <p className="text-xs text-slate-500 mt-1 leading-relaxed whitespace-pre-line">
                {pkg.description}
              </p>
            )}
          </div>

          {/* Harga */}
          <div className="p-3.5 rounded-2xl bg-brand-light">
            {pkg.hide_price ? (
              <p className="text-base font-extrabold text-brand-active">Hubungi Admin</p>
            ) : (
              <div>
                {savings > 0 && (
                  <p className="text-xs text-slate-500 line-through font-medium">
                    {fmtMoney(pkg.compare_price, currency)}
                  </p>
                )}
                <p className="text-2xl font-extrabold text-brand-active tracking-tight">
                  {fmtMoney(pkg.package_price, currency)}
                </p>
              </div>
            )}
          </div>

          {/* Checklist Isi Paket */}
          {pkg.items.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                Isi Paket ({pkg.items.length} item):
              </p>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {pkg.items.map((it) => (
                  <li key={it.id} className="flex items-start gap-2">
                    <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                    <span className="leading-snug">
                      <strong>
                        {formatDays(it.qty)} {it.unit}
                      </strong>{" "}
                      {it.item_name}
                      {it.note && (
                        <span className="text-[11px] text-slate-400 block">{it.note}</span>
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
      <div className="p-5 pt-0 flex items-center gap-2 no-print">
        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
        >
          <MessageCircle className="w-4 h-4" /> Pesan via WA
        </a>
        <Link
          href={`/katalog/paket/${pkg.slug}`}
          className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1 transition"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Detail
        </Link>
      </div>
    </div>
  );
}
