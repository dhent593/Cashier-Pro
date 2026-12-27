"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle, LayoutDashboard, RefreshCcw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Unhandled application error:", error);
  }, [error]);

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#faecee] via-[#f7f5f6] to-[#f1f3f5]">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card border border-red-100 p-8 text-center space-y-5 fade-in">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-red-50 text-red-600 flex items-center justify-center">
          <AlertTriangle className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-slate-800">
            Terjadi Kesalahan Sistem
          </h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            Mohon maaf, halaman gagal dimuat. Silakan coba muat ulang atau kembali ke
            Dashboard.
          </p>
          {error.digest && (
            <p className="text-[11px] font-mono text-slate-400 pt-1">
              Kode Referensi: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-2"
          >
            <RefreshCcw className="w-4 h-4" /> Coba Lagi
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition inline-flex items-center justify-center gap-2"
          >
            <LayoutDashboard className="w-4 h-4" /> Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
