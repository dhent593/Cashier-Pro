"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney, formatDate } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  CurrencySymbol,
  Product,
  PurchaseOrder,
  UserRole,
  Vendor,
} from "@/types/database";

interface POClientProps {
  initialPOs: PurchaseOrder[];
  vendors: Vendor[];
  products: Product[];
  activeBranchId: string | null;
  activeBranchName: string;
  currency: CurrencySymbol;
  role: UserRole;
  userId: string;
}

export function POClient({
  initialPOs,
  vendors,
  products,
  activeBranchId,
  activeBranchName,
  currency,
  role,
  userId,
}: POClientProps) {
  const router = useRouter();
  const canDelete = ["owner", "admin"].includes(role);

  const [pos, setPos] = useState<PurchaseOrder[]>(initialPOs);
  const [modalOpen, setModalOpen] = useState(false);
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? "");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [qty, setQty] = useState("10");
  const [unitCost, setUnitCost] = useState(String(products[0]?.cost_price ?? 0));
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder | null>(null);

  const handleProductChange = (pid: string) => {
    setProductId(pid);
    const p = products.find((x) => x.id === pid);
    if (p) setUnitCost(String(p.cost_price));
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      toast.error("Pilih cabang terlebih dahulu.");
      return;
    }
    const vendor = vendors.find((v) => v.id === vendorId);
    const product = products.find((p) => p.id === productId);
    if (!vendor || !product) {
      toast.error("Vendor dan produk wajib dipilih.");
      return;
    }

    const numQty = Math.max(1, Math.floor(Number(qty) || 1));
    const numCost = Math.max(0, Number(unitCost) || 0);
    const totalCost = numQty * numCost;

    setSaving(true);
    const supabase = createClient();

    const { data: poNumber, error: seqErr } = await supabase.rpc("next_po_number");
    if (seqErr || !poNumber) {
      toast.error("Gagal membuat nomor PO.");
      setSaving(false);
      return;
    }

    const { data: po, error: poErr } = await supabase
      .from("purchase_orders")
      .insert({
        branch_id: activeBranchId,
        po_number: poNumber,
        vendor_id: vendor.id,
        vendor_name_snapshot: vendor.name,
        total_cost: totalCost,
        status: "pending",
        notes: notes.trim(),
        created_by: userId,
      })
      .select("*")
      .single();

    if (poErr || !po) {
      toast.error(poErr?.message || "Gagal membuat PO.");
      setSaving(false);
      return;
    }

    const { data: item, error: itemErr } = await supabase
      .from("purchase_order_items")
      .insert({
        po_id: po.id,
        product_id: product.id,
        product_name_snapshot: product.name,
        sku_snapshot: product.sku,
        qty: numQty,
        unit_cost: numCost,
        line_total: totalCost,
      })
      .select("*")
      .single();

    if (itemErr) {
      toast.error(itemErr.message);
    } else {
      setPos((prev) => [
        { ...(po as PurchaseOrder), purchase_order_items: [item] },
        ...prev,
      ]);
      toast.success(`PO ${po.po_number} berhasil dibuat`);
      setModalOpen(false);
      setNotes("");
    }
    setSaving(false);
  };

  const handleReceive = async () => {
    if (!receiveTarget) return;
    const supabase = createClient();
    const { error } = await supabase.rpc("receive_purchase_order", {
      p_po_id: receiveTarget.id,
    });
    if (error) {
      toast.error(error.message);
    } else {
      setPos((prev) =>
        prev.map((p) => (p.id === receiveTarget.id ? { ...p, status: "received" } : p))
      );
      toast.success(`PO ${receiveTarget.po_number} diterima! Stok cabang otomatis bertambah.`);
      router.refresh();
    }
    setReceiveTarget(null);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("purchase_orders")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) toast.error(error.message);
    else {
      setPos((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      toast.success("PO dihapus");
    }
    setDeleteTarget(null);
  };

  return (
    <div className="bg-white rounded-2xl shadow-card p-5 flex flex-col md:h-full md:min-h-0 fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 shrink-0">
        <div>
          <h3 className="text-base font-bold text-slate-800">
            Purchase Orders — {activeBranchName}
          </h3>
          <p className="text-xs text-slate-400">
            Klik status <strong>Pending</strong> untuk menerima barang dan otomatis menambah stok
            cabang ini.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          disabled={!vendors.length || !products.length}
          className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> Buat PO
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
        <table className="w-full text-left border-collapse min-w-[700px]">
          <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
            <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th className="py-3 px-3">No. PO</th>
              <th className="py-3 px-3">Tanggal</th>
              <th className="py-3 px-3">Vendor</th>
              <th className="py-3 px-3">Item</th>
              <th className="py-3 px-3 text-right">Total Biaya</th>
              <th className="py-3 px-3 text-center">Status</th>
              {canDelete && <th className="py-3 px-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {pos.length ? (
              pos.map((po) => {
                const items = po.purchase_order_items ?? [];
                return (
                  <tr key={po.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3 font-mono font-semibold text-brand text-xs">
                      {po.po_number}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {formatDate(po.created_at)}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-700">
                      {po.vendor_name_snapshot || "-"}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700">
                      {items.length
                        ? items.map((it) => `${it.product_name_snapshot} (${it.qty})`).join(", ")
                        : "-"}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {fmtMoney(po.total_cost, currency)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {po.status === "pending" ? (
                        <button
                          type="button"
                          onClick={() => setReceiveTarget(po)}
                          className="px-3 py-1 rounded-full bg-amber-50 hover:bg-emerald-50 text-amber-700 hover:text-emerald-700 text-xs font-semibold transition inline-flex items-center gap-1"
                        >
                          Pending <ArrowRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">
                          Received
                        </span>
                      )}
                    </td>
                    {canDelete && (
                      <td className="py-3 px-3 text-right">
                        {po.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(po)}
                            className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={canDelete ? 7 : 6} className="py-10 text-center text-slate-400 text-sm">
                  Belum ada Purchase Order di cabang ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Buat Purchase Order">
        <form onSubmit={handleCreatePO} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Vendor *</label>
            <select
              required
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Produk *</label>
            <select
              required
              value={productId}
              onChange={(e) => handleProductChange(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sku} — {p.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Jumlah *</label>
              <input
                type="number"
                required
                min="1"
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Harga Beli / Unit *
              </label>
              <input
                type="number"
                required
                min="0"
                step="any"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Catatan</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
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
              {saving ? "Menyimpan..." : "Simpan PO"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(receiveTarget)}
        title="Terima Barang PO"
        message={`Tandai PO ${receiveTarget?.po_number} sebagai Received dan tambahkan stok ke ${activeBranchName}?`}
        confirmLabel="Terima & Tambah Stok"
        onCancel={() => setReceiveTarget(null)}
        onConfirm={handleReceive}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Purchase Order"
        message={`Hapus PO pending ${deleteTarget?.po_number}?`}
        confirmLabel="Hapus"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
