import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminKeyConfigured } from "@/lib/supabase/admin";

function getPeriodRange(mode: string, year: number, month: number) {
  if (mode === "all") {
    return { startIso: null, endIso: null, label: "semua-data" };
  }
  if (mode === "month" && Number.isInteger(year) && year >= 2000 && year <= 2100 && Number.isInteger(month) && month >= 1 && month <= 12) {
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 1, 0, 0, 0));
    const label = `${year}-${String(month).padStart(2, "0")}`;
    return { startIso: start.toISOString(), endIso: end.toISOString(), label };
  }
  if (mode === "year" && Number.isInteger(year) && year >= 2000 && year <= 2100) {
    const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0));
    return { startIso: start.toISOString(), endIso: end.toISOString(), label: String(year) };
  }
  return null;
}

export async function GET(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi di server." },
      { status: 500 }
    );
  }

  // Verifikasi wajib: hanya OWNER aktif yang boleh mengekspor full backup database
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: caller } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!caller || !caller.is_active || caller.role !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: hanya Owner yang dapat membackup database." },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get("mode") || "all";
  const year = Number(url.searchParams.get("year") || new Date().getFullYear());
  const month = Number(url.searchParams.get("month") || new Date().getMonth() + 1);
  const range = getPeriodRange(mode, year, month);
  if (!range) {
    return NextResponse.json(
      { error: "Parameter periode backup tidak valid." },
      { status: 400 }
    );
  }
  const { startIso, endIso, label } = range;

  const admin = createAdminClient();

  let ordersQuery = admin.from("sales_orders").select("*").order("created_at", { ascending: true });
  let poQuery = admin.from("purchase_orders").select("*").order("created_at", { ascending: true });
  let movQuery = admin.from("stock_movements").select("*").order("created_at", { ascending: true });
  let payQuery = admin.from("order_payments").select("*").order("paid_at", { ascending: true });
  let quoQuery = admin.from("quotations").select("*").order("created_at", { ascending: true });
  let payrollQuery = admin.from("payroll_records").select("*").order("created_at", { ascending: true });

  if (startIso && endIso) {
    ordersQuery = ordersQuery.gte("created_at", startIso).lt("created_at", endIso);
    poQuery = poQuery.gte("created_at", startIso).lt("created_at", endIso);
    movQuery = movQuery.gte("created_at", startIso).lt("created_at", endIso);
    payQuery = payQuery.gte("paid_at", startIso).lt("paid_at", endIso);
    quoQuery = quoQuery.gte("created_at", startIso).lt("created_at", endIso);
    if (mode === "month") {
      payrollQuery = payrollQuery.eq("period_year", year).eq("period_month", month);
    } else {
      payrollQuery = payrollQuery.eq("period_year", year);
    }
  }

  const [
    settingsRes,
    branchesRes,
    categoriesRes,
    productsRes,
    stocksRes,
    customersRes,
    vendorsRes,
    ordersRes,
    poRes,
    movRes,
    payRes,
    quoRes,
    salaryCfgRes,
    payrollRes,
  ] = await Promise.all([
    admin.from("store_settings").select("*").eq("id", 1).maybeSingle(),
    admin.from("branches").select("*").order("code", { ascending: true }),
    admin.from("categories").select("*").order("name", { ascending: true }),
    admin.from("products").select("*").order("sku", { ascending: true }),
    admin.from("branch_stocks").select("*"),
    admin.from("customers").select("*").order("code", { ascending: true }),
    admin.from("vendors").select("*").order("code", { ascending: true }),
    ordersQuery,
    poQuery,
    movQuery,
    payQuery,
    quoQuery,
    admin.from("employee_salary_configs").select("*"),
    payrollQuery,
  ]);

  // Pastikan tidak menghasilkan backup parsial diam-diam jika tabel inti gagal dibaca
  const coreErrors = [
    ["store_settings", settingsRes.error],
    ["branches", branchesRes.error],
    ["categories", categoriesRes.error],
    ["products", productsRes.error],
    ["branch_stocks", stocksRes.error],
    ["customers", customersRes.error],
    ["vendors", vendorsRes.error],
    ["sales_orders", ordersRes.error],
    ["purchase_orders", poRes.error],
    ["stock_movements", movRes.error],
  ].filter(([, err]) => Boolean(err));

  if (coreErrors.length > 0) {
    const [tbl, err] = coreErrors[0] as [string, { message: string }];
    return NextResponse.json(
      { error: `Gagal membaca tabel ${tbl}: ${err.message}` },
      { status: 500 }
    );
  }

  const isMissingTable = (err: { code?: string } | null) => err?.code === "PGRST205";

  if (payRes.error && !isMissingTable(payRes.error)) {
    return NextResponse.json({ error: `Gagal membaca order_payments: ${payRes.error.message}` }, { status: 500 });
  }
  if (quoRes.error && !isMissingTable(quoRes.error)) {
    return NextResponse.json({ error: `Gagal membaca quotations: ${quoRes.error.message}` }, { status: 500 });
  }
  if (salaryCfgRes.error && !isMissingTable(salaryCfgRes.error)) {
    return NextResponse.json({ error: `Gagal membaca employee_salary_configs: ${salaryCfgRes.error.message}` }, { status: 500 });
  }
  if (payrollRes.error && !isMissingTable(payrollRes.error)) {
    return NextResponse.json({ error: `Gagal membaca payroll_records: ${payrollRes.error.message}` }, { status: 500 });
  }

  const salesOrders = ordersRes.data ?? [];
  const purchaseOrders = poRes.data ?? [];
  const quotations = quoRes.error ? [] : (quoRes.data ?? []);
  const payrollRecords = payrollRes.error ? [] : (payrollRes.data ?? []);

  const orderIds = salesOrders.map((o) => o.id);
  const poIds = purchaseOrders.map((p) => p.id);
  const quoIds = quotations.map((q) => q.id);
  const payrollIds = payrollRecords.map((p) => p.id);

  // Ambil detail item hanya untuk data pada periode terpilih
  const [orderItemsRes, poItemsRes, quoItemsRes, payrollItemsRes] = await Promise.all([
    orderIds.length > 0
      ? admin.from("sales_order_items").select("*").in("order_id", orderIds)
      : Promise.resolve({ data: [], error: null }),
    poIds.length > 0
      ? admin.from("purchase_order_items").select("*").in("po_id", poIds)
      : Promise.resolve({ data: [], error: null }),
    quoIds.length > 0
      ? admin.from("quotation_items").select("*").in("quotation_id", quoIds)
      : Promise.resolve({ data: [], error: null }),
    payrollIds.length > 0
      ? admin.from("payroll_items").select("*").in("payroll_id", payrollIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (orderItemsRes.error) {
    return NextResponse.json({ error: `Gagal membaca sales_order_items: ${orderItemsRes.error.message}` }, { status: 500 });
  }
  if (poItemsRes.error) {
    return NextResponse.json({ error: `Gagal membaca purchase_order_items: ${poItemsRes.error.message}` }, { status: 500 });
  }

  return NextResponse.json({
    meta: {
      app: "CashierPro-POS",
      exportedAt: new Date().toISOString(),
      mode,
      periodLabel: label,
      storeName: settingsRes.data?.store_name ?? "CashierPro Store",
      currency: settingsRes.data?.currency ?? "Rp",
    },
    tables: {
      store_settings: settingsRes.data ? [settingsRes.data] : [],
      branches: branchesRes.data ?? [],
      categories: categoriesRes.data ?? [],
      products: productsRes.data ?? [],
      branch_stocks: stocksRes.data ?? [],
      customers: customersRes.data ?? [],
      vendors: vendorsRes.data ?? [],
      sales_orders: salesOrders,
      sales_order_items: orderItemsRes.data ?? [],
      order_payments: payRes.error ? [] : (payRes.data ?? []),
      purchase_orders: purchaseOrders,
      purchase_order_items: poItemsRes.data ?? [],
      stock_movements: movRes.data ?? [],
      quotations,
      quotation_items: quoItemsRes.error ? [] : (quoItemsRes.data ?? []),
      employee_salary_configs: salaryCfgRes.error ? [] : (salaryCfgRes.data ?? []),
      payroll_records: payrollRecords,
      payroll_items: payrollItemsRes.error ? [] : (payrollItemsRes.data ?? []),
    },
  });
}
