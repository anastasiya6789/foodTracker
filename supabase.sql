-- Run once in the SQL editor of your Supabase project.
create table if not exists public.meal_plans (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan jsonb not null check (jsonb_typeof(plan) = 'object')
);
alter table public.meal_plans enable row level security;
revoke all on table public.meal_plans from anon, public;
grant select, insert, update, delete on table public.meal_plans to authenticated;
drop policy if exists "Own meal plan" on public.meal_plans;
create policy "Own meal plan" on public.meal_plans
for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
