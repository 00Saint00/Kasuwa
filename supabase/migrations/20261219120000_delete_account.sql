-- Kasuwa: deleting an account.
--
-- Salesperson: their login goes at once. Their sales, end of days and counts stay with the shop (they are the
--   shop's records, filed under the person in the shop's staff list). A new login can be joined to the same person.
-- Owner: their shop closes at once, for them and every staff member. Signing back in within 7 days and choosing
--   "Keep my shop" brings it all back. After 7 days a nightly clean-up deletes the owner's login, and with it the
--   shop and everything in it (the tables are linked with on delete cascade), so the space is free again.
-- The same clean-up also deletes, for good, records that were marked as removed more than 30 days ago.

alter table public.shops add column closed_at timestamptz;

create table public.account_deletions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now()
);
-- Nobody reads or writes this table directly: only the functions below.
alter table public.account_deletions enable row level security;
revoke all on public.account_deletions from anon, authenticated;

/* ---------- A closed shop is closed to everyone ---------- */

create or replace function public.is_member(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m join public.shops s on s.id = m.shop_id
    where m.shop_id = target and m.user_id = (select auth.uid()) and m.active and s.closed_at is null
  );
$$;

create or replace function public.is_owner(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m join public.shops s on s.id = m.shop_id
    where m.shop_id = target and m.user_id = (select auth.uid()) and m.active and m.role = 'owner'
      and s.closed_at is null
  );
$$;

/* ---------- Which shop am I in (open or closed) ---------- */

-- The app asks this on opening. A closed shop still answers, so the app can say so (and the owner can keep it).
create function public.my_shop()
returns table (shop_id uuid, shop_name text, role text, person_id text, closed_at timestamptz, delete_after timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.shop_id, s.name, m.role, m.person_id, s.closed_at,
         case when s.closed_at is not null then s.closed_at + interval '7 days' end
  from public.shop_members m join public.shops s on s.id = m.shop_id
  where m.user_id = (select auth.uid()) and m.active
  order by m.joined_at
  limit 1;
$$;

/* ---------- Delete, and change your mind ---------- */

-- The app asks for the password again before calling this.
-- Owner: close their shop and delete everything in 7 days. Salesperson: delete their login now.
create function public.delete_my_account(confirm_shop_name text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  owned uuid;
  owned_name text;
begin
  if me is null then
    raise exception 'Sign in first';
  end if;

  select s.id, s.name into owned, owned_name
  from public.shops s where s.owner_id = me and s.closed_at is null
  limit 1;

  if owned is not null then
    if lower(trim(coalesce(confirm_shop_name, ''))) <> lower(trim(owned_name)) then
      raise exception 'Type the shop name exactly to confirm';
    end if;
    update public.shops set closed_at = now() where owner_id = me and closed_at is null;
    update public.shop_invites set expires_at = now() where shop_id = owned and used_by is null;
    insert into public.account_deletions (user_id) values (me)
      on conflict (user_id) do update set requested_at = now();
    return 'closing';
  end if;

  -- Not an owner: the login goes now. Their place in the shop goes with it (on delete cascade);
  -- the records they made stay with the shop.
  delete from auth.users where id = me;
  return 'deleted';
end;
$$;

-- Owner signed back in within 7 days and chose "Keep my shop".
create function public.keep_my_shop()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.account_deletions where user_id = me) then
    raise exception 'Nothing to keep: this account is not being deleted';
  end if;
  delete from public.account_deletions where user_id = me;
  update public.shops set closed_at = null where owner_id = me and closed_at > now() - interval '7 days';
end;
$$;

revoke all on function public.my_shop() from public, anon;
revoke all on function public.delete_my_account(text) from public, anon;
revoke all on function public.keep_my_shop() from public, anon;
grant execute on function public.my_shop() to authenticated;
grant execute on function public.delete_my_account(text) to authenticated;
grant execute on function public.keep_my_shop() to authenticated;

/* ---------- Nightly clean-up ---------- */

create function public.clean_up_deleted()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  -- Owners past their 7 days: the login goes, and the shop and everything in it with it.
  delete from auth.users u
  using public.account_deletions d
  where d.user_id = u.id and d.requested_at < now() - interval '7 days';

  -- Records marked as removed a month ago.
  delete from public.shop_records where deleted and updated_at < now() - interval '30 days';
end;
$$;

revoke all on function public.clean_up_deleted() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('kasuwa-clean-up', '0 2 * * *', 'select public.clean_up_deleted()');
