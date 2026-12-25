"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, Lock, Mail, Store } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ configured }: { configured: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const errParam = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configured) {
      toast.error("Supabase belum dikonfigurasi pada file .env.local");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        toast.error("Email atau password salah.");
        setLoading(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, is_active")
        .eq("id", data.user.id)
        .maybeSingle();

      if (!profile || !profile.is_active) {
        await supabase.auth.signOut();
        toast.error("Akun Anda tidak aktif atau belum memiliki profil. Hubungi Owner/Admin.");
        setLoading(false);
        return;
      }

      toast.success(`Selamat datang, ${profile.full_name}!`);
      router.replace(nextPath.startsWith("/") ? nextPath : "/");
    } catch {
      toast.error("Terjadi gangguan saat login. Coba lagi.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#e7f0f8] via-[#f3f6fa] to-[#edf2f7]">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-card overflow-hidden border border-white/80 fade-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#5b8fb9] to-[#4a7da6] px-8 py-7 text-white text-center relative overflow-hidden">
          <div className="absolute -top-8 -right-8 w-28 h-28 rounded-full bg-white/10" />
          <div className="absolute -bottom-10 -left-8 w-24 h-24 rounded-full bg-white/10" />
          <div className="relative z-10 flex items-center justify-center gap-3 mb-2">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Store className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight">CashierPro</h1>
          </div>
          <p className="text-xs text-white/85 font-medium">
            Sistem Kasir (POS) & Inventory Multi-Cabang
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4">
          {!configured && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold mb-0.5">Setup Lokal Diperlukan</p>
                <p>
                  Salin <code className="font-mono font-semibold">.env.example</code> menjadi{" "}
                  <code className="font-mono font-semibold">.env.local</code>, isi URL & key
                  Supabase Anda, lalu jalankan file SQL di folder{" "}
                  <code className="font-mono font-semibold">supabase/migrations/</code>.
                </p>
              </div>
            </div>
          )}

          {errParam === "inactive" && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              Akun Anda sedang dinonaktifkan atau belum memiliki profil. Silakan hubungi
              Owner/Admin.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@tokoanda.com"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/30 focus:border-brand transition"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !configured}
            className="w-full py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white font-semibold text-sm shadow-md shadow-brand/25 transition active:scale-[0.99] disabled:opacity-60"
          >
            {loading ? "Memverifikasi..." : "Masuk ke CashierPro"}
          </button>

          <p className="text-[11px] text-center text-slate-400 pt-1">
            Pendaftaran publik dinonaktifkan. Akun karyawan dibuat oleh Owner / Admin.
          </p>
        </form>
      </div>
    </div>
  );
}
