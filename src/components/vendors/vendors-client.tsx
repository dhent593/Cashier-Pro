"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Vendor } from "@/types/database";

const EMPTY = { name: "", contact_person: "", phone: "", email: "", address: "" };

export function VendorsClient({ initialVendors }: { initialVendors: Vendor[] }) {
  const [vendors, setVendors] = useState<Vendor[]>(initialVendors);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Vendor | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Vendor | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return vendors;
    return vendors.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.contact_person.toLowerCase().includes(q) ||
        v.code.toLowerCase().includes(q)
    );
  }, [vendors, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  };

  const openEdit = (v: Vendor) => {
    setEditing(v);
    setForm({
      name: v.name,
      contact_person: v.contact_person,
      phone: v.phone,
      email: v.email,
      address: v.address,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();
    const payload = {
      name: form.name.trim(),
      contact_person: form.contact_person.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    };

    if (editing) {
      const { data, error } = await supabase
        .from("vendors")
        .update(payload)
        .eq("id", editing.id)
        .select("*")
        .single();
      if (error) toast.error(error.message);
      else {
        setVendors((prev) => prev.map((v) => (v.id === editing.id ? (data as Vendor) : v)));
        toast.success("Vendor diperbarui");
        setModalOpen(false);
      }
    } else {
      const { data, error } = await supabase
        .from("vendors")
        .insert(payload)
        .select("*")
        .single();
      if (error) toast.error(error.message);
      else {
        setVendors((prev) => [data as Vendor, ...prev]);
        toast.success("Vendor ditambahkan");
        setModalOpen(false);
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase.from("vendors").delete().eq("id", deleteTarget.id);
    if (error) toast.error(error.message);
    else {
      setVendors((prev) => prev.filter((v) => v.id !== deleteTarget.id));
      toast.success("Vendor dihapus");
    }
    setDeleteTarget(null);
  };

  return (
    <div className="bg-white rounded-2xl shadow-card p-5 flex flex-col md:h-full md:min-h-0 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 shrink-0">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari vendor / kontak..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
          />
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" /> Tambah Vendor
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
        <table className="w-full text-left border-collapse min-w-[640px]">
          <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
            <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th className="py-3 px-3">Kode</th>
              <th className="py-3 px-3">Nama Vendor</th>
              <th className="py-3 px-3">Kontak Person</th>
              <th className="py-3 px-3">No. HP</th>
              <th className="py-3 px-3">Email</th>
              <th className="py-3 px-3">Alamat</th>
              <th className="py-3 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length ? (
              filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 px-3 font-mono text-xs text-slate-500">{v.code}</td>
                  <td className="py-3 px-3 font-semibold text-slate-800">{v.name}</td>
                  <td className="py-3 px-3 text-xs text-slate-600">{v.contact_person || "-"}</td>
                  <td className="py-3 px-3 text-xs text-slate-600">{v.phone || "-"}</td>
                  <td className="py-3 px-3 text-xs text-slate-500">{v.email || "-"}</td>
                  <td className="py-3 px-3 text-xs text-slate-500 max-w-[180px] truncate">
                    {v.address || "-"}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 inline-flex items-center justify-center transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(v)}
                      className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                  Vendor tidak ditemukan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Vendor" : "Tambah Vendor"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Vendor *
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kontak Person
              </label>
              <input
                type="text"
                value={form.contact_person}
                onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan Vendor"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Vendor"
        message={`Hapus vendor "${deleteTarget?.name}"?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
