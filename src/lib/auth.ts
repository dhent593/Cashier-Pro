import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/utils";
import type { Branch, Profile, StoreSettings, UserRole } from "@/types/database";

export interface AppUserContext {
  userId: string;
  profile: Profile;
  branches: Branch[];
  activeBranchId: string | null;
  activeBranch: Branch | null;
  settings: StoreSettings;
}

const DEFAULT_SETTINGS: StoreSettings = {
  id: 1,
  store_name: "CashierPro Store",
  currency: "Rp",
  default_tax_rate: 11,
  default_paper_size: "58mm",
  receipt_footer: "Terima kasih telah berbelanja!",
  logo_url: null,
  updated_at: new Date().toISOString(),
};

// React.cache() memastikan layout.tsx dan page.tsx dalam 1 request hanya memanggil Supabase SEKALI.
export const getAppContext = cache(async (): Promise<AppUserContext> => {
  if (!isSupabaseConfigured()) {
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Jalankan query profil, cabang, dan pengaturan secara paralel (1 round-trip, bukan 3 berurutan)
  const [{ data: profileData }, { data: branchesData }, { data: settingsData }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("*, branches(id, code, name)")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.from("branches").select("*").order("code", { ascending: true }),
      supabase.from("store_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

  const profile = profileData as Profile | null;
  if (!profile || !profile.is_active) {
    redirect("/login?error=inactive");
  }

  const branches = (branchesData ?? []) as Branch[];
  const settings = (settingsData as StoreSettings | null) ?? DEFAULT_SETTINGS;

  let activeBranchId: string | null = profile.branch_id;
  if (profile.role === "owner") {
    const cookieStore = await cookies();
    const saved = cookieStore.get("active_branch_id")?.value;
    if (saved && branches.some((b) => b.id === saved)) {
      activeBranchId = saved;
    } else if (branches.length > 0) {
      activeBranchId = branches[0].id;
    }
  }

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0] ?? null;

  return {
    userId: user.id,
    profile,
    branches,
    activeBranchId: activeBranch?.id ?? null,
    activeBranch,
    settings,
  };
});

export async function requireRole(allowed: UserRole[]): Promise<AppUserContext> {
  const ctx = await getAppContext();
  if (!allowed.includes(ctx.profile.role)) {
    redirect("/?forbidden=1");
  }
  return ctx;
}
