"use client";

import { useMemo, useState } from "react";
import { Pencil, Search, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { ROLE_LABELS } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import type { Branch, Profile, UserRole } from "@/types/database";

interface UsersClientProps {
  initialUsers: Profile[];
  branches: Branch[];
  currentUserId: string;
  currentRole: UserRole;
  currentBranchId: string | null;
}

export function UsersClient({
  initialUsers,
  branches,
  currentUserId,
  currentRole,
  currentBranchId,
}: UsersClientProps) {
  const [users, setUsers] = useState<Profile[]>(initialUsers);
  const [search, setSearch] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    full_name: "",
    email: "",
    password: "",
    role: "kasir" as UserRole,
    branch_id: currentBranchId ?? branches[0]?.id ?? "",
    position: "",
    phone: "",
  });
  const [saving, setSaving] = useState(false);

  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    role: "kasir" as UserRole,
    branch_id: "",
    position: "",
    phone: "",
    is_active: true,
    new_password: "",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...createForm,
          branch_id: createForm.role === "owner" ? null : createForm.branch_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat akun.");
      } else {
        setUsers((prev) => [json.user as Profile, ...prev]);
        toast.success(`Akun ${json.user.full_name} berhasil dibuat!`);
        setCreateOpen(false);
        setCreateForm({
          full_name: "",
          email: "",
          password: "",
          role: "kasir",
          branch_id: currentBranchId ?? branches[0]?.id ?? "",
          position: "",
          phone: "",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (u: Profile) => {
    setEditTarget(u);
    setEditForm({
      full_name: u.full_name,
      role: u.role,
      branch_id: u.branch_id ?? "",
      position: u.position,
      phone: u.phone,
      is_active: u.is_active,
      new_password: "",
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editTarget.id,
          full_name: editForm.full_name,
          role: editForm.role,
          branch_id: editForm.role === "owner" ? null : editForm.branch_id || null,
          position: editForm.position,
          phone: editForm.phone,
          is_active: editForm.is_active,
          new_password: editForm.new_password || "",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memperbarui akun.");
      } else {
        setUsers((prev) =>
          prev.map((u) => (u.id === editTarget.id ? (json.user as Profile) : u))
        );
        toast.success("Data akun karyawan diperbarui");
        setEditTarget(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const roleBadgeClass: Record<UserRole, string> = {
    owner: "bg-brand-light text-brand-active",
    admin: "bg-blue-50 text-blue-700",
    kasir: "bg-emerald-50 text-emerald-700",
    gudang: "bg-amber-50 text-amber-700",
  };

  return (
    <div className="flex flex-col md:h-full md:min-h-0 fade-in">
      <div className="bg-white rounded-2xl shadow-card p-5 flex-1 min-h-0 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-brand" />
              User & Akun Karyawan
            </h3>
            <p className="text-xs text-slate-400">
              Buat akun login (email + password), atur role, penempatan cabang, atau nonaktifkan
              akun karyawan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-2 shrink-0"
          >
            <UserPlus className="w-4 h-4" /> Buat Akun Baru
          </button>
        </div>

        <div className="relative max-w-sm shrink-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nama, email, jabatan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
              <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-3">Nama</th>
                <th className="py-3 px-3">Email</th>
                <th className="py-3 px-3">Role</th>
                <th className="py-3 px-3">Cabang</th>
                <th className="py-3 px-3">Jabatan</th>
                <th className="py-3 px-3 text-center">Status</th>
                <th className="py-3 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3 px-3 font-semibold text-slate-800">{u.full_name}</td>
                  <td className="py-3 px-3 text-xs text-slate-500">{u.email}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        roleBadgeClass[u.role]
                      }`}
                    >
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600">
                    {u.role === "owner" ? "Semua Cabang" : u.branches?.name ?? "-"}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-500">{u.position || "-"}</td>
                  <td className="py-3 px-3 text-center">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        u.is_active
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-red-50 text-red-600"
                      }`}
                    >
                      {u.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(u)}
                      className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 inline-flex items-center justify-center transition"
                      title="Edit akun"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Buat Akun User / Karyawan"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={createForm.full_name}
                onChange={(e) =>
                  setCreateForm({ ...createForm, full_name: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Jabatan
              </label>
              <input
                type="text"
                value={createForm.position}
                onChange={(e) =>
                  setCreateForm({ ...createForm, position: e.target.value })
                }
                placeholder="Kasir Shift Pagi"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email Login *
              </label>
              <input
                type="email"
                required
                value={createForm.email}
                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Password Awal *
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={createForm.password}
                onChange={(e) =>
                  setCreateForm({ ...createForm, password: e.target.value })
                }
                placeholder="Min. 6 karakter"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Role Akses *
              </label>
              <select
                value={createForm.role}
                onChange={(e) =>
                  setCreateForm({ ...createForm, role: e.target.value as UserRole })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {currentRole === "owner" && <option value="owner">Owner</option>}
                <option value="admin">Admin</option>
                <option value="kasir">Kasir</option>
                <option value="gudang">Gudang</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP
              </label>
              <input
                type="text"
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {createForm.role !== "owner" && currentRole === "owner" && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Penempatan Cabang *
              </label>
              <select
                required
                value={createForm.branch_id}
                onChange={(e) =>
                  setCreateForm({ ...createForm, branch_id: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Membuat..." : "Buat Akun"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Akun — ${editTarget?.full_name ?? ""}`}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={editForm.full_name}
                onChange={(e) =>
                  setEditForm({ ...editForm, full_name: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Jabatan
              </label>
              <input
                type="text"
                value={editForm.position}
                onChange={(e) =>
                  setEditForm({ ...editForm, position: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role</label>
              <select
                value={editForm.role}
                disabled={editTarget?.id === currentUserId}
                onChange={(e) =>
                  setEditForm({ ...editForm, role: e.target.value as UserRole })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white disabled:bg-slate-100"
              >
                {currentRole === "owner" && <option value="owner">Owner</option>}
                <option value="admin">Admin</option>
                <option value="kasir">Kasir</option>
                <option value="gudang">Gudang</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">No. HP</label>
              <input
                type="text"
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          {editForm.role !== "owner" && currentRole === "owner" && (
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Cabang</label>
              <select
                value={editForm.branch_id}
                onChange={(e) =>
                  setEditForm({ ...editForm, branch_id: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Reset Password Baru (kosongkan jika tidak diubah)
            </label>
            <input
              type="password"
              minLength={6}
              value={editForm.new_password}
              onChange={(e) =>
                setEditForm({ ...editForm, new_password: e.target.value })
              }
              placeholder="Min. 6 karakter"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          {editTarget?.id !== currentUserId && (
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editForm.is_active}
                onChange={(e) =>
                  setEditForm({ ...editForm, is_active: e.target.checked })
                }
                className="rounded border-slate-300 text-brand"
              />
              Akun aktif (dapat login ke sistem)
            </label>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
