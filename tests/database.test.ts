import { all, db, get, run, transaction } from '@/lib/db';
import { getUserById, teamScope } from '@/lib/auth';
import assert from 'node:assert/strict';
import test from 'node:test';

// Ensure DATABASE_URL is set for the test environment
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/stock_test';

test('transaction helper rolls changes back when a workflow fails', async () => {
  await run("INSERT INTO teams(name) VALUES ('rollback-check')");
  assert.throws(() => {
    transaction(async () => {
      await run("UPDATE teams SET description = 'partial change' WHERE name = 'rollback-check'");
      throw new Error('abort');
    });
  });
  const team = await run("SELECT description FROM teams WHERE name = 'rollback-check'") as { description: string | null };
  assert.equal(team.description, null);
});

test('store switching scopes super admins to the selected store', async () => {
  const firstTeam = Number((await run("INSERT INTO teams(name) VALUES ('first-store')")).lastInsertRowid);
  const secondTeam = Number((await run("INSERT INTO teams(name) VALUES ('second-store')")).lastInsertRowid);
  const adminId = Number((await run("INSERT INTO users(name, email, password, current_team_id) VALUES ('Admin', 'admin@test.local', 'hash', ?)", firstTeam)).lastInsertRowid);
  const regularId = Number((await run("INSERT INTO users(name, email, password, current_team_id) VALUES ('Member', 'member@test.local', 'hash', ?)", firstTeam)).lastInsertRowid);
  const superAdminRole = await run("SELECT id FROM roles WHERE name = 'super admin'") as { id: number };
  await run("INSERT INTO model_has_roles(role_id, model_type, model_id) VALUES (?, 'App\\\\Models\\\\User', ?)", superAdminRole.id, adminId);
  await run('INSERT INTO team_user(user_id, team_id) VALUES (?, ?)', adminId, firstTeam);
  await run('INSERT INTO team_user(user_id, team_id) VALUES (?, ?)', regularId, firstTeam);

  await run('UPDATE users SET current_team_id = ? WHERE id = ?', secondTeam, adminId);
  const admin = await getUserById(adminId);
  assert.equal(admin?.current_team_id, secondTeam);
  assert.deepEqual(teamScope(admin!), { sql: 'team_id = ?', values: [secondTeam] });

  await run('UPDATE users SET current_team_id = ? WHERE id = ?', secondTeam, regularId);
  const member = await getUserById(regularId);
  assert.equal(member?.current_team_id, firstTeam);
  assert.deepEqual(teamScope(member!), { sql: 'team_id = ?', values: [firstTeam] });
});
