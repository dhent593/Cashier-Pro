"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, MapPin, Pencil, Phone, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { invalidateAppMetaAction } from "@/app/actions/auth";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Branch, UserRole } from "@/types/database";

interface BranchesClientProps {
  initialBranches: Branch[];
  role: UserRole;
}

const EMPTY_FORM = {
  code: "",
  name: "",
  address: "",
  phone: "",
  invoice_prefix: "",
  is_active: true,
};

export function BranchesClient({ initialBranches, role }: BranchesClientProps) {
  const router = useRouter();
  const canEdit = role === "owner";

  const [branches, setBranches] = useState<Branch[]>(initialBranches);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      code: `CAB-${String(branches.length + 1).padStart(2, "0")}`,
      invoice_prefix: `CB${branches.length + 1}`,
    });
    setModalOpen(true);
  };

  const openEdit = (b: Branch) => {
    setEditing(b);
    setForm({
      code: b.code,
      name: b.name,
      address: b.address,
      phone: b.phone,
      invoice_prefix: b.invoice_prefix,
      is_active: b.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();

    const payload = {
      code: form.code.trim().toUpperCase(),
      name: form.name.trim(),
      address: form.address.trim(),
      phone: form.phone.trim(),
      invoice_prefix: form.invoice_prefix.trim().toUpperCase(),
      is_active: form.is_active,
    };

    if (editing) {
      const { data, error } = await supabase
        .from("branches")
        .update(payload)
        .eq("id", editing.id)
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
      } else {
        setBranches((prev) => prev.map((b) => (b.id === editing.id ? (data as Branch) : b)));
        await invalidateAppMetaAction();
        toast.success("Cabang berhasil diperbarui");
        setModalOpen(false);
        router.refresh();
      }
    } else {
      const { data, error } = await supabase
        .from("branches")
        .insert(payload)
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
      } else {
        setBranches((prev) => [...prev, data as Branch]);
        await invalidateAppMetaAction();
        toast.success("Cabang baru berhasil ditambahkan");
        setModalOpen(false);
        router.refresh();
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase.from("branches").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("Tidak dapat menghapus cabang yang sudah memiliki transaksi.");
    } else {
      setBranches((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      await invalidateAppMetaAction();
      toast.success("Cabang dihapus");
      router.refresh();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="bg-white rounded-2xl shadow-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800">Daftar Cabang Toko</h3>
          <p className="text-xs text-slate-400">
            Setiap cabang memiliki stok produk, prefix nomor nota, dan transaksi terpisah.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> Tambah Cabang
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {branches.map((b) => (
          <div key={b.id} className="bg-white rounded-2xl shadow-card p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-bold text-brand">{b.code}</p>
                    <h4 className="font-bold text-sm text-slate-800 truncate">{b.name}</h4>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                    b.is_active
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {b.is_active ? "Aktif" : "Nonaktif"}
                </span>
              </div>

              <div className="space-y-1.5 text-xs text-slate-500">
                <p className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                  <span>{b.address || "-"}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  <span>{b.phone || "-"}</span>
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Prefix Nota:{" "}
                <strong className="font-mono text-slate-700">{b.invoice_prefix}</strong>
              </span>
              {canEdit && (
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(b)}
                    className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 flex items-center justify-center transition"
                    title="Edit cabang"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(b)}
                    className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition"
                    title="Hapus cabang"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Cabang" : "Tambah Cabang Baru"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kode Cabang *
              </label>
              <input
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="CAB-01"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Prefix Nota *
              </label>
              <input
                type="text"
                required
                value={form.invoice_prefix}
                onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })}
                placeholder="PST"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono uppercase focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Cabang *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Cabang Pusat — Malioboro"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Alamat (untuk struk)
            </label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              No. Telepon Cabang
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="rounded border-slate-300 text-brand focus:ring-brand"
            />
            Cabang aktif beroperasi
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200 text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan Cabang"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Cabang"
        message={`Hapus cabang "${deleteTarget?.name}"? Cabang yang sudah memiliki transaksi tidak dapat dihapus.`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
