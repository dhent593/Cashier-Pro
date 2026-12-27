"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import {
  fmtMoney,
  formatDate,
  formatThousandInput,
  parseThousandInput,
} from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type {
  CurrencySymbol,
  Product,
  PurchaseOrder,
  UserRole,
  Vendor,
} from "@/types/database";

interface PODraftRow {
  id: string;
  productId: string;
  qty: string;
  unitCost: string;
}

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
  vendors: initialVendors,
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
  const [vendors, setVendors] = useState<Vendor[]>(initialVendors);
  const [modalOpen, setModalOpen] = useState(false);
  const [vendorModalOpen, setVendorModalOpen] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    name: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
  });
  const [savingVendor, setSavingVendor] = useState(false);
  const [vendorId, setVendorId] = useState(initialVendors[0]?.id ?? "");
  const [rows, setRows] = useState<PODraftRow[]>(() => [
    {
      id: "row-1",
      productId: products[0]?.id ?? "",
      qty: "10",
      unitCost: formatThousandInput(String(Math.round(products[0]?.cost_price ?? 0))),
    },
  ]);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PurchaseOrder | null>(null);

  const openCreateModal = () => {
    if (!products.length) {
      toast.warning("Tambahkan barang terlebih dahulu di menu Input Barang sebelum membuat PO.");
      return;
    }
    if (!vendors.length) {
      toast.info("Belum ada vendor. Tambahkan vendor baru terlebih dahulu.");
      setVendorModalOpen(true);
      return;
    }
    setVendorId(vendors[0]?.id ?? "");
    setRows([
      {
        id: `row-${Date.now()}`,
        productId: products[0]?.id ?? "",
        qty: "10",
        unitCost: formatThousandInput(String(Math.round(products[0]?.cost_price ?? 0))),
      },
    ]);
    setNotes("");
    setModalOpen(true);
  };

  const handleQuickVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVendor(true);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("vendors")
      .insert({
        name: vendorForm.name.trim(),
        contact_person: vendorForm.contact_person.trim(),
        phone: vendorForm.phone.trim(),
        email: vendorForm.email.trim(),
        address: vendorForm.address.trim(),
      })
      .select("*")
      .single();

    if (error || !data) {
      toast.error(error?.message || "Gagal menambahkan vendor.");
    } else {
      const createdVendor = data as Vendor;
      setVendors((prev) => [...prev, createdVendor].sort((a, b) => a.name.localeCompare(b.name)));
      setVendorId(createdVendor.id);
      setVendorForm({ name: "", contact_person: "", phone: "", email: "", address: "" });
      setVendorModalOpen(false);
      toast.success(`Vendor "${createdVendor.name}" ditambahkan & dipilih!`);
      if (!modalOpen && products.length > 0) {
        setRows([
          {
            id: `row-${Date.now()}`,
            productId: products[0]?.id ?? "",
            qty: "10",
            unitCost: formatThousandInput(String(Math.round(products[0]?.cost_price ?? 0))),
          },
        ]);
        setNotes("");
        setModalOpen(true);
      }
    }
    setSavingVendor(false);
  };

  const addRow = () => {
    const firstUnused =
      products.find((p) => !rows.some((r) => r.productId === p.id)) ?? products[0];
    setRows((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        productId: firstUnused?.id ?? "",
        qty: "1",
        unitCost: formatThousandInput(String(Math.round(firstUnused?.cost_price ?? 0))),
      },
    ]);
  };

  const removeRow = (rowId: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== rowId) : prev));
  };

  const handleRowProductChange = (rowId: string, pid: string) => {
    const p = products.find((x) => x.id === pid);
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId
          ? {
              ...r,
              productId: pid,
              unitCost: p ? formatThousandInput(String(Math.round(p.cost_price))) : "0",
            }
          : r
      )
    );
  };

  const updateRowField = (rowId: string, field: "qty" | "unitCost", val: string) => {
    setRows((prev) =>
      prev.map((r) =>
        r.id === rowId ? { ...r, [field]: formatThousandInput(val) } : r
      )
    );
  };

  const draftTotals = useMemo(() => {
    let totalCost = 0;
    let totalQty = 0;
    for (const r of rows) {
      const q = parseThousandInput(r.qty);
      const c = parseThousandInput(r.unitCost);
      totalQty += q;
      totalCost += q * c;
    }
    return { totalCost, totalQty };
  }, [rows]);

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      toast.error("Pilih cabang terlebih dahulu.");
      return;
    }
    const vendor = vendors.find((v) => v.id === vendorId);
    if (!vendor) {
      toast.error("Vendor wajib dipilih.");
      return;
    }

    const preparedItems = rows
      .map((r) => {
        const product = products.find((p) => p.id === r.productId);
        const q = parseThousandInput(r.qty);
        const c = parseThousandInput(r.unitCost);
        if (!product || q <= 0) return null;
        return {
          product_id: product.id,
          product_name_snapshot: product.name,
          sku_snapshot: product.sku,
          qty: q,
          unit_cost: c,
          line_total: q * c,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (!preparedItems.length) {
      toast.warning("Tambahkan minimal 1 barang dengan jumlah lebih dari 0.");
      return;
    }

    const totalCost = preparedItems.reduce((sum, it) => sum + it.line_total, 0);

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

    const { data: insertedItems, error: itemErr } = await supabase
      .from("purchase_order_items")
      .insert(preparedItems.map((it) => ({ ...it, po_id: po.id })))
      .select("*");

    if (itemErr) {
      // Rollback header PO agar tidak tersisa PO kosong (orphan)
      await supabase.from("purchase_orders").delete().eq("id", po.id);
      toast.error(itemErr.message);
    } else {
      setPos((prev) => [
        { ...(po as PurchaseOrder), purchase_order_items: insertedItems ?? [] },
        ...prev,
      ]);
      toast.success(`PO ${po.po_number} (${preparedItems.length} barang) berhasil dibuat`);
      setModalOpen(false);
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
            cabang ini. Gunakan tombol <strong>Print</strong> untuk mencetak surat PO vendor.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-dark text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" /> Buat PO
        </button>
      </div>

      {(!vendors.length || !products.length) && (
        <div className="mb-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              {!vendors.length && !products.length
                ? "Belum ada data Vendor dan Produk aktif untuk membuat Purchase Order."
                : !vendors.length
                ? "Belum ada data Vendor. Tambahkan minimal 1 vendor agar dapat membuat Purchase Order."
                : "Belum ada data Produk aktif. Tambahkan minimal 1 barang terlebih dahulu."}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!vendors.length && (
              <button
                type="button"
                onClick={() => setVendorModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition"
              >
                + Tambah Vendor
              </button>
            )}
            {!products.length && (
              <Link
                href="/inventory/new"
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 font-bold hover:bg-amber-100 transition"
              >
                Input Barang →
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto max-h-[65vh] md:max-h-none">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_#f1f5f9]">
            <tr className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              <th className="py-3 px-3">No. PO</th>
              <th className="py-3 px-3">Tanggal</th>
              <th className="py-3 px-3">Vendor</th>
              <th className="py-3 px-3">Item</th>
              <th className="py-3 px-3 text-right">Total Biaya</th>
              <th className="py-3 px-3 text-center">Status</th>
              <th className="py-3 px-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {pos.length ? (
              pos.map((po) => {
                const items = po.purchase_order_items ?? [];
                return (
                  <tr key={po.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-3 font-mono font-semibold text-brand text-xs">
                      <Link
                        href={`/purchase-orders/${po.id}/print`}
                        className="hover:underline"
                      >
                        {po.po_number}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500">
                      {formatDate(po.created_at)}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-700">
                      {po.vendor_name_snapshot || "-"}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-700 max-w-xs">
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
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/purchase-orders/${po.id}/print`}
                          title="Cetak Surat PO"
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-brand-light text-slate-600 hover:text-brand-active text-xs font-semibold inline-flex items-center gap-1 transition"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span className="hidden xl:inline">Print</span>
                        </Link>
                        {canDelete && po.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(po)}
                            title="Hapus PO"
                            className="w-8 h-8 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-400 text-sm">
                  Belum ada Purchase Order di cabang ini.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Buat Purchase Order (Multi-Item)"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreatePO} className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-slate-600">
                Vendor / Supplier *
              </label>
              <button
                type="button"
                onClick={() => setVendorModalOpen(true)}
                className="text-[11px] font-bold text-brand hover:underline"
              >
                + Tambah Vendor Baru
              </button>
            </div>
            <select
              required
              value={vendorId}
              onChange={(e) => setVendorId(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.phone ? `(${v.phone})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                Daftar Barang yang Dipesan ({rows.length} baris)
              </label>
              <button
                type="button"
                onClick={addRow}
                className="px-3 py-1.5 rounded-lg bg-brand-light text-brand-active hover:bg-brand hover:text-white text-xs font-bold transition inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Barang
              </button>
            </div>

            <div className="space-y-2.5 max-h-[42vh] overflow-y-auto pr-1">
              {rows.map((r, idx) => {
                const lineTotal =
                  parseThousandInput(r.qty) * parseThousandInput(r.unitCost);
                return (
                  <div
                    key={r.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-500">
                        Barang #{idx + 1}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-extrabold text-brand-active">
                          {fmtMoney(lineTotal, currency)}
                        </span>
                        {rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeRow(r.id)}
                            className="w-6 h-6 rounded-md hover:bg-red-50 text-slate-400 hover:text-red-600 inline-flex items-center justify-center transition"
                            title="Hapus baris"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <div className="sm:col-span-6">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Produk *
                        </label>
                        <select
                          required
                          value={r.productId}
                          onChange={(e) => handleRowProductChange(r.id, e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} — {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Qty *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          placeholder="1"
                          value={r.qty}
                          onChange={(e) => updateRowField(r.id, "qty", e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-bold"
                        />
                      </div>

                      <div className="sm:col-span-4">
                        <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">
                          Harga Beli / Unit ({currency}) *
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          placeholder="0"
                          value={r.unitCost}
                          onChange={(e) => updateRowField(r.id, "unitCost", e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm bg-white font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Catatan / Instruksi Pengiriman
            </label>
            <input
              type="text"
              placeholder="Contoh: Mohon kirim maksimal 3 hari kerja..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-brand-light/60 border border-brand/20 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-600">
              Total ({rows.length} barang · {draftTotals.totalQty} unit)
            </span>
            <span className="text-lg font-extrabold text-brand-active">
              {fmtMoney(draftTotals.totalCost, currency)}
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-1">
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

      <Modal
        open={vendorModalOpen}
        onClose={() => setVendorModalOpen(false)}
        title="Tambah Vendor Baru"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleQuickVendor} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nama Vendor / Supplier *
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="Contoh: PT Distributor Teknologi Jaya"
              value={vendorForm.name}
              onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Kontak Person
              </label>
              <input
                type="text"
                placeholder="Contoh: Budi Santoso"
                value={vendorForm.contact_person}
                onChange={(e) =>
                  setVendorForm({ ...vendorForm, contact_person: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No. HP / WA
              </label>
              <input
                type="text"
                placeholder="Contoh: 081234567890"
                value={vendorForm.phone}
                onChange={(e) => setVendorForm({ ...vendorForm, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
            <input
              type="email"
              placeholder="Contoh: sales@vendor.com"
              value={vendorForm.email}
              onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Alamat</label>
            <input
              type="text"
              placeholder="Contoh: Jl. Magelang No. 20, Yogyakarta"
              value={vendorForm.address}
              onChange={(e) => setVendorForm({ ...vendorForm, address: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVendorModalOpen(false)}
              className="px-4 py-2 rounded-xl text-sm font-medium bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingVendor}
              className="px-5 py-2 rounded-xl text-sm font-semibold bg-brand hover:bg-brand-dark text-white disabled:opacity-60"
            >
              {savingVendor ? "Menyimpan..." : "Simpan & Pilih"}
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
