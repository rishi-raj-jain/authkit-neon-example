// Creates two organizations and three password users in your WorkOS
// environment so you can test row-level security without the hosted sign-in UI.
//
//   node --env-file=.env.local scripts/seed-workos.mjs
//
// Safe to run more than once: it reuses organizations and users by name and email.
import { WorkOS } from '@workos-inc/node';

const workos = new WorkOS(process.env.WORKOS_API_KEY);
const password = process.env.SEED_USER_PASSWORD;
if (!password) throw new Error('Set SEED_USER_PASSWORD in .env.local');

// WorkOS seeds every environment with a member role. The admin role isn't
// guaranteed, so create it when it's missing. The delete policy checks for it.
async function ensureRole(slug, name) {
  try {
    await workos.authorization.getEnvironmentRole(slug);
  } catch (error) {
    if (error?.status !== 404) throw error;
    await workos.authorization.createEnvironmentRole({ slug, name });
    console.log(`Created the ${slug} role`);
  }
}

await ensureRole('admin', 'Admin');

export const SEED = [
  { org: 'Northwind (AuthKit + Neon example)', email: 'ada.admin@northwind.example', role: 'admin' },
  { org: 'Northwind (AuthKit + Neon example)', email: 'max.member@northwind.example', role: 'member' },
  { org: 'Contoso (AuthKit + Neon example)', email: 'cleo.member@contoso.example', role: 'member' },
];

async function findOrCreateOrg(name) {
  const { data } = await workos.organizations.listOrganizations({ limit: 100 });
  return data.find((o) => o.name === name) ?? (await workos.organizations.createOrganization({ name }));
}

async function findOrCreateUser(email) {
  const { data } = await workos.userManagement.listUsers({ email });
  if (data[0]) return data[0];
  return workos.userManagement.createUser({ email, password, emailVerified: true });
}

for (const { org, email, role } of SEED) {
  const organization = await findOrCreateOrg(org);
  const user = await findOrCreateUser(email);
  const { data: memberships } = await workos.userManagement.listOrganizationMemberships({
    userId: user.id,
    organizationId: organization.id,
  });
  if (!memberships.length) {
    await workos.userManagement.createOrganizationMembership({
      userId: user.id,
      organizationId: organization.id,
      roleSlug: role,
    });
  }
  console.log(`${email.padEnd(32)} ${role.padEnd(7)} ${organization.name} (${organization.id})`);
}
