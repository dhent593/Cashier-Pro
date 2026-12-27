import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminKeyConfigured } from "@/lib/supabase/admin";

function getPeriodRange(mode: string, year: number, month: number) {
  if (mode === "month" && year >= 2000 && month >= 1 && month <= 12) {
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      confirmToken: `HAPUS ${year}-${String(month).padStart(2, "0")}`,
    };
  }
  if (mode === "year" && year >= 2000) {
    const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0));
    return {
      startIso: start.toISOString(),
      endIso: end.toISOString(),
      confirmToken: `HAPUS ${year}`,
    };
  }
  return null;
}

async function verifyOwner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data: caller } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!caller || !caller.is_active || caller.role !== "owner") {
    return {
      error: NextResponse.json(
        { error: "Forbidden: hanya Owner yang dapat mengelola database." },
        { status: 403 }
      ),
    };
  }
  return { ok: true };
}

// GET: Preview jumlah data yang akan dihapus pada bulan/tahun tertentu
export async function GET(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi." },
      { status: 500 }
    );
  }
  const auth = await verifyOwner();
  if ("error" in auth) return auth.error;

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") || "month";
  const year = Number(url.searchParams.get("year") || new Date().getFullYear());
  const month = Number(url.searchParams.get("month") || new Date().getMonth() + 1);
  const range = getPeriodRange(mode, year, month);
  if (!range) {
    return NextResponse.json({ error: "Periode tidak valid." }, { status: 400 });
  }

  const admin = createAdminClient();
  const [salesRes, poRes, movRes] = await Promise.all([
    admin
      .from("sales_orders")
      .select("id", { count: "exact", head: true })
      .gte("created_at", range.startIso)
      .lt("created_at", range.endIso),
    admin
      .from("purchase_orders")
      .select("id", { count: "exact", head: true })
      .gte("created_at", range.startIso)
      .lt("created_at", range.endIso),
    admin
      .from("stock_movements")
      .select("id", { count: "exact", head: true })
      .gte("created_at", range.startIso)
      .lt("created_at", range.endIso),
  ]);

  return NextResponse.json({
    confirmToken: range.confirmToken,
    counts: {
      sales_orders: salesRes.count ?? 0,
      purchase_orders: poRes.count ?? 0,
      stock_movements: movRes.count ?? 0,
    },
  });
}

// POST: Eksekusi hapus data per periode atau reset database penuh
export async function POST(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi." },
      { status: 500 }
    );
  }
  const auth = await verifyOwner();
  if ("error" in auth) return auth.error;

  const body = await request.json().catch(() => null);
  const action = body?.action;
  const admin = createAdminClient();

  if (action === "purge_period") {
    const mode = String(body?.mode || "month");
    const year = Number(body?.year);
    const month = Number(body?.month || 1);
    const confirmText = String(body?.confirmText || "").trim().toUpperCase();
    const range = getPeriodRange(mode, year, month);

    if (!range) {
      return NextResponse.json({ error: "Periode tidak valid." }, { status: 400 });
    }
    if (confirmText !== range.confirmToken) {
      return NextResponse.json(
        { error: `Konfirmasi tidak sesuai. Ketik tepat: ${range.confirmToken}` },
        { status: 400 }
      );
    }

    const [delSales, delPo, delMov] = await Promise.all([
      admin
        .from("sales_orders")
        .delete({ count: "exact" })
        .gte("created_at", range.startIso)
        .lt("created_at", range.endIso),
      admin
        .from("purchase_orders")
        .delete({ count: "exact" })
        .gte("created_at", range.startIso)
        .lt("created_at", range.endIso),
      admin
        .from("stock_movements")
        .delete({ count: "exact" })
        .gte("created_at", range.startIso)
        .lt("created_at", range.endIso),
    ]);

    const firstErr = delSales.error || delPo.error || delMov.error;
    if (firstErr) {
      return NextResponse.json({ error: firstErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      deleted: {
        sales_orders: delSales.count ?? 0,
        purchase_orders: delPo.count ?? 0,
        stock_movements: delMov.count ?? 0,
      },
    });
  }

  if (action === "reset_all") {
    const includeMaster = Boolean(body?.includeMaster);
    const confirmText = String(body?.confirmText || "").trim().toUpperCase();

    if (confirmText !== "RESET DATABASE") {
      return NextResponse.json(
        { error: 'Konfirmasi tidak sesuai. Ketik tepat: RESET DATABASE' },
        { status: 400 }
      );
    }

    // Hapus data operasional berurutan (anak ke induk; selalu aman dengan akun owner tetap utuh!)
    const NIL_UUID = "00000000-0000-0000-0000-000000000000";

    const ops = [
      admin.from("order_payments").delete().neq("id", NIL_UUID),
      admin.from("sales_order_items").delete().neq("id", NIL_UUID),
      admin.from("sales_orders").delete().neq("id", NIL_UUID),
      admin.from("purchase_order_items").delete().neq("id", NIL_UUID),
      admin.from("purchase_orders").delete().neq("id", NIL_UUID),
      admin.from("stock_movements").delete().neq("id", NIL_UUID),
    ];

    for (const op of ops) {
      const { error } = await op;
      if (error && error.code !== "PGRST205") {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
    }

    if (includeMaster) {
      const masterOps = [
        admin.from("branch_stocks").delete().neq("branch_id", NIL_UUID),
        admin.from("products").delete().neq("id", NIL_UUID),
        admin.from("categories").delete().neq("id", NIL_UUID),
        admin.from("customers").delete().neq("id", NIL_UUID),
        admin.from("vendors").delete().neq("id", NIL_UUID),
      ];
      for (const op of masterOps) {
        const { error } = await op;
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 500 });
        }
      }
    }

    return NextResponse.json({
      ok: true,
      includeMaster,
    });
  }

  return NextResponse.json({ error: "Aksi tidak dikenali." }, { status: 400 });
}
