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
  store_name: "In-Tech",
  currency: "Rp",
  default_tax_rate: 11,
  default_paper_size: "58mm",
  receipt_footer: "Terima kasih telah berbelanja!",
  logo_url: null,
  updated_at: new Date().toISOString(),
};

// Cache ringan in-memory (TTL 30 detik) untuk mengurangi round-trip berulang
// pada data yang jarang berubah (profile, branches, store_settings).
// Validasi JWT server-side (supabase.auth.getUser()) tetap selalu dijalankan!
interface CachedMeta {
  expiresAt: number;
  profile: Profile;
  branches: Branch[];
  settings: StoreSettings;
}

const META_TTL_MS = 30_000;
const metaCache = new Map<string, CachedMeta>();

export function invalidateAppMetaCache(userId?: string) {
  if (userId) metaCache.delete(userId);
  else metaCache.clear();
}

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

  const now = Date.now();
  const cached = metaCache.get(user.id);
  let profile: Profile | null = null;
  let branches: Branch[] = [];
  let settings: StoreSettings = DEFAULT_SETTINGS;

  if (cached && cached.expiresAt > now) {
    profile = cached.profile;
    branches = cached.branches;
    settings = cached.settings;
  } else {
    // Jalankan query profil, cabang, dan pengaturan secara paralel (1 round-trip)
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

    profile = profileData as Profile | null;
    if (!profile || !profile.is_active) {
      metaCache.delete(user.id);
      redirect("/login?error=inactive");
    }

    branches = (branchesData ?? []) as Branch[];
    settings = (settingsData as StoreSettings | null) ?? DEFAULT_SETTINGS;

    metaCache.set(user.id, {
      expiresAt: now + META_TTL_MS,
      profile,
      branches,
      settings,
    });
  }

  if (!profile || !profile.is_active) {
    metaCache.delete(user.id);
    redirect("/login?error=inactive");
  }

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
