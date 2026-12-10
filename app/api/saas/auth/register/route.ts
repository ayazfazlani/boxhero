import { NextResponse } from "next/server";
import {
  assertSaasSessionConfiguration,
} from "@/lib/saas-auth";
import {
  createSaasAccount,
  OnboardingError,
  parseOnboardingInput,
} from "@/lib/saas-onboarding";
import { createSaasSession } from "@/lib/saas-auth";
import { sendSaasVerificationEmail } from "@/lib/saas-mail";
import { saasDatabaseSetupError } from "@/lib/saas-errors";
import { isDevelopmentSaasSuperAdmin } from "@/lib/saas-platform-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    assertSaasSessionConfiguration();
    const body: unknown = await request.json();
    const input = parseOnboardingInput(body);
    const account = await createSaasAccount(input);
    let verificationEmailSent = false;
    if (account.verificationRequired) {
      try {
        await sendSaasVerificationEmail(input.email, account.verificationToken);
        verificationEmailSent = true;
      } catch (error) {
        console.error("[saas auth register] verification email delivery failed:", error);
      }
    }
    await createSaasSession(account.userId, account.organizationId);
    return NextResponse.json(
      {
        accountCreated: true,
        verificationRequired: account.verificationRequired,
        verificationEmailSent,
        isPlatformAdmin: isDevelopmentSaasSuperAdmin(input.email),
        tenantSubdomain: account.tenantSubdomain,
        message: account.verificationRequired
          ? verificationEmailSent
            ? "Your account is ready. You can start setting up your business now; verify your email to activate your 14-day trial."
            : "Your account is ready. You can start setting up your business now; resend the verification email from your workspace to activate your 14-day trial."
          : "Your account was created and activated for development.",
      },
      { status: 201, headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof OnboardingError) {
      return NextResponse.json(
        { accountCreated: false, error: error.message },
        { status: error.status, headers: { "cache-control": "no-store" } }
      );
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { accountCreated: false, error: "Enter valid account details." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    const setupError = saasDatabaseSetupError(error);
    if (setupError) {
      console.error("[saas auth register] database is not ready:", error);
      return NextResponse.json(
        { accountCreated: false, error: setupError },
        { status: 503, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas auth register] request failed:", error);
    return NextResponse.json(
      { accountCreated: false, error: "Account not created: we could not save your account. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}
