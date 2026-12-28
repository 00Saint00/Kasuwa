-- Kasuwa: who can get in, and what they can do.
--
-- 1. The owner's staff list decides. Turning someone off (or making them a manager) in the app changes their
--    'person' record, and every rule below reads that record, so it takes effect as soon as it syncs.
-- 2. Managers: add stock, set prices, do stock checks and decide on counts. They see buying prices, profit and
--    everyone's sales only when the owner switches that on. Handovers, staff and cancelling stay with the owner.

/* ---------- What the signed-in user is in this shop ---------- */

-- No row: no access. A new member of staff whose record has not synced yet counts as a salesperson.
create function public.my_access(target uuid)
returns table (role text, person_id text, sees_money boolean)
language sql stable security definer set search_path = ''
as $$
  select
    case when m.role = 'owner' then 'owner' when r.data->>'role' = 'manager' then 'manager' else 'salesperson' end,
    m.person_id,
    m.role = 'owner' or (coalesce(r.data->>'role', '') = 'manager' and coalesce((r.data->>'canSeeMoney')::boolean, false))
  from public.shop_members m
  join public.shops s on s.id = m.shop_id and s.closed_at is null
  left join public.shop_records r on r.shop_id = m.shop_id and r.kind = 'person' and r.id = m.person_id
  where m.shop_id = target and m.user_id = (select auth.uid()) and m.active
    and (m.role = 'owner' or r.id is null or (not r.deleted and coalesce((r.data->>'active')::boolean, true)))
  limit 1;
$$;

create or replace function public.is_member(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.my_access(target)); $$;

create or replace function public.is_owner(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.my_access(target) a where a.role = 'owner'); $$;

create or replace function public.my_person_id(target uuid)
returns text
language sql stable security definer set search_path = ''
as $$ select a.person_id from public.my_access(target) a; $$;

create or replace function public.record_person(k text, d jsonb)
returns text
language sql immutable set search_path = ''
as $$
  select case k
    when 'sale' then d->>'staffId'
    when 'handover' then d->>'staffId'
    when 'staff_count' then d->>'byId'
    when 'debt_payment' then d->>'byId'
    when 'customer' then d->>'addedById'
    when 'batch' then d->>'byId'
    when 'price_change' then d->>'byId'
    when 'stock_check' then d->>'byId'
  end;
$$;

/* ---------- Reading and writing ---------- */

-- The signed-in user's shops at one level: 'owner', 'manager', 'money' (may see it) or 'member' (anyone let in).
-- The reading rule asks this once per request, not once per record: with a year of sales that is the difference
-- between a moment and never finishing.
create function public.my_shops(level text)
returns uuid[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(m.shop_id), '{}')
  from public.shop_members m
  cross join lateral public.my_access(m.shop_id) a
  where m.user_id = (select auth.uid()) and m.active
    and case level when 'money' then a.sees_money when 'member' then true else a.role = level end;
$$;

-- Who the signed-in user is in each shop, as 'shop/person'. Compared with whose record it is.
create function public.my_person_keys()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(m.shop_id::text || '/' || a.person_id), '{}')
  from public.shop_members m
  cross join lateral public.my_access(m.shop_id) a
  where m.user_id = (select auth.uid()) and m.active;
$$;

create function public.can_write_record(target uuid, k text, d jsonb)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.my_access(target) a
    where a.role = 'owner'
      or (k in ('sale', 'handover', 'customer', 'debt_payment', 'staff_count') and public.record_person(k, d) = a.person_id)
      or (a.role = 'manager' and (
        k in ('item', 'family', 'count_request', 'staff_count')
        or (k in ('batch', 'price_change', 'stock_check') and public.record_person(k, d) = a.person_id)
      ))
  );
$$;

drop policy "Members read the shop's records" on public.shop_records;
create policy "Members read the shop's records" on public.shop_records
  for select to authenticated using (
    shop_id = any ((select public.my_shops('owner'))::uuid[])
    or case
      when kind in ('expense', 'cost_fix', 'opening') then shop_id = any ((select public.my_shops('money'))::uuid[])
      -- These say what things cost. A manager who can't see money still sees what they typed themselves.
      when kind in ('batch', 'price_change', 'stock_check') then
        shop_id = any ((select public.my_shops('money'))::uuid[])
        or (shop_id = any ((select public.my_shops('manager'))::uuid[])
            and shop_id::text || '/' || public.record_person(kind, data) = any ((select public.my_person_keys())::text[]))
      when kind = 'sale' then
        shop_id = any ((select public.my_shops('money'))::uuid[])
        or shop_id::text || '/' || public.record_person(kind, data) = any ((select public.my_person_keys())::text[])
      when kind = 'staff_count' then
        shop_id = any ((select public.my_shops('manager'))::uuid[])
        or shop_id::text || '/' || public.record_person(kind, data) = any ((select public.my_person_keys())::text[])
      when kind = 'handover' then
        shop_id::text || '/' || public.record_person(kind, data) = any ((select public.my_person_keys())::text[])
      else shop_id = any ((select public.my_shops('member'))::uuid[])
    end
  );

drop policy "Members add records they are allowed to" on public.shop_records;
create policy "Members add records they are allowed to" on public.shop_records
  for insert to authenticated with check (public.can_write_record(shop_id, kind, data));

drop policy "Members change records they are allowed to" on public.shop_records;
create policy "Members change records they are allowed to" on public.shop_records
  for update to authenticated
  using (public.can_write_record(shop_id, kind, data))
  with check (public.can_write_record(shop_id, kind, data));

-- Replaced by the rules above.
drop function public.owner_only_kind(text);
drop function public.staff_writable_kind(text);
drop function public.private_kind(text);

-- The staff list decides now, so nobody changes logins directly.
drop policy "Owner turns staff logins on and off" on public.shop_members;
revoke update on public.shop_members from authenticated;

create or replace function public.guard_record()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  my_role text;
  locked boolean;
  asks constant text[] := array['changeRequest', 'voidRequest', 'synced'];
begin
  -- Buying prices never go where staff can read them. The app leaves them out; this makes sure.
  if new.kind in ('sale', 'item', 'stock_check') and new.data::text ~ '"(unitCost|avgCost|lastCost)"' then
    raise exception 'Buying prices are not kept on % records', new.kind;
  end if;

  select a.role into my_role from public.my_access(new.shop_id) a;
  if my_role = 'owner' then
    return new;
  end if;

  -- Staff and managers from here on.
  if new.deleted or (tg_op = 'UPDATE' and old.deleted) then
    raise exception 'Only the owner can remove records';
  end if;

  -- Money spent, price changes and finished stock checks are history: added, never rewritten.
  if tg_op = 'UPDATE' and new.kind in ('batch', 'price_change', 'stock_check') and new.data is distinct from old.data then
    raise exception 'Only the owner can change this';
  end if;

  if new.kind = 'sale' then
    -- Only the owner cancels a sale. Staff ask, with voidRequest.
    if coalesce((new.data->>'voided')::boolean, false)
       and (tg_op = 'INSERT' or not coalesce((old.data->>'voided')::boolean, false)) then
      raise exception 'Only the owner can cancel a sale';
    end if;

    if tg_op = 'UPDATE' then
      -- Once their end of day covers the sale, staff can only ask for changes.
      select exists (
        select 1 from public.shop_records h
        where h.shop_id = old.shop_id and h.kind = 'handover' and not h.deleted
          and h.data->>'staffId' = old.data->>'staffId'
          and (h.data->>'at')::timestamptz >= (old.data->>'at')::timestamptz
      ) into locked;
      if locked and (new.data - asks) is distinct from (old.data - asks) then
        raise exception 'This sale is in an end of day already. Ask the owner to change it';
      end if;
    end if;
  end if;

  -- The owner decides handovers. The owner or a manager decides counts.
  if new.kind = 'handover' and coalesce(new.data->>'decision', 'waiting') <> 'waiting'
     and (tg_op = 'INSERT' or new.data->>'decision' is distinct from old.data->>'decision') then
    raise exception 'Only the owner can accept an end of day';
  end if;
  if new.kind = 'staff_count' and my_role is distinct from 'manager'
     and coalesce(new.data->>'status', 'waiting') <> 'waiting'
     and (tg_op = 'INSERT' or new.data->>'status' is distinct from old.data->>'status') then
    raise exception 'Only the owner or a manager can decide on a count';
  end if;

  return new;
end;
$$;

/* ---------- Joining ---------- */

-- Joins the person the owner made the code for. If they had joined before with another login, this replaces it.
create or replace function public.join_shop(join_code text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  invite public.shop_invites%rowtype;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select * into invite from public.shop_invites
    where code = upper(btrim(join_code)) and used_at is null and expires_at > now()
    for update;
  if not found then raise exception 'That code is wrong or has run out. Ask the owner for a new one.'; end if;
  if exists (select 1 from public.shop_members where shop_id = invite.shop_id and user_id = me and role = 'owner') then
    raise exception 'You own this shop, so you don''t need a code';
  end if;
  if exists (
    select 1 from public.shop_records r
    where r.shop_id = invite.shop_id and r.kind = 'person' and r.id = invite.person_id
      and (r.deleted or not coalesce((r.data->>'active')::boolean, true))
  ) then
    raise exception 'The owner has turned off your access. Ask them to bring you back first.';
  end if;
  delete from public.shop_members
    where shop_id = invite.shop_id and person_id = invite.person_id and user_id <> me and role <> 'owner';
  insert into public.shop_members (shop_id, user_id, role, person_id)
    values (invite.shop_id, me, 'salesperson', invite.person_id)
    on conflict (shop_id, user_id) do update set person_id = excluded.person_id, active = true;
  update public.shop_invites set used_by = me, used_at = now() where code = invite.code;
  return invite.shop_id;
end;
$$;

/* ---------- Which shop am I in ---------- */

-- active is false when the owner has turned this person off, so the app can say so.
drop function public.my_shop();
create function public.my_shop()
returns table (
  shop_id uuid, shop_name text, role text, person_id text, closed_at timestamptz, delete_after timestamptz,
  active boolean, sees_money boolean
)
language sql stable security definer set search_path = ''
as $$
  select m.shop_id, s.name, coalesce(a.role, m.role), m.person_id, s.closed_at,
         case when s.closed_at is not null then s.closed_at + interval '7 days' end,
         a.role is not null or s.closed_at is not null,
         coalesce(a.sees_money, false)
  from public.shop_members m
  join public.shops s on s.id = m.shop_id
  left join lateral public.my_access(m.shop_id) a on true
  where m.user_id = (select auth.uid()) and m.active
  order by (a.role is not null) desc, m.joined_at
  limit 1;
$$;

/* ---------- Access ---------- */

revoke all on function public.my_access(uuid), public.my_shops(text), public.my_person_keys(),
  public.can_write_record(uuid, text, jsonb), public.my_shop() from public, anon;
grant execute on function public.my_access(uuid), public.my_shops(text), public.my_person_keys(),
  public.can_write_record(uuid, text, jsonb), public.my_shop() to authenticated;
