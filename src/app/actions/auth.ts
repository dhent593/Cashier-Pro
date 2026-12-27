"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { invalidateAppMetaCache } from "@/lib/auth";

export async function signOutAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) invalidateAppMetaCache(user.id);
  await supabase.auth.signOut();
  const cookieStore = await cookies();
  cookieStore.delete("active_branch_id");
  redirect("/login");
}

export async function invalidateAppMetaAction() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };
  invalidateAppMetaCache();
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function setActiveBranchAction(branchId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "owner") {
    return { error: "Hanya Owner yang dapat berpindah cabang." };
  }

  const { data: branch } = await supabase
    .from("branches")
    .select("id")
    .eq("id", branchId)
    .maybeSingle();

  if (!branch) {
    return { error: "Cabang tidak valid atau tidak ditemukan." };
  }

  const cookieStore = await cookies();
  cookieStore.set("active_branch_id", branch.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });

  invalidateAppMetaCache(user.id);
  revalidatePath("/", "layout");
  return { ok: true };
}
