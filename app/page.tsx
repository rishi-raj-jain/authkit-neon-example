import { Suspense } from 'react';
import { withAuth } from '@workos-inc/authkit-nextjs';
import { addNote, deleteNote, signOutAction } from './actions';
import { dataApi } from '@/lib/neon';

type Note = { id: number; body: string; user_id: string; created_at: string };

export default function Home() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-xl p-8">Loading…</main>}>
      <NotesPage />
    </Suspense>
  );
}

// withAuth() reads the session cookie, so this part renders per request.
async function NotesPage() {
  const { user, accessToken, organizationId, role, roles } = await withAuth();

  if (!user) {
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="text-2xl font-semibold">AuthKit + Neon example</h1>
        <p className="mt-2 text-neutral-600">
          Sign in with AuthKit to read and write notes for your organization through the Neon Data
          API.
        </p>
        <a href="/sign-in" className="mt-6 inline-block rounded bg-black px-4 py-2 text-white">
          Sign in
        </a>
      </main>
    );
  }

  // The JWT template only adds pg_role, so role and roles still hold the
  // organization role. roles lists every role when a user has more than one.
  const isAdmin = roles?.includes('admin') ?? false;
  const { data: notes, error } = organizationId
    ? await dataApi(accessToken)
        .from('notes')
        .select('id, body, user_id, created_at')
        .order('created_at', { ascending: false })
        .returns<Note[]>()
    : { data: [] as Note[], error: null };

  return (
    <main className="mx-auto max-w-xl p-8">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Notes</h1>
        <form action={signOutAction}>
          <button className="text-sm underline">Sign out</button>
        </form>
      </header>

      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-neutral-500">User</dt>
        <dd>{user.email}</dd>
        <dt className="text-neutral-500">Organization</dt>
        <dd>{organizationId ?? 'none'}</dd>
        <dt className="text-neutral-500">withAuth().roles</dt>
        <dd data-testid="org-role">{roles?.join(', ') || 'none'}</dd>
        <dt className="text-neutral-500">withAuth().role</dt>
        <dd data-testid="with-auth-role">{role ?? 'none'}</dd>
      </dl>

      {!organizationId ? (
        <p className="mt-6 text-neutral-600">
          Join an organization to see notes. The policies filter rows by the token&apos;s org_id
          claim.
        </p>
      ) : (
        <>
          <form action={addNote} className="mt-6 flex gap-2">
            <input
              name="body"
              required
              maxLength={500}
              placeholder="Write a note for your organization"
              className="flex-1 rounded border px-3 py-2"
            />
            <button className="rounded bg-black px-4 py-2 text-white">Add</button>
          </form>

          {error && <p className="mt-4 text-red-600">Data API error: {error.message}</p>}

          <ul className="mt-6 divide-y">
            {notes?.map((note) => (
              <li key={note.id} className="flex items-start justify-between gap-4 py-3">
                <div>
                  <p>{note.body}</p>
                  <p className="text-xs text-neutral-500">
                    {note.user_id === user.id ? 'You' : note.user_id} ·{' '}
                    {new Date(note.created_at).toLocaleString()}
                  </p>
                </div>
                {(note.user_id === user.id || isAdmin) && (
                  <form action={deleteNote}>
                    <input type="hidden" name="id" value={note.id} />
                    <button className="text-sm text-red-600 underline">Delete</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
