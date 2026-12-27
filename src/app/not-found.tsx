import Link from "next/link";
import type { Metadata } from "next";
import { FileQuestion, LayoutDashboard, ShoppingCart } from "lucide-react";

export const metadata: Metadata = { title: "Halaman Tidak Ditemukan" };

export default function NotFound() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#faecee] via-[#f7f5f6] to-[#f1f3f5]">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-card border border-white/80 overflow-hidden text-center fade-in">
        <div className="bg-gradient-to-r from-[#c94c52] to-[#b33d43] px-8 py-6 text-white flex flex-col items-center gap-3 relative overflow-hidden">
          <div className="absolute -top-8 -right-8 w-28 h-28 rounded-full bg-white/10" />
          <div className="absolute -bottom-10 -left-8 w-24 h-24 rounded-full bg-white/10" />
          <div className="relative z-10 bg-white rounded-2xl px-4 py-2 shadow-sm inline-flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-in-tech.png"
              alt="IN-TECH Innovation & Technology"
              className="h-10 w-auto object-contain"
            />
          </div>
          <p className="relative z-10 text-xs text-white/90 font-medium">
            CashierPro — Sistem Kasir & Inventory
          </p>
        </div>

        <div className="p-8 space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-light text-brand flex items-center justify-center">
            <FileQuestion className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <p className="text-4xl font-extrabold text-brand-active tracking-tight">404</p>
            <h1 className="text-lg font-bold text-slate-800">
              Halaman Tidak Ditemukan
            </h1>
            <p className="text-sm text-slate-500 max-w-sm mx-auto leading-relaxed">
              Alamat URL yang Anda buka tidak tersedia, sudah dipindahkan, atau data yang
              diminta tidak ditemukan.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Link
              href="/"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-2"
            >
              <LayoutDashboard className="w-4 h-4" /> Kembali ke Dashboard
            </Link>
            <Link
              href="/pos"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition inline-flex items-center justify-center gap-2"
            >
              <ShoppingCart className="w-4 h-4" /> Buka Kasir (POS)
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
