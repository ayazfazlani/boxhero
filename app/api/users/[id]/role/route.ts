// PATCH endpoint to assign a role to a user
import { NextResponse } from "next/server";
import { get, run } from "@/lib/db";

const userModelType = "App\\Models\\User";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { role } = await request.json();
    const userId = Number(id);
    if (!Number.isInteger(userId) || typeof role !== "string") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    // Resolve role id
    const roleRecord = (await get(
      "SELECT id FROM roles WHERE name = ? AND guard_name = 'web'",
      role
    )) as { id: number } | undefined;

    if (!roleRecord) {
      return NextResponse.json({ error: "Role not found" }, { status: 404 });
    }

    // Remove any existing roles first, then insert new one
    await run(
      "DELETE FROM model_has_roles WHERE model_type = ? AND model_id = ?",
      userModelType,
      userId
    );
    await run(
      "INSERT INTO model_has_roles(role_id, model_type, model_id) VALUES (?, ?, ?)",
      roleRecord.id,
      userModelType,
      userId
    );

    return NextResponse.json({ success: true, userId, role });
  } catch (e) {
    console.error("[api] assign role failed:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
