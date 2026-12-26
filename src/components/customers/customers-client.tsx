"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Pencil, Search, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { CurrencySymbol, Customer } from "@/types/database";

interface CustomerStat {
  customer_id: string;
  order_count: number;
  total_spent: number;
  total_debt?: number;
}

interface CustomersClientProps {
  initialCustomers: Customer[];
  stats: CustomerStat[];
  currency: CurrencySymbol;
}

const EMPTY = { name: "", phone: "", email: "", address: "" };

export function CustomersClient({
  initialCustomers,
  stats,
  currency,
}: CustomersClientProps) {
  const [customers, setCustomers] = useState<Customer[]>(initialCustomers);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);

  const statMap = useMemo(() => {
    const map = new Map<string, { count: number; spent: number; debt: number }>();
    for (const s of stats) {
      map.set(s.customer_id, {
        count: s.order_count,
        spent: s.total_spent,
        debt: s.total_debt ?? 0,
      });
    }
    return map;
  }, [stats]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, email: c.email, address: c.address });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const supabase = createClient();
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    };

    if (editing) {
      const { data, error } = await supabase
        .from("customers")
        .update(payload)
        .eq("id", editing.id)
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
      } else {
        setCustomers((prev) => prev.map((c) => (c.id === editing.id ? (data as Customer) : c)));
        toast.success("Data pelanggan diperbarui");
        setModalOpen(false);
      }
    } else {
      const { data, error } = await supabase
        .from("customers")
        .insert(payload)
        .select("*")
        .single();
      if (error) {
        toast.error(error.message);
      } else {
        setCustomers((prev) => [data as Customer, ...prev]);
        toast.success("Pelanggan berhasil ditambahkan");
        setModalOpen(false);
      }
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase.from("customers").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error(error.message);
    } else {
      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      toast.success("Pelanggan dihapus");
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
            placeholder="Cari pelanggan..."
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
          <UserPlus className="w-4 h-4" /> Tambah Pelanggan
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
            <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th className="py-3 px-3">Kode</th>
              <th className="py-3 px-3">Nama</th>
              <th className="py-3 px-3">No. HP</th>
              <th className="py-3 px-3">Email</th>
              <th className="py-3 px-3">Alamat</th>
              <th className="py-3 px-3 text-right">Order</th>
              <th className="py-3 px-3 text-right">Total Belanja</th>
              <th className="py-3 px-3 text-right">Piutang</th>
              <th className="py-3 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {filtered.length ? (
              filtered.map((c) => {
                const st = statMap.get(c.id) ?? { count: 0, spent: 0, debt: 0 };
                return (
                  <tr key={c.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3 font-mono text-xs text-slate-500">{c.code}</td>
                    <td className="py-3 px-3 font-semibold text-slate-800">{c.name}</td>
                    <td className="py-3 px-3 text-xs text-slate-600">{c.phone || "-"}</td>
                    <td className="py-3 px-3 text-xs text-slate-500">{c.email || "-"}</td>
                    <td className="py-3 px-3 text-xs text-slate-500 max-w-[180px] truncate">
                      {c.address || "-"}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">{st.count}</td>
                    <td className="py-3 px-3 text-right font-semibold text-brand">
                      {fmtMoney(st.spent, currency)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {st.debt > 0 ? (
                        <Link
                          href="/receivables"
                          className="font-bold text-red-600 hover:underline text-xs"
                        >
                          {fmtMoney(st.debt, currency)}
                        </Link>
                      ) : (
                        <span className="text-xs text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 inline-flex items-center justify-center transition"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={9} className="py-10 text-center text-slate-400 text-sm">
                  Pelanggan tidak ditemukan.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Pelanggan" : "Tambah Pelanggan"}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Lengkap *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Budi Santoso"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP
              </label>
              <input
                type="text"
                placeholder="Contoh: 081234567890"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email
              </label>
              <input
                type="email"
                placeholder="Contoh: budi@email.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Alamat
            </label>
            <input
              type="text"
              placeholder="Contoh: Jl. Malioboro No. 10, Yogyakarta"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100 hover:bg-slate-200"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Pelanggan"
        message={`Hapus pelanggan "${deleteTarget?.name}"?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
