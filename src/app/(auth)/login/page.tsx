import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Login",
};

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const configured = isSupabaseConfigured();
  return (
    <Suspense>
      <LoginForm configured={configured} />
    </Suspense>
  );
}
