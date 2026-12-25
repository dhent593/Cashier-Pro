import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const configured = isSupabaseConfigured();
  return (
    <Suspense>
      <LoginForm configured={configured} />
    </Suspense>
  );
}
