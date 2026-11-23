import { NextResponse } from "next/server";
import { clearSaasSession } from "@/lib/saas-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  await clearSaasSession();
  return NextResponse.json(
    { message: "Signed out." },
    { headers: { "cache-control": "no-store" } }
  );
}
