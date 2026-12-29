/**
 * staff-join: makes the login for a member of staff who joins with a phone number. No text is sent; the owner's
 * join code is the proof. The app then signs in with the number and password and calls join_shop with the code.
 *
 * It runs on Supabase because making a ready-to-use login needs the project's secret key, which must never be in
 * the app. The rules about who may do what are in phone_join_check (20261229090000_staff_phone_login.sql).
 *
 * People call this before they have a login. It accepts only the app's own key, which also passes Supabase's
 * "Verify JWT" check, so leave that on (checked on the live project, 29 Dec 2026).
 */
import { withSupabase } from 'npm:@supabase/server@1';

const BAD_CODE = 'That code is wrong or has run out. Ask the owner for a new one.';
const TURNED_OFF = 'The owner has turned off your access. Ask them to bring you back first.';
const IN_USE = 'Someone else in this shop signs in with that number. Check it, or ask the owner.';
const TRY_AGAIN = 'Something went wrong. Try again.';

type Answer = { ok: true; existing?: true } | { ok: false; message: string };

// deno-lint-ignore no-explicit-any
export async function staffJoin(body: any, admin: any): Promise<Answer> {
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const code = text(body?.code, 20).toUpperCase();
  const phone = text(body?.phone, 20);
  const name = text(body?.name, 80);
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!/^[A-Z0-9]{8}$/.test(code)) return { ok: false, message: BAD_CODE };
  if (!/^0[789][01]\d{8}$/.test(phone)) return { ok: false, message: 'Check the phone number. It has 11 numbers, like 0803 555 1212.' };
  if (!name) return { ok: false, message: 'Type your name.' };
  if (password.length < 8 || password.length > 72) return { ok: false, message: 'Choose a password of 8 to 72 letters or numbers.' };

  const login = `${phone}@staff.sowona.invalid`;
  const check = await admin.rpc('phone_join_check', { join_code: code, login });
  const row = check.data?.[0];
  if (check.error || !row) {
    console.error('phone_join_check failed', check.error?.code);
    return { ok: false, message: TRY_AGAIN };
  }

  if (row.answer === 'bad-code') return { ok: false, message: BAD_CODE };
  if (row.answer === 'turned-off') return { ok: false, message: TURNED_OFF };
  if (row.answer === 'in-use') return { ok: false, message: IN_USE };
  // Used in another shop: the app tries the password they typed. Nothing is changed here.
  if (row.answer === 'needs-password') return { ok: true, existing: true };
  if (row.answer !== 'new' && row.answer !== 'replace') return { ok: false, message: TRY_AGAIN };

  if (row.answer === 'replace') {
    // Removed, not just given a new password: any phone still signed in with the old one is out for good.
    // Their sales stay with the shop, under the person the owner added.
    const gone = await admin.auth.admin.deleteUser(row.login_user);
    if (gone.error) {
      console.error('deleteUser failed', gone.error.code);
      return { ok: false, message: TRY_AGAIN };
    }
  }

  const made = await admin.auth.admin.createUser({ email: login, password, email_confirm: true, user_metadata: { name } });
  if (made.error) {
    if (made.error.code === 'weak_password') return { ok: false, message: 'That password is too easy to guess. Choose another.' };
    console.error('createUser failed', made.error.code);
    return { ok: false, message: TRY_AGAIN };
  }
  return { ok: true };
}

export default {
  fetch: withSupabase({ auth: 'publishable:*' }, async (req: Request, ctx: { supabaseAdmin: unknown }) => {
    const body = await req.json().catch(() => null);
    return Response.json(await staffJoin(body, ctx.supabaseAdmin));
  }),
};
