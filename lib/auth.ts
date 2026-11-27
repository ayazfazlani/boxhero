import { get, all } from "@/lib/db";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";

const cookieName = "stock_session";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) {
    throw new Error("SESSION_SECRET must be set to at least 32 characters.");
  }
  return new TextEncoder().encode(value);
}

const userModelType = "App\\Models\\User";

export type AppUser = {
  id: number;
  name: string;
  email: string;
  current_team_id: number | null;
  roles: string[];
  permissions: string[];
  team_ids: number[];
};

export async function getUserById(id: number): Promise<AppUser | null> {
  const record = (await get(
    "SELECT id, name, email, current_team_id FROM users WHERE id = ?",
    id
  ).catch(() => null)) as any;
  if (!record) return null;

  let roles: { name: string }[] = [];
  try {
    roles = (await all(
      `SELECT r.name FROM roles r
       JOIN model_has_roles mr ON mr.role_id = r.id
       WHERE mr.model_id = ? AND mr.model_type = ?`,
      id,
      userModelType
    )) as { name: string }[];
  } catch {
    roles = [];
  }

  let permissions: { name: string }[] = [];
  try {
    permissions = (await all(
      `SELECT DISTINCT p.name FROM permissions p
       LEFT JOIN role_has_permissions rp ON rp.permission_id = p.id
       LEFT JOIN model_has_roles mr ON mr.role_id = rp.role_id
       LEFT JOIN model_has_permissions mp ON mp.permission_id = p.id
       WHERE (mr.model_id = ? AND mr.model_type = ?)
          OR (mp.model_id = ? AND mp.model_type = ?)`,
      id,
      userModelType,
      id,
      userModelType
    )) as { name: string }[];
  } catch {
    permissions = [];
  }

  let teams: { team_id: number | string }[] = [];
  try {
    teams = (await all(
      "SELECT team_id FROM team_user WHERE user_id = ?",
      id
    )) as { team_id: number | string }[];
  } catch {
    teams = [];
  }
  const teamIds = [...new Set(teams.map((t) => Number(t.team_id)))];
  const isSuperAdmin = roles.some((r) => r.name === "super admin");

  const recordTeamId =
    record.current_team_id === null || record.current_team_id === undefined
      ? null
      : Number(record.current_team_id);

  let currentTeamId: number | null = null;
  if (recordTeamId !== null) {
    const allowed =
      teamIds.includes(recordTeamId) ||
      (isSuperAdmin &&
        Boolean(await get("SELECT 1 FROM teams WHERE id = ?", recordTeamId)));
    currentTeamId = allowed ? recordTeamId : (teamIds[0] ?? null);
  } else {
    currentTeamId = teamIds[0] ?? null;
  }

  return {
    ...record,
    id: Number(record.id),
    current_team_id: currentTeamId,
    roles: roles.map((r) => r.name),
    permissions: permissions.map((p) => p.name),
    team_ids: teamIds,
  };
}

export async function createSession(userId: number | string) {
  const id = Number(userId);
  if (!Number.isInteger(id)) throw new Error("Invalid user id for session.");

  const token = await new SignJWT({ userId: id })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(id))
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  const cookieStore = await cookies();
  cookieStore.set(cookieName, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(cookieName);
}

export async function currentUser(): Promise<AppUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const userId = Number(payload.userId ?? payload.sub);
    if (!Number.isInteger(userId)) {
      console.error("[auth] bad session payload:", payload);
      return null;
    }
    const user = await getUserById(userId);
    if (!user) console.error("[auth] user not found, id =", userId);
    return user;
  } catch (error) {
    console.error("[auth] currentUser failed:", error);
    return null;
  }
}

export function hasRole(user: AppUser, role: string) {
  return user.roles.includes("super admin") || user.roles.includes(role);
}

export function can(user: AppUser, permission: string) {
  return hasRole(user, "super admin") || user.permissions.includes(permission);
}

export function requirePermission(user: AppUser, permission: string) {
  if (!can(user, permission)) {
    throw new Response("Forbidden", { status: 403 });
  }
}

export function canAccessTeam(user: AppUser, teamId: number | null) {
  return (
    hasRole(user, "super admin") ||
    (teamId === null
      ? user.current_team_id === null
      : user.team_ids.includes(teamId))
  );
}

export function teamScope(user: AppUser, column = "team_id") {
  if (hasRole(user, "super admin") && user.current_team_id === null) {
    return { sql: "1 = 1", values: [] as (number | null)[] };
  }
  if (user.current_team_id === null) {
    return { sql: `${column} IS NULL`, values: [] as (number | null)[] };
  }
  return { sql: `${column} = ?`, values: [user.current_team_id] };
}