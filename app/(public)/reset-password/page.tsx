import { AuthForm } from "@/components/AuthForm";
import { SaasPasswordResetForm } from "@/components/SaasPasswordResetForm";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; email?: string }> }) {
  const { token = "", email = "" } = await searchParams;
  if (email) return <AuthForm mode="reset" token={token} initialEmail={email} />;
  return <SaasPasswordResetForm mode="reset" token={token} />;
}
