-- Run in the Neon SQL Editor after you enable the Data API with WorkOS as the
-- authentication provider and $.pg_role as the JWT role claim key.
-- auth.user_id() returns the token's sub claim and auth.session() returns all
-- of its claims.

CREATE TABLE public.notes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id text NOT NULL DEFAULT (auth.session()->>'org_id'),
  user_id text NOT NULL DEFAULT (auth.user_id()),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

-- Members see every note in the organization they signed in to.
CREATE POLICY "members read their organization's notes" ON public.notes
  FOR SELECT TO authenticated
  USING (org_id = (SELECT auth.session()->>'org_id'));

-- Members can only add notes as themselves, in their own organization.
CREATE POLICY "members add notes to their organization" ON public.notes
  FOR INSERT TO authenticated
  WITH CHECK (
    org_id = (SELECT auth.session()->>'org_id')
    AND user_id = (SELECT auth.user_id())
  );

-- Authors delete their own notes. Organization admins delete any note.
-- roles is the AuthKit claim with the user's organization roles. The Postgres
-- role comes from pg_role, so role and roles keep their AuthKit values.
CREATE POLICY "authors and organization admins delete notes" ON public.notes
  FOR DELETE TO authenticated
  USING (
    org_id = (SELECT auth.session()->>'org_id')
    AND (
      user_id = (SELECT auth.user_id())
      OR (SELECT auth.session()->'roles') ? 'admin'
    )
  );

-- Without these grants, every request returns 42501 when the Data API was
-- enabled without --add-default-grants or another role created the table.
-- With default grants in place, they change nothing.
GRANT SELECT, INSERT, DELETE ON public.notes TO authenticated;
GRANT USAGE ON SEQUENCE public.notes_id_seq TO authenticated;
