import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminKeyConfigured } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server." },
      { status: 500 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: caller } = await supabase
    .from("profiles")
    .select("role, branch_id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!caller || !caller.is_active || !["owner", "admin", "kasir"].includes(caller.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const orderId = String(body?.orderId ?? "");
  const orderDate = String(body?.orderDate ?? "");

  if (!isUuid(orderId)) {
    return NextResponse.json({ error: "ID nota tidak valid." }, { status: 400 });
  }
  if (!DATE_REGEX.test(orderDate)) {
    return NextResponse.json({ error: "Format tanggal nota tidak valid." }, { status: 400 });
  }

  const parsedCheck = new Date(`${orderDate}T12:00:00+07:00`);
  if (Number.isNaN(parsedCheck.getTime())) {
    return NextResponse.json({ error: "Tanggal nota tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("sales_orders")
    .select("id, branch_id, is_manual_receipt, cashier_id, created_at")
    .eq("id", orderId)
    .maybeSingle();

  if (!order) {
    return NextResponse.json({ error: "Nota tidak ditemukan." }, { status: 404 });
  }

  // Pastikan hanya nota manual yang dapat diatur tanggalnya & sesuai akses cabang
  if (!order.is_manual_receipt) {
    return NextResponse.json(
      { error: "Hanya nota dari menu Buat Nota yang dapat diubah tanggalnya." },
      { status: 400 }
    );
  }
  if (caller.role !== "owner" && caller.branch_id !== order.branch_id) {
    return NextResponse.json({ error: "Forbidden: cabang berbeda." }, { status: 403 });
  }
  if (caller.role === "kasir" && order.cashier_id !== user.id) {
    return NextResponse.json(
      { error: "Forbidden: kasir hanya dapat mengatur tanggal nota miliknya." },
      { status: 403 }
    );
  }

  // Simpan jam saat ini dalam WIB (+07:00) agar tampilan tanggal/jam di surat selalu akurat
  const nowWibParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const hh = nowWibParts.find((p) => p.type === "hour")?.value ?? "12";
  const mm = nowWibParts.find((p) => p.type === "minute")?.value ?? "00";
  const ss = nowWibParts.find((p) => p.type === "second")?.value ?? "00";
  const targetIso = new Date(`${orderDate}T${hh}:${mm}:${ss}+07:00`).toISOString();

  const { error: updErr } = await admin
    .from("sales_orders")
    .update({ created_at: targetIso })
    .eq("id", orderId);

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 500 });
  }

  // Sinkronkan tanggal DP awal jika ada
  await admin
    .from("order_payments")
    .update({ paid_at: targetIso })
    .eq("order_id", orderId);

  return NextResponse.json({ ok: true, created_at: targetIso });
}
