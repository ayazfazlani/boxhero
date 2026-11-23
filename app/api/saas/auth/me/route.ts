import { NextResponse } from "next/server";
import { currentSaasUser } from "@/lib/saas-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await currentSaasUser();
    if (!user) {
      return NextResponse.json(
        { error: "Sign in to your business account." },
        { status: 401, headers: { "cache-control": "no-store" } }
      );
    }
    return NextResponse.json(
      { user },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (error) {
    console.error("[saas auth me] request failed:", error);
    return NextResponse.json(
      { error: "We could not load your account." },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
}
