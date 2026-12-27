import Link from "next/link";
import { ArrowLeft, FileQuestion, LayoutDashboard } from "lucide-react";

export default function DashboardNotFound() {
  return (
    <div className="w-full min-h-[65vh] flex items-center justify-center p-4 fade-in">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card border border-slate-100 p-8 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-brand-light text-brand flex items-center justify-center">
          <FileQuestion className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <p className="text-3xl font-extrabold text-brand-active tracking-tight">404</p>
          <h2 className="text-lg font-bold text-slate-800">
            Data atau Halaman Tidak Ditemukan
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
            Pastikan alamat URL benar dan data (nota, penawaran, PO, atau slip gaji) masih
            tersedia serta berada di cabang yang dapat Anda akses.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs sm:text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-2"
          >
            <LayoutDashboard className="w-4 h-4" /> Dashboard
          </Link>
          <Link
            href="/sales"
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-semibold transition inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" /> Riwayat Penjualan
          </Link>
        </div>
      </div>
    </div>
  );
}
