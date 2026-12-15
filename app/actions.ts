'use server';

import { signOut, withAuth } from '@workos-inc/authkit-nextjs';
import { revalidatePath } from 'next/cache';
import { dataApi } from '@/lib/neon';

// org_id and user_id default to the token's org_id and sub claims in Postgres,
// and the insert policy rejects any other values, so the app never sends them.
export async function addNote(formData: FormData) {
  const { accessToken } = await withAuth({ ensureSignedIn: true });
  const body = String(formData.get('body') ?? '').trim();
  if (!body) return;
  const { error } = await dataApi(accessToken).from('notes').insert({ body });
  if (error) throw new Error(error.message);
  revalidatePath('/');
}

// Row-level security decides whether the delete goes through: authors can
// delete their own notes and organization admins can delete any note.
export async function deleteNote(formData: FormData) {
  const { accessToken } = await withAuth({ ensureSignedIn: true });
  const { error } = await dataApi(accessToken)
    .from('notes')
    .delete()
    .eq('id', Number(formData.get('id')));
  if (error) throw new Error(error.message);
  revalidatePath('/');
}

// Return to this app's origin (for example http://localhost:3000) after sign-out.
// Add the origin as a sign-out redirect in the WorkOS dashboard.
export async function signOutAction() {
  await signOut({ returnTo: new URL(process.env.NEXT_PUBLIC_WORKOS_REDIRECT_URI!).origin });
}
