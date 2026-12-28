import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/utils";

/**
 * Mengecek apakah request memiliki cookie auth Supabase dan apakah access token
 * masih berlaku > 120 detik (hanya untuk menghindari double round-trip getUser()
 * di middleware; validasi JWT ke Supabase Auth server tetap WAJIB dijalankan
 * di getAppContext() / Route Handler!).
 */
function inspectAuthCookie(request: NextRequest): { hasCookie: boolean; needsRefresh: boolean } {
  const authCookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));

  if (authCookies.length === 0) {
    return { hasCookie: false, needsRefresh: false };
  }

  try {
    // Gabungkan cookie chunked (sb-xxx-auth-token.0, .1, ...) bila ada
    const baseCookie = authCookies.find((c) => c.name.endsWith("-auth-token"));
    let raw = baseCookie
      ? baseCookie.value
      : authCookies
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => c.value)
          .join("");

    // Tangani URL-encoding jika cookie di-encode oleh browser/library
    try {
      raw = decodeURIComponent(raw);
    } catch {
      // biarkan raw apa adanya
    }

    if (raw.startsWith("base64-")) {
      // Konversi base64url (- dan _) ke base64 standar + padding agar atob() tidak gagal
      const b64 = raw.slice(7).replace(/-/g, "+").replace(/_/g, "/");
      const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
      raw = atob(padded);
    }

    const parsed = JSON.parse(raw);
    const expiresAt = Number(parsed?.expires_at ?? 0);
    if (!expiresAt) return { hasCookie: true, needsRefresh: true };

    const secondsLeft = expiresAt - Math.floor(Date.now() / 1000);
    return { hasCookie: true, needsRefresh: secondsLeft < 120 };
  } catch {
    return { hasCookie: true, needsRefresh: true };
  }
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  const isLoginPage = pathname.startsWith("/login");
  const isApiRoute = pathname.startsWith("/api/");
  const isPublicCatalog = pathname === "/katalog" || pathname.startsWith("/katalog/");

  // Halaman katalog & pricelist publik dapat dibuka pelanggan tanpa login
  if (isPublicCatalog) {
    return supabaseResponse;
  }

  if (!isSupabaseConfigured()) {
    if (!isLoginPage && !isApiRoute) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Untuk API route, auth divalidasi penuh di dalam route handler
  if (isApiRoute) {
    return supabaseResponse;
  }

  const { hasCookie, needsRefresh } = inspectAuthCookie(request);

  // Tidak ada cookie auth sama sekali → redirect instan (0ms, tanpa network call)
  if (!hasCookie) {
    if (!isLoginPage) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Token masih segar (> 2 menit): lewati network call duplikat di middleware.
  // Validasi JWT server-side & cek is_active tetap dijalankan di getAppContext()!
  if (!needsRefresh && !isLoginPage) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && !isLoginPage) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && isLoginPage && !request.nextUrl.searchParams.has("error")) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
