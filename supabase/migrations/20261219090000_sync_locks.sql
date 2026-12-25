-- Kasuwa: the locks that make syncing safe.
--
-- 1. Staff read only their OWN sales, handovers and counts. Customers and what they owe stay shared.
-- 2. Staff write only records in their own name, never cancel a sale, and can't change a sale once their
--    end of day covers it (they can still ask the owner: change and cancel requests).
-- 3. Buying prices never sit where staff can read them: sales and products may not carry them. The owner's
--    phone works the cost out from deliveries (owner only).
-- 4. Staff phones can't see deliveries, so they get the pieces left on each product from shop_stock().
-- 5. Two new owner-only kinds: cost_fix (buying price corrected by hand) and opening (stock from before the history).

/* ---------- New kinds ---------- */

alter table public.shop_records drop constraint shop_records_kind_check;
alter table public.shop_records add constraint shop_records_kind_check check (kind in (
  'shop', 'person', 'family', 'item', 'batch', 'sale', 'expense', 'handover', 'price_change',
  'customer', 'debt_payment', 'stock_check', 'staff_count', 'count_request', 'cost_fix', 'opening'
));

create or replace function public.owner_only_kind(k text)
returns boolean
language sql immutable set search_path = ''
as $$
  select k in ('batch', 'expense', 'price_change', 'stock_check', 'cost_fix', 'opening');
$$;

-- Products are the owner's: staff only read them.
create or replace function public.staff_writable_kind(k text)
returns boolean
language sql immutable set search_path = ''
as $$
  select k in ('sale', 'handover', 'customer', 'debt_payment', 'staff_count');
$$;

/* ---------- Whose record is it ---------- */

-- The person (in the shop's own list of people) the signed-in user is, in this shop.
create function public.my_person_id(target uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select m.person_id from public.shop_members m
  where m.shop_id = target and m.user_id = (select auth.uid()) and m.active;
$$;

-- Who a record belongs to. Null for records that belong to the shop as a whole.
create function public.record_person(k text, d jsonb)
returns text
language sql immutable set search_path = ''
as $$
  select case k
    when 'sale' then d->>'staffId'
    when 'handover' then d->>'staffId'
    when 'staff_count' then d->>'byId'
    when 'debt_payment' then d->>'byId'
    when 'customer' then d->>'addedById'
  end;
$$;

-- Kinds where staff see only their own.
create function public.private_kind(k text)
returns boolean
language sql immutable set search_path = ''
as $$
  select k in ('sale', 'handover', 'staff_count');
$$;

/* ---------- Reading ---------- */

drop policy "Members read the shop's records" on public.shop_records;
create policy "Members read the shop's records" on public.shop_records
  for select to authenticated
  using (
    public.is_member(shop_id) and (
      public.is_owner(shop_id)
      or (
        not public.owner_only_kind(kind)
        and (not public.private_kind(kind) or public.record_person(kind, data) = public.my_person_id(shop_id))
      )
    )
  );

/* ---------- Writing ---------- */

-- Staff may only write in their own name, and may only change records that were theirs.
drop policy "Members add records they are allowed to" on public.shop_records;
create policy "Members add records they are allowed to" on public.shop_records
  for insert to authenticated
  with check (
    public.is_owner(shop_id)
    or (
      public.is_member(shop_id) and public.staff_writable_kind(kind)
      and public.record_person(kind, data) = public.my_person_id(shop_id)
    )
  );

drop policy "Members change records they are allowed to" on public.shop_records;
create policy "Members change records they are allowed to" on public.shop_records
  for update to authenticated
  using (
    public.is_owner(shop_id)
    or (
      public.is_member(shop_id) and public.staff_writable_kind(kind)
      and public.record_person(kind, data) = public.my_person_id(shop_id)
    )
  )
  with check (
    public.is_owner(shop_id)
    or (
      public.is_member(shop_id) and public.staff_writable_kind(kind)
      and public.record_person(kind, data) = public.my_person_id(shop_id)
    )
  );

-- The rules a policy can't express, because they compare the record before and after.
create function public.guard_record()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  locked boolean;
  asks constant text[] := array['changeRequest', 'voidRequest', 'synced'];
begin
  -- Buying prices never go where staff can read them. The app leaves them out; this makes sure.
  if new.kind in ('sale', 'item') and new.data::text ~ '"(unitCost|avgCost|lastCost)"' then
    raise exception 'Buying prices are not kept on % records', new.kind;
  end if;

  if public.is_owner(new.shop_id) then
    return new;
  end if;

  -- Staff from here on.
  if new.deleted or (tg_op = 'UPDATE' and old.deleted) then
    raise exception 'Only the owner can remove records';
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

  -- The owner decides handovers and counts, not staff.
  if new.kind = 'handover' and coalesce(new.data->>'decision', 'waiting') <> 'waiting'
     and (tg_op = 'INSERT' or new.data->>'decision' is distinct from old.data->>'decision') then
    raise exception 'Only the owner can accept an end of day';
  end if;
  if new.kind = 'staff_count' and coalesce(new.data->>'status', 'waiting') <> 'waiting'
     and (tg_op = 'INSERT' or new.data->>'status' is distinct from old.data->>'status') then
    raise exception 'Only the owner can decide on a count';
  end if;

  return new;
end;
$$;

create trigger shop_records_guard
before insert or update on public.shop_records
for each row execute function public.guard_record();

/* ---------- Stock for staff phones ---------- */

-- Pieces left on each product: opening stock + deliveries − sales that count ± differences the owner accepted.
-- The same sum the app works out (src/domain/stockHistory.ts), for phones that can't read deliveries.
create function public.shop_stock(target uuid)
returns table (item_id text, pieces bigint)
language sql stable security definer set search_path = ''
as $$
  with r as (
    select kind, data from public.shop_records
    where shop_id = target and not deleted and public.is_member(target)
  ), moves as (
    select data->>'itemId' as item_id, (data->>'pieces')::bigint as n from r where kind in ('opening', 'batch')
    union all
    select l->>'itemId', -(l->>'qty')::bigint
    from r, jsonb_array_elements(r.data->'lines') l
    where kind = 'sale' and not coalesce((r.data->>'voided')::boolean, false)
    union all
    select x->>'itemId', (x->>'counted')::bigint - (x->>'recorded')::bigint
    from r, jsonb_array_elements(r.data->'rows') x
    where kind = 'stock_check' and coalesce(x->>'decision', 'accepted') <> 'ignored'
  )
  select item_id, sum(n)::bigint from moves where item_id is not null group by item_id;
$$;

revoke all on function public.shop_stock(uuid) from public, anon;
grant execute on function public.shop_stock(uuid) to authenticated;
revoke all on function public.my_person_id(uuid) from public, anon;
grant execute on function public.my_person_id(uuid) to authenticated;
