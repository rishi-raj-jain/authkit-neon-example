import { NeonPostgrestClient, fetchWithToken } from '@neon/postgrest-js';

// A Data API client that sends the signed-in user's AuthKit access token.
// Neon checks the token against the WorkOS JWKS URL, switches to the Postgres
// role in the token's pg_role claim (the Data API's JWT role claim key), and
// applies row-level security as that user.
export function dataApi(accessToken: string) {
  return new NeonPostgrestClient({
    dataApiUrl: process.env.NEON_DATA_API_URL!,
    options: { global: { fetch: fetchWithToken(async () => accessToken) } },
  });
}
