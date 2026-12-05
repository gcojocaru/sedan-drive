-- New tables, sequences and functions in public start closed: the publishable key in the game reaches only what a
-- migration grants on purpose (as progress does). Applies to objects created by postgres (the SQL editor, migrations).
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;
-- the trigger function isn't meant to be called through the API
revoke execute on function public.progress_touched() from anon, authenticated, public;
