import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminKeyConfigured } from "@/lib/supabase/admin";
import { invalidateAppMetaCache } from "@/lib/auth";
import { createUserSchema, updateUserSchema } from "@/lib/validators/schemas";

async function verifyAdminCaller() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const { data: caller } = await supabase
    .from("profiles")
    .select("id, role, branch_id, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!caller || !caller.is_active || !["owner", "admin"].includes(caller.role)) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { caller };
}

export async function POST(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum diatur di server." },
      { status: 500 }
    );
  }

  const auth = await verifyAdminCaller();
  if ("error" in auth) return auth.error;
  const { caller } = auth;

  const body = await request.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  // Admin tidak boleh membuat Owner atau menempatkan user di cabang lain
  if (caller.role === "admin") {
    if (data.role === "owner") {
      return NextResponse.json(
        { error: "Admin tidak memiliki izin membuat akun Owner." },
        { status: 403 }
      );
    }
    data.branch_id = caller.branch_id;
  }

  if (data.role !== "owner" && !data.branch_id) {
    return NextResponse.json(
      { error: "Akun selain Owner wajib ditempatkan pada salah satu cabang." },
      { status: 400 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: data.email.toLowerCase(),
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message ?? "Gagal membuat user di Supabase Auth." },
        { status: 400 }
      );
    }

    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .insert({
        id: created.user.id,
        branch_id: data.role === "owner" ? null : data.branch_id,
        full_name: data.full_name,
        email: data.email.toLowerCase(),
        role: data.role,
        position: data.position,
        phone: data.phone,
        is_active: true,
      })
      .select("*, branches(id, code, name)")
      .single();

    if (profErr) {
      // Rollback auth user jika gagal insert profile
      await admin.auth.admin.deleteUser(created.user.id);
      return NextResponse.json({ error: profErr.message }, { status: 400 });
    }

    return NextResponse.json({ user: profile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  if (!isAdminKeyConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SERVICE_ROLE_KEY belum diatur di server." },
      { status: 500 }
    );
  }

  const auth = await verifyAdminCaller();
  if ("error" in auth) return auth.error;
  const { caller } = auth;

  const body = await request.json().catch(() => null);
  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();

  const { data: target } = await admin
    .from("profiles")
    .select("*")
    .eq("id", data.id)
    .maybeSingle();

  if (!target) {
    return NextResponse.json({ error: "User tidak ditemukan." }, { status: 404 });
  }

  if (caller.role === "admin") {
    if (target.role === "owner" || target.branch_id !== caller.branch_id) {
      return NextResponse.json(
        { error: "Admin hanya dapat mengelola karyawan di cabangnya sendiri." },
        { status: 403 }
      );
    }
    if (data.role === "owner") {
      return NextResponse.json(
        { error: "Admin tidak dapat menaikkan role menjadi Owner." },
        { status: 403 }
      );
    }
    if (data.branch_id !== undefined && data.branch_id !== caller.branch_id) {
      return NextResponse.json(
        { error: "Admin tidak dapat memindahkan karyawan ke cabang lain." },
        { status: 403 }
      );
    }
  }

  // Pastikan jika role diturunkan dari owner ke non-owner, branch_id wajib tersedia
  const nextRole = data.role ?? target.role;
  const nextBranchId =
    nextRole === "owner" ? null : (data.branch_id ?? target.branch_id);
  if (nextRole !== "owner" && !nextBranchId) {
    return NextResponse.json(
      { error: "Akun selain Owner wajib ditempatkan pada salah satu cabang." },
      { status: 400 }
    );
  }

  // Cegah menonaktifkan diri sendiri
  if (data.id === caller.id && data.is_active === false) {
    return NextResponse.json(
      { error: "Anda tidak dapat menonaktifkan akun sendiri." },
      { status: 400 }
    );
  }

  const profileUpdates: Record<string, unknown> = {};
  if (data.full_name !== undefined) profileUpdates.full_name = data.full_name;
  if (data.role !== undefined) {
    profileUpdates.role = data.role;
    if (data.role === "owner") profileUpdates.branch_id = null;
  }
  if (data.branch_id !== undefined && data.role !== "owner") {
    profileUpdates.branch_id = data.branch_id;
  }
  if (data.position !== undefined) profileUpdates.position = data.position;
  if (data.phone !== undefined) profileUpdates.phone = data.phone;
  if (data.is_active !== undefined) profileUpdates.is_active = data.is_active;

  const { data: updated, error: updErr } = await admin
    .from("profiles")
    .update(profileUpdates)
    .eq("id", data.id)
    .select("*, branches(id, code, name)")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  // Sinkron ban status / reset password di Supabase Auth
  const authUpdates: { ban_duration?: string; password?: string } = {};
  if (data.is_active === false) authUpdates.ban_duration = "876000h";
  if (data.is_active === true) authUpdates.ban_duration = "none";
  if (data.new_password && data.new_password.length >= 6) {
    authUpdates.password = data.new_password;
  }

  if (Object.keys(authUpdates).length > 0) {
    const { error: authErr } = await admin.auth.admin.updateUserById(
      data.id,
      authUpdates
    );
    if (authErr) {
      return NextResponse.json({ error: authErr.message }, { status: 400 });
    }
  }

  invalidateAppMetaCache(data.id);
  return NextResponse.json({ user: updated });
}
