-- Only the signup function can reserve slots. No usernames or passwords are stored here.
create table if not exists public.signup_limits (
  slot text primary key,
  started_at timestamptz not null default now(),
  hits integer not null default 1
);
alter table public.signup_limits enable row level security;
revoke all on public.signup_limits from public, anon, authenticated;
grant select,insert,update,delete on public.signup_limits to service_role;
create or replace function public.reserve_signup(client_id text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare used integer;
begin
  delete from public.signup_limits where started_at < now() - interval '1 hour';
  insert into public.signup_limits(slot) values ('all')
    on conflict(slot) do update set hits = public.signup_limits.hits + 1 returning hits into used;
  if used > 100 then return false; end if;
  insert into public.signup_limits(slot) values (client_id)
    on conflict(slot) do update set hits = public.signup_limits.hits + 1 returning hits into used;
  return used <= 8;
end;
$$;
revoke all on function public.reserve_signup(text) from public, anon, authenticated;
grant execute on function public.reserve_signup(text) to service_role;
