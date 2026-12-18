import { NextResponse } from "next/server";
import { verifySaasEmail } from "@/lib/saas-onboarding";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const token =
      body && typeof body === "object" && !Array.isArray(body) &&
      "token" in body && typeof body.token === "string"
        ? body.token
        : "";
    if (!await verifySaasEmail(token)) {
      return NextResponse.json(
        { error: "This verification link is invalid, expired, or already used." },
        { status: 422, headers: { "cache-control": "no-store" } }
      );
    }
    return NextResponse.json(
      { message: "Email verified. Your free Starter plan remains active with no trial expiration." },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "This verification link is invalid." },
        { status: 400, headers: { "cache-control": "no-store" } }
      );
    }
    console.error("[saas auth verify] request failed:", error);
    return NextResponse.json(
      { error: "We could not verify your account. Please try again." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}
