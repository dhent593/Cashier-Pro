"use client";

import { useEffect, useState } from "react";
import { Check, Pencil, Plus, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { Category } from "@/types/database";

interface CategoryManagerModalProps {
  open: boolean;
  categories: Category[];
  onClose: () => void;
  onChange: (nextCategories: Category[], deletedId?: string) => void;
}

export function CategoryManagerModal({
  open,
  categories,
  onClose,
  onChange,
}: CategoryManagerModalProps) {
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [productCounts, setProductCounts] = useState<Map<string, number>>(new Map());
  const [loadingCounts, setLoadingCounts] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEditingId(null);
    setNewName("");

    let cancelled = false;
    setLoadingCounts(true);
    const supabase = createClient();
    supabase
      .from("products")
      .select("category_id")
      .eq("is_active", true)
      .then(({ data }) => {
        if (cancelled) return;
        const map = new Map<string, number>();
        for (const row of data ?? []) {
          if (!row.category_id) continue;
          map.set(row.category_id, (map.get(row.category_id) ?? 0) + 1);
        }
        setProductCounts(map);
        setLoadingCounts(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      toast.warning(`Kategori "${trimmed}" sudah ada.`);
      return;
    }

    setSaving(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("categories")
      .insert({ name: trimmed })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message || "Gagal menambah kategori.");
    } else {
      const next = [...categories, data as Category].sort((a, b) =>
        a.name.localeCompare(b.name)
      );
      onChange(next);
      setNewName("");
      toast.success(`Kategori "${data.name}" ditambahkan`);
    }
    setSaving(false);
  };

  const handleRename = async (id: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;
    setSaving(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("categories")
      .update({ name: trimmed })
      .eq("id", id)
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message || "Gagal mengubah nama kategori.");
    } else {
      const next = categories
        .map((c) => (c.id === id ? (data as Category) : c))
        .sort((a, b) => a.name.localeCompare(b.name));
      onChange(next);
      setEditingId(null);
      toast.success("Nama kategori diperbarui");
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("categories")
      .delete()
      .eq("id", deleteTarget.id);

    if (error) {
      toast.error(error.message || "Gagal menghapus kategori.");
    } else {
      const next = categories.filter((c) => c.id !== deleteTarget.id);
      onChange(next, deleteTarget.id);
      toast.success(`Kategori "${deleteTarget.name}" dihapus`);
    }
    setDeleting(false);
    setDeleteTarget(null);
  };

  const targetCount = deleteTarget ? productCounts.get(deleteTarget.id) ?? 0 : 0;

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Kelola Kategori Barang"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          {/* Form Tambah Cepat */}
          <form onSubmit={handleAdd} className="flex gap-2">
            <input
              type="text"
              placeholder="Tambah kategori baru (mis. CCTV)..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand/25 focus:border-brand"
            />
            <button
              type="submit"
              disabled={saving || !newName.trim()}
              className="px-3.5 py-2 rounded-xl bg-brand hover:bg-brand-dark text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> Tambah
            </button>
          </form>

          {/* Daftar Kategori */}
          <div className="border border-slate-100 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {categories.length ? (
              categories.map((c) => {
                const count = productCounts.get(c.id) ?? 0;
                const isEditing = editingId === c.id;

                return (
                  <div
                    key={c.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/70 transition"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          autoFocus
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleRename(c.id);
                            } else if (e.key === "Escape") {
                              setEditingId(null);
                            }
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg border border-brand text-xs sm:text-sm focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleRename(c.id)}
                          className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 flex items-center justify-center"
                          title="Simpan"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="w-7 h-7 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center"
                          title="Batal"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Tag className="w-3.5 h-3.5 text-brand shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-800 truncate">
                              {c.name}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {loadingCounts
                                ? "Menghitung..."
                                : `${count} barang aktif`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(c.id);
                              setEditingName(c.name);
                            }}
                            title="Ubah nama kategori"
                            className="w-8 h-8 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600 flex items-center justify-center transition"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
                            title="Hapus kategori"
                            className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">
                Belum ada kategori. Tambahkan di atas.
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Menghapus kategori tidak akan menghapus barang di dalamnya — barang otomatis
            berubah menjadi <strong>Tanpa Kategori</strong>.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Kategori"
        message={
          targetCount > 0
            ? `Kategori "${deleteTarget?.name}" masih dipakai oleh ${targetCount} barang aktif. Hapus kategori ini? (Barang tetap aman dan menjadi Tanpa Kategori.)`
            : `Hapus kategori "${deleteTarget?.name}"?`
        }
        confirmLabel="Hapus Kategori"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </>
  );
}
