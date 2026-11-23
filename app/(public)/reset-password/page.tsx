import { AuthForm } from "@/components/AuthForm";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string; email?: string }> }) {
  const { token = "", email = "" } = await searchParams;
  return <AuthForm mode="reset" token={token} initialEmail={email} />;
}
