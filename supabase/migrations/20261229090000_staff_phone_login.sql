-- Ṣówóná: staff sign in with a phone number and password. No text is sent: the owner's join code proves who they are.
--
-- Behind the scenes the number is a login name, 08035551212@staff.sowona.invalid. Addresses ending in .invalid can
-- never exist, so nobody can receive mail for one. The staff-join Edge Function makes these logins; it asks
-- phone_join_check first.

-- What may be done with this number and this code:
--   bad-code         the code is wrong, used or has run out
--   turned-off       the owner has turned this person off
--   new              nobody uses the number: make the login
--   in-use           someone else working in this shop signs in with the number
--   replace          the login was this person's in this shop, or belongs to no shop: remove it and make it again (forgotten password)
--   needs-password   the number is used in another shop, or by an owner. A code from this shop must never open or
--                    change it, or any owner could take over other shops' staff. Only its own password will do.
create function public.phone_join_check(join_code text, login text)
returns table (answer text, login_user uuid)
language plpgsql stable security definer set search_path = ''
as $$
declare
  invite public.shop_invites%rowtype;
  found_user uuid;
begin
  if login !~ '^0[789][01][0-9]{8}@staff\.sowona\.invalid$' then raise exception 'Not a staff phone login'; end if;

  select i.* into invite
  from public.shop_invites i
  join public.shops s on s.id = i.shop_id and s.closed_at is null
  where i.code = upper(btrim(join_code)) and i.used_at is null and i.expires_at > now();
  if not found then return query select 'bad-code', null::uuid; return; end if;

  if exists (
    select 1 from public.shop_records r
    where r.shop_id = invite.shop_id and r.kind = 'person' and r.id = invite.person_id
      and (r.deleted or not coalesce((r.data->>'active')::boolean, true))
  ) then
    return query select 'turned-off', null::uuid; return;
  end if;

  select u.id into found_user from auth.users u where u.email = login limit 1;
  if found_user is null then return query select 'new', null::uuid; return; end if;

  if exists (
    select 1 from public.shop_members m
    where m.user_id = found_user and (m.shop_id <> invite.shop_id or m.role = 'owner')
  ) or exists (select 1 from public.shops s where s.owner_id = found_user) then
    return query select 'needs-password', null::uuid; return;
  end if;

  -- Someone who has left doesn't count: the owner may have added them again as a new person.
  if exists (
    select 1 from public.shop_members m
    left join public.shop_records r on r.shop_id = m.shop_id and r.kind = 'person' and r.id = m.person_id
    where m.user_id = found_user and m.person_id <> invite.person_id
      and (r.id is null or (not r.deleted and coalesce((r.data->>'active')::boolean, true)))
  ) then
    return query select 'in-use', null::uuid; return;
  end if;

  return query select 'replace', found_user;
end;
$$;

-- For the owner's staff screen: who has joined, and the number they sign in with. Emails are not shown to the owner.
create function public.staff_logins(target uuid)
returns table (person_id text, phone text, joined_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select m.person_id,
         case when u.email like '%@staff.sowona.invalid' then split_part(u.email, '@', 1) end,
         m.joined_at
  from public.shop_members m
  join auth.users u on u.id = m.user_id
  where m.shop_id = target and m.role <> 'owner' and public.is_owner(target);
$$;

-- Only the Edge Function may ask about a number.
revoke all on function public.phone_join_check(text, text) from public, anon, authenticated;
grant execute on function public.phone_join_check(text, text) to service_role;
revoke all on function public.staff_logins(uuid) from public, anon;
grant execute on function public.staff_logins(uuid) to authenticated;
