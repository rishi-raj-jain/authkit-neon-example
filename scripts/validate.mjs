// Signs in the seeded users with real AuthKit access tokens and checks the
// claims and the Neon Data API row-level security policies.
//
//   node --env-file=.env.local scripts/validate.mjs <label>
//
// Run it once before you add the JWT template and once after, then compare the
// results. Writes validation/<label>.json. No tokens are written or printed.
import { mkdir, writeFile } from 'node:fs/promises';
import { WorkOS } from '@workos-inc/node';
import { decodeJwt } from 'jose';

const label = process.argv[2] ?? 'run';
const workos = new WorkOS(process.env.WORKOS_API_KEY);
const clientId = process.env.WORKOS_CLIENT_ID;
const password = process.env.SEED_USER_PASSWORD;
const api = process.env.NEON_DATA_API_URL;

const USERS = {
  admin: 'ada.admin@northwind.example',
  member: 'max.member@northwind.example',
  otherOrg: 'cleo.member@contoso.example',
};

async function signIn(email) {
  const { accessToken } = await workos.userManagement.authenticateWithPassword({
    clientId,
    email,
    password,
  });
  return accessToken;
}

async function rest(token, method, path, body) {
  const res = await fetch(`${api}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

const report = { label, ranAt: new Date().toISOString(), claims: {}, checks: [] };
const check = (name, pass, detail) => {
  report.checks.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `\n      ${JSON.stringify(detail)}` : ''}`);
};

const tokens = {};
for (const [who, email] of Object.entries(USERS)) {
  tokens[who] = await signIn(email);
  const c = decodeJwt(tokens[who]);
  // These are the fields withAuth() in @workos-inc/authkit-nextjs reads from the token.
  report.claims[who] = {
    email,
    org_id: c.org_id,
    role: c.role,
    roles: c.roles,
    permissions: c.permissions,
    user_role: c.user_role,
    pg_role: c.pg_role,
    other_claims: Object.keys(c)
      .filter((k) => !['iss', 'sub', 'sid', 'jti', 'exp', 'iat', 'org_id', 'role', 'roles', 'permissions', 'entitlements', 'feature_flags', 'user_role', 'pg_role'].includes(k))
      .sort(),
  };
}
console.log(`\n== ${label}: access token claims ==`);
console.table(
  Object.fromEntries(
    Object.entries(report.claims).map(([who, c]) => [
      who,
      { role: c.role, roles: JSON.stringify(c.roles), user_role: c.user_role ?? '', pg_role: c.pg_role ?? '' },
    ]),
  ),
);

console.log(`\n== ${label}: Neon Data API ==`);
const read = await rest(tokens.member, 'GET', '/notes?select=id');
check('member can read notes through the Data API', read.status === 200, read.status === 200 ? undefined : read);

if (read.status === 200) {
  const stamp = Date.now();
  const a = await rest(tokens.admin, 'POST', '/notes', { body: `admin note ${stamp}` });
  const m = await rest(tokens.member, 'POST', '/notes', { body: `member note ${stamp}` });
  const o = await rest(tokens.otherOrg, 'POST', '/notes', { body: `contoso note ${stamp}` });
  check('each user can insert a note', [a, m, o].every((r) => r.status === 201), [a.status, m.status, o.status]);

  const spoof = await rest(tokens.member, 'POST', '/notes', { body: 'spoofed', org_id: report.claims.otherOrg.org_id });
  check('member cannot insert a note into another organization', spoof.status >= 400, spoof.status);

  const memberView = (await rest(tokens.member, 'GET', '/notes?select=id,org_id')).body;
  const otherView = (await rest(tokens.otherOrg, 'GET', '/notes?select=id,org_id')).body;
  check(
    'each organization sees only its own notes',
    memberView.every((n) => n.org_id === report.claims.member.org_id) &&
      otherView.every((n) => n.org_id === report.claims.otherOrg.org_id) &&
      memberView.some((n) => n.id === a.body[0].id) &&
      !otherView.some((n) => n.id === a.body[0].id),
  );

  const memberDeletesAdmin = await rest(tokens.member, 'DELETE', `/notes?id=eq.${a.body[0].id}`);
  check('member cannot delete the admin note', Array.isArray(memberDeletesAdmin.body) && memberDeletesAdmin.body.length === 0, memberDeletesAdmin.body);

  const adminDeletesMember = await rest(tokens.admin, 'DELETE', `/notes?id=eq.${m.body[0].id}`);
  check('admin can delete the member note (policy reads roles)', Array.isArray(adminDeletesMember.body) && adminDeletesMember.body.length === 1, adminDeletesMember.body);

  const otherDeletes = await rest(tokens.otherOrg, 'DELETE', `/notes?id=eq.${a.body[0].id}`);
  check('another organization cannot delete the note', Array.isArray(otherDeletes.body) && otherDeletes.body.length === 0, otherDeletes.body);

  // Clean up the notes this run created.
  await rest(tokens.admin, 'DELETE', `/notes?id=eq.${a.body[0].id}`);
  await rest(tokens.otherOrg, 'DELETE', `/notes?id=eq.${o.body[0].id}`);
}

await mkdir('validation', { recursive: true });
await writeFile(`validation/${label}.json`, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\nWrote validation/${label}.json`);
