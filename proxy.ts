import { authkitProxy } from '@workos-inc/authkit-nextjs';

// Keeps the AuthKit session cookie fresh so withAuth() and the access token
// passed to the Neon Data API stay valid.
export default authkitProxy();

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
