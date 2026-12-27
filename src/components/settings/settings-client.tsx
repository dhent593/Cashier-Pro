"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { invalidateAppMetaAction } from "@/app/actions/auth";
import { DatabaseManager } from "@/components/settings/database-manager";
import type { CurrencySymbol, PaperSize, Profile, StoreSettings } from "@/types/database";

interface SettingsClientProps {
  profile: Profile;
  settings: StoreSettings;
}

export function SettingsClient({ profile, settings }: SettingsClientProps) {
  const router = useRouter();
  const canEditStore = ["owner", "admin"].includes(profile.role);
  const isOwner = profile.role === "owner";

  const [storeForm, setStoreForm] = useState({
    store_name: settings.store_name,
    currency: settings.currency,
    default_tax_rate: String(settings.default_tax_rate),
    default_paper_size: settings.default_paper_size,
    receipt_footer: settings.receipt_footer,
    bank_info: settings.bank_info ?? "",
  });
  const [savingStore, setSavingStore] = useState(false);

  const [profileForm, setProfileForm] = useState({
    full_name: profile.full_name,
    phone: profile.phone,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [savingPass, setSavingPass] = useState(false);

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStore(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("store_settings")
      .update({
        store_name: storeForm.store_name.trim(),
        currency: storeForm.currency as CurrencySymbol,
        default_tax_rate: Math.min(100, Math.max(0, Number(storeForm.default_tax_rate) || 0)),
        default_paper_size: storeForm.default_paper_size as PaperSize,
        receipt_footer: storeForm.receipt_footer.trim(),
        bank_info: storeForm.bank_info.trim(),
      })
      .eq("id", 1);

    if (error) toast.error(error.message);
    else {
      await invalidateAppMetaAction();
      toast.success("Pengaturan toko disimpan!");
      router.refresh();
    }
    setSavingStore(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: profileForm.full_name.trim(),
        phone: profileForm.phone.trim(),
      })
      .eq("id", profile.id);

    if (error) toast.error(error.message);
    else {
      await invalidateAppMetaAction();
      toast.success("Profil akun diperbarui!");
      router.refresh();
    }
    setSavingProfile(false);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.warning("Password minimal 6 karakter.");
      return;
    }
    setSavingPass(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) toast.error(error.message);
    else {
      toast.success("Password berhasil diganti!");
      setNewPassword("");
    }
    setSavingPass(false);
  };

  return (
    <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-5 items-start fade-in">
      <div className={`${isOwner ? "xl:col-span-6" : "xl:col-span-8"} space-y-5`}>
      {canEditStore && (
        <form
          onSubmit={handleSaveStore}
          className="bg-white rounded-2xl shadow-card p-6 space-y-4"
        >
          <h3 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">
            Pengaturan Toko & Nota Thermal
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nama Toko
              </label>
              <input
                type="text"
                required
                value={storeForm.store_name}
                onChange={(e) => setStoreForm({ ...storeForm, store_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Mata Uang
              </label>
              <select
                value={storeForm.currency}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, currency: e.target.value as CurrencySymbol })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="Rp">Rp (Rupiah Indonesia)</option>
                <option value="₹">₹ (Indian Rupee)</option>
                <option value="$">$ (US Dollar)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Tarif Pajak Default (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={storeForm.default_tax_rate}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, default_tax_rate: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Ukuran Kertas Thermal Default
              </label>
              <select
                value={storeForm.default_paper_size}
                onChange={(e) =>
                  setStoreForm({
                    ...storeForm,
                    default_paper_size: e.target.value as PaperSize,
                  })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
              >
                <option value="58mm">Thermal 58mm</option>
                <option value="80mm">Thermal 80mm</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Info Rekening Bank (untuk Surat Invoice Tempo & Pengingat WA)
              </label>
              <textarea
                rows={2}
                placeholder="Contoh: BCA 1234567890 a.n. Nama Toko"
                value={storeForm.bank_info}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, bank_info: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Footer Nota Thermal / Surat
              </label>
              <textarea
                rows={2}
                value={storeForm.receipt_footer}
                onChange={(e) =>
                  setStoreForm({ ...storeForm, receipt_footer: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingStore}
            className="px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
          >
            {savingStore ? "Menyimpan..." : "Simpan Pengaturan Toko"}
          </button>
        </form>
      )}

      {/* Profil Akun Sendiri */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-2xl shadow-card p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">
          Profil Saya
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Nama Tampilan
            </label>
            <input
              type="text"
              required
              value={profileForm.full_name}
              onChange={(e) =>
                setProfileForm({ ...profileForm, full_name: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              No. HP
            </label>
            <input
              type="text"
              value={profileForm.phone}
              onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingProfile}
          className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition disabled:opacity-60"
        >
          {savingProfile ? "Menyimpan..." : "Simpan Profil"}
        </button>
      </form>

      {/* Ganti Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white rounded-2xl shadow-card p-6 space-y-4"
      >
        <h3 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3">
          Ubah Password
        </h3>
        <div className="max-w-sm">
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Password Baru
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 6 karakter"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={savingPass}
          className="px-6 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold transition disabled:opacity-60"
        >
          {savingPass ? "Mengubah..." : "Ganti Password"}
        </button>
      </form>
      </div>

      {/* Panel Backup, Hapus Data Periode & Reset Database (Khusus Owner) */}
      {isOwner && (
        <div className="xl:col-span-6">
          <DatabaseManager />
        </div>
      )}
    </div>
  );
}
