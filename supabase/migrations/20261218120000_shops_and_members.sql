-- Kasuwa: shops, who works in them, how staff join, and the shop's records.
--
-- Safety rules (Row Level Security) are on every table: a person only ever sees shops they belong to.
-- Staff never see owner-only records (stock bought, shop expenses, price history, stock checks).
-- Nothing here is open to people who are not signed in.

create extension if not exists pgcrypto with schema extensions;

/* ---------- Tables ---------- */

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Everyone who can open a shop: the owner and staff with their own phone login.
-- person_id is the app's own id for them, so their sales and handovers stay theirs.
create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'salesperson')),
  person_id text not null,
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (shop_id, user_id),
  unique (shop_id, person_id)
);
create index shop_members_user_idx on public.shop_members (user_id);

-- A join code the owner gives a member of staff so they can use the shop on their own phone.
create table public.shop_invites (
  code text primary key,
  shop_id uuid not null references public.shops (id) on delete cascade,
  person_id text not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);
create index shop_invites_shop_idx on public.shop_invites (shop_id);

-- The shop's records, one row each: products, sales, handovers and so on, as the app keeps them.
-- Phones send changes up and pull down what changed since they last looked (updated_at).
-- Records are never deleted, only marked deleted, so every phone hears about it.
create table public.shop_records (
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind text not null check (kind in (
    'shop', 'person', 'family', 'item', 'batch', 'sale', 'expense', 'handover', 'price_change',
    'customer', 'debt_payment', 'stock_check', 'staff_count', 'count_request'
  )),
  id text not null check (length(id) between 1 and 100),
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users (id) on delete set null,
  primary key (shop_id, kind, id)
);
create index shop_records_changes_idx on public.shop_records (shop_id, updated_at);

/* ---------- Who is who ---------- */

-- security definer so the rules below can check membership without tripping over their own rules.
create function public.is_member(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m
    where m.shop_id = target and m.user_id = (select auth.uid()) and m.active
  );
$$;

create function public.is_owner(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m
    where m.shop_id = target and m.user_id = (select auth.uid()) and m.active and m.role = 'owner'
  );
$$;

-- Records only the owner sees or changes.
create function public.owner_only_kind(k text)
returns boolean
language sql immutable set search_path = ''
as $$
  select k in ('batch', 'expense', 'price_change', 'stock_check');
$$;

-- Records staff may write: what they do at the till and at end of day.
create function public.staff_writable_kind(k text)
returns boolean
language sql immutable set search_path = ''
as $$
  select k in ('sale', 'handover', 'customer', 'debt_payment', 'staff_count', 'item');
$$;

/* ---------- Server time on every change ---------- */

create function public.stamp_record()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger shop_records_stamp
before insert or update on public.shop_records
for each row execute function public.stamp_record();

/* ---------- Safety rules ---------- */

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.shop_invites enable row level security;
alter table public.shop_records enable row level security;

create policy "Members see their shop" on public.shops
  for select to authenticated using (public.is_member(id));
create policy "Owner renames their shop" on public.shops
  for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));

create policy "Members see who else is in the shop" on public.shop_members
  for select to authenticated using (public.is_member(shop_id) or user_id = (select auth.uid()));
create policy "Owner turns staff logins on and off" on public.shop_members
  for update to authenticated
  using (public.is_owner(shop_id) and role = 'salesperson')
  with check (public.is_owner(shop_id) and role = 'salesperson');

create policy "Owner sees join codes" on public.shop_invites
  for select to authenticated using (public.is_owner(shop_id));
create policy "Owner cancels join codes" on public.shop_invites
  for delete to authenticated using (public.is_owner(shop_id));

create policy "Members read the shop's records" on public.shop_records
  for select to authenticated
  using (public.is_member(shop_id) and (public.is_owner(shop_id) or not public.owner_only_kind(kind)));
create policy "Members add records they are allowed to" on public.shop_records
  for insert to authenticated
  with check (public.is_owner(shop_id) or (public.is_member(shop_id) and public.staff_writable_kind(kind)));
create policy "Members change records they are allowed to" on public.shop_records
  for update to authenticated
  using (public.is_owner(shop_id) or (public.is_member(shop_id) and public.staff_writable_kind(kind)))
  with check (public.is_owner(shop_id) or (public.is_member(shop_id) and public.staff_writable_kind(kind)));

/* ---------- Actions ---------- */

-- Sign-up: make the shop and make the person signing up its owner.
create function public.create_shop(shop_name text, owner_person_id text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  new_id uuid;
begin
  if me is null then raise exception 'Not signed in'; end if;
  insert into public.shops (name, owner_id) values (btrim(shop_name), me) returning id into new_id;
  insert into public.shop_members (shop_id, user_id, role, person_id) values (new_id, me, 'owner', owner_person_id);
  return new_id;
end;
$$;

-- Owner makes a join code for one member of staff. Letters and numbers that can't be mixed up (no 0/O, 1/I/L).
create function public.create_invite(target_shop uuid, staff_person_id text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  new_code text;
  i int;
begin
  if not public.is_owner(target_shop) then raise exception 'Only the owner can add staff'; end if;
  -- One open code per person: a new one replaces the old.
  delete from public.shop_invites where shop_id = target_shop and person_id = staff_person_id and used_at is null;
  loop
    new_code := '';
    for i in 1..8 loop
      new_code := new_code || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.shop_invites where code = new_code);
  end loop;
  insert into public.shop_invites (code, shop_id, person_id, created_by) values (new_code, target_shop, staff_person_id, auth.uid());
  return new_code;
end;
$$;

-- A member of staff types the code on their own phone and joins the shop.
create function public.join_shop(join_code text)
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
  insert into public.shop_members (shop_id, user_id, role, person_id)
    values (invite.shop_id, me, 'salesperson', invite.person_id)
    on conflict (shop_id, user_id) do update set person_id = excluded.person_id, active = true;
  update public.shop_invites set used_by = me, used_at = now() where code = invite.code;
  return invite.shop_id;
end;
$$;

/* ---------- Access ---------- */
-- New tables are not open to the app automatically on this project, so each is granted here.

revoke all on public.shops, public.shop_members, public.shop_invites, public.shop_records from anon;
grant select, update on public.shops to authenticated;
grant select, update on public.shop_members to authenticated;
grant select, delete on public.shop_invites to authenticated;
grant select, insert, update on public.shop_records to authenticated;

revoke execute on function public.create_shop(text, text), public.create_invite(uuid, text), public.join_shop(text),
  public.is_member(uuid), public.is_owner(uuid) from public, anon;
grant execute on function public.create_shop(text, text), public.create_invite(uuid, text), public.join_shop(text),
  public.is_member(uuid), public.is_owner(uuid), public.owner_only_kind(text), public.staff_writable_kind(text)
  to authenticated;
