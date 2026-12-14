# AuthKit + Neon example

A Next.js app that signs users in with [WorkOS AuthKit](https://workos.com/docs/authkit) and reads and writes Postgres through the [Neon Data API](https://neon.com/docs/data-api/overview). [Row-level security](https://neon.com/docs/guides/row-level-security) policies use the AuthKit access token to scope every note to the user's organization and to let organization admins delete any note.

## How it works

1. AuthKit signs the user in and issues an access token with `sub`, `org_id`, `role`, and `roles` claims. A JWT template adds `"pg_role": "authenticated"`.
2. The app sends that token to the Neon Data API in the `Authorization` header.
3. Neon checks the token against the WorkOS JWKS URL, switches to the Postgres role named in `pg_role`, and runs the query with row-level security.

Neon reads the Postgres role from the claim set as the Data API's **JWT role claim key**. The default is `$.role`, but AuthKit already uses `role` for the organization role (`member`, `admin`), and no Postgres role has that name. This example sets the key to `$.pg_role`, so the template only adds a claim. `role`, `roles`, and `withAuth()` keep their AuthKit values.

> [!NOTE]
> A WorkOS environment has one JWT template, and it applies to every access token the environment issues. If your environment already has a template, add `pg_role` to it instead of replacing it.

## Set up

### 1. WorkOS

1. In the [WorkOS dashboard](https://dashboard.workos.com), copy your **Client ID** and **API key**.
2. Under **Redirects**, add `http://localhost:3000/callback` as a redirect URI and set a sign-out redirect.
3. Under **Authentication > JWT Template**, add the `pg_role` claim from [`workos/jwt-template.json`](workos/jwt-template.json):

   ```json
   {
     "pg_role": "authenticated"
   }
   ```

### 2. Neon

1. Enable the Data API with WorkOS as the authentication provider and `pg_role` as the role claim. Replace `<project-id>` and `<WORKOS_CLIENT_ID>`:

   ```bash
   neon data-api create \
     --project-id <project-id> \
     --database neondb \
     --auth-provider external \
     --provider-name WorkOS \
     --jwks-url https://api.workos.com/sso/jwks/<WORKOS_CLIENT_ID> \
     --jwt-role-claim-key '$.pg_role' \
     --add-default-grants
   ```

   If the Data API is already enabled, change the role claim key instead:

   ```bash
   neon data-api update --project-id <project-id> --jwt-role-claim-key '$.pg_role'
   ```

2. Link this directory to the project and create the table and policies from [`sql/schema.sql`](sql/schema.sql):

   ```bash
   neon link --project-id <project-id>
   neon psql -- -f sql/schema.sql
   ```

   `neon link` writes `NEON_DATA_API_URL` and the database connection strings to `.env.local`.

### 3. The app

Add the WorkOS values from [`.env.example`](.env.example) to `.env.local`, then start the app:

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in. Users without an organization see no notes, because every policy compares rows to the token's `org_id` claim.

## Organization roles in policies

Policies read the AuthKit claims with `auth.session()`. The delete policy lets admins delete any note in their organization:

```sql
OR (SELECT auth.session()->'roles') ? 'admin'
```

`roles` lists every organization role, so the check also works when a user has more than one role. In the app, `withAuth().roles` holds the same values.

## Test without the browser

`scripts/seed-workos.mjs` creates two organizations and three password users. `scripts/validate.mjs` signs them in with the WorkOS API, prints the token claims, and checks each row-level security policy through the Data API. Set `SEED_USER_PASSWORD` in `.env.local` first.

```bash
node --env-file=.env.local scripts/seed-workos.mjs
node --env-file=.env.local scripts/validate.mjs check
```

Each run writes `validation/<label>.json`. The run never writes or prints tokens.

## Files

| File | Purpose |
| --- | --- |
| `proxy.ts` | AuthKit session handling for every route |
| `app/page.tsx` | Lists notes through the Data API and shows the AuthKit roles |
| `app/actions.ts` | Adds and deletes notes; row-level security decides what succeeds |
| `lib/neon.ts` | Data API client that sends the AuthKit access token |
| `sql/schema.sql` | Table, grants, and row-level security policies |
| `workos/jwt-template.json` | The WorkOS JWT template |
