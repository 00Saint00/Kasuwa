/**
 * Who is signed in on this phone, and which shop they belong to.
 *
 * - signed-out: the welcome screens show.
 * - demo: the sample shop (Ngozi Stores), with no account, for showing people the app.
 * - signed-in: a real account. The shop and role come from Supabase and are kept on the phone too, so the app
 *   still opens with no data.
 *
 * Sign-in is a password with an email, or for staff a phone number (no text is sent: the owner's join code is the
 * proof, see supabase/functions/staff-join). People stay signed in on that phone, so they only type them on a new phone or
 * after signing out. A new account proves its email with a 6-digit code Supabase emails to it (Confirm email on);
 * the app then finishes what they started: making the shop, or joining one.
 *
 * Deleting an account (supabase/migrations/20261219120000_delete_account.sql): a salesperson's login goes at once,
 * their work stays with the shop. An owner's shop closes at once (shop-closed) and is wiped after 7 days unless
 * they sign back in and keep it.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { AppState } from 'react-native';

import { loginFor } from '@/domain';
import { removeLock } from '@/lib/lockStore';
import { supabase, supabaseReady } from '@/lib/supabase';

export type Membership = {
  shopId: string;
  shopName: string;
  role: 'owner' | 'manager' | 'salesperson';
  /** Buying prices, profit and everyone's sales: the owner, and managers they allow. */
  seesMoney?: boolean;
  /** The person in the shop's records this login belongs to. */
  personId: string;
  /** Set when the owner deleted their account: the shop is closed and will be wiped then. */
  deleteAfter?: string;
};

export type AccountStatus =
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'demo' }
  /** Signed in, but not in any shop yet (sign-up stopped half way, or staff still to enter a code). */
  /** `removedFrom`: the shop whose owner turned off this person's access. */
  | { status: 'no-shop'; userId: string; name: string; email: string; removedFrom?: string }
  | { status: 'signed-in'; userId: string; name: string; email: string; membership: Membership }
  /** The owner deleted their account: nobody can get into the shop. The owner can keep it until `deleteAfter`. */
  | { status: 'shop-closed'; userId: string; name: string; email: string; membership: Membership; deleteAfter: Date };

/** needsCode: the email has to be confirmed first. Show the "type the code we emailed you" screen. */
export type Result = { ok: true; needsCode?: boolean } | { ok: false; message: string };

/** What happens once the email is confirmed. */
type Then = { kind: 'start-shop'; shopName: string } | { kind: 'join'; joinCode: string } | { kind: 'sign-in' };

type Account = AccountStatus & {
  startDemo: () => void;
  /** New owner: make the account and the shop. */
  signUpOwner: (input: { shopName: string; ownerName: string; email: string; password: string }) => Promise<Result>;
  /** `login`: an email, or the phone number a member of staff joined with. */
  signIn: (input: { login: string; password: string }) => Promise<Result>;
  /** Staff: make an account (or use the one they have) and join with the owner's code. `login`: a phone number or an email. */
  joinShop: (input: { name: string; login: string; password: string; code: string }) => Promise<Result>;
  /** True once, just after joining a shop with a code, until the app has said so. */
  justJoined: boolean;
  joinedShown: () => void;
  /** The email waiting for its code, or null. */
  codeSentTo: string | null;
  /** Check the emailed code, then finish making or joining the shop. */
  checkEmailCode: (code: string) => Promise<Result>;
  /** Send the code again. */
  sendCodeAgain: () => Promise<Result>;
  /** Delete this account. Owners also type the shop name. Asks for the password again first. */
  deleteAccount: (input: { password: string; shopName?: string }) => Promise<Result>;
  /** The owner changed their mind within the 7 days. */
  keepShop: () => Promise<Result>;
  /** Forgot password: email a code. */
  sendResetCode: (email: string) => Promise<Result>;
  /** The email a reset code went to, or null. */
  resetSentTo: string | null;
  /** The emailed code and the new password: signs in with it. */
  resetPassword: (input: { code: string; password: string }) => Promise<Result>;
  /** Signed in with no shop: make one, or join one with a code. */
  finishShop: (input: { shopName: string } | { code: string }) => Promise<Result>;
  /** Is this their password? For opening the app when they forgot their PIN. */
  checkPassword: (password: string) => Promise<Result>;
  /** The same as signing out for a real account; leaves the demo for the demo. */
  signOut: () => Promise<void>;
};

// The saved names on the phone keep the app's first name, Kasuwa: changing them would hide shops already saved.
const DEMO_KEY = 'kasuwa.demo';
const OWNER_PERSON_ID = 'owner';
const membershipKey = (userId: string) => `kasuwa.membership.${userId}`;

const AccountContext = createContext<Account | null>(null);

const OFFLINE = "Couldn't reach Ṣówóná. Check your data or Wi-Fi and try again.";
const NOT_SET_UP = 'Sign-in is not set up on this copy of the app yet. You can still try the demo shop.';

const GENERIC = 'Something went wrong. Try again.';

/**
 * Supabase's fixed error codes, in plain words. Codes, not wording: Supabase can reword a message in an update,
 * but a code stays the same. https://supabase.com/docs/guides/auth/debugging/error-codes
 */
const BY_CODE: Record<string, string> = {
  invalid_credentials: "Those sign-in details don't match. Check them and try again.",
  user_already_exists: 'This email already has an account. Sign in instead.',
  email_exists: 'This email already has an account. Sign in instead.',
  otp_expired: 'That code is wrong or has run out. Check the email, or send a new code.',
  over_email_send_rate_limit: 'Too many emails sent just now. Wait a minute and try again.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
  weak_password: 'Choose a longer password: at least 8 letters or numbers.',
  same_password: 'Choose a password you have not used before.',
  email_address_invalid: 'That email address looks wrong. Check it and try again.',
  email_not_confirmed: 'Type the code we emailed you first.',
  signup_disabled: 'New accounts are switched off just now. Try again later.',
  // The database's safety rules said no.
  '42501': "You aren't allowed to do that in this shop.",
};

type ErrorLike = { message?: string; code?: string } | null | undefined;

/** Any error from Supabase (or no data), in words a shopkeeper understands. */
function friendly(error: ErrorLike): string {
  if (!error) return GENERIC;
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code];
  // Ṣówóná's own database rules (raise exception) already speak plainly: show them as they are.
  if (error.code === 'P0001' && error.message) return error.message;
  if (/fetch|network|failed to send a request/i.test(error.message ?? '')) return OFFLINE;
  console.warn('Ṣówóná: unexpected error', error.code, error.message);
  return GENERIC;
}

const alreadyRegistered = (error: ErrorLike) => error?.code === 'user_already_exists' || error?.code === 'email_exists';

type ShopRow = {
  shop_id: string;
  shop_name: string;
  role: Membership['role'];
  person_id: string;
  delete_after: string | null;
  active?: boolean;
  sees_money?: boolean;
};
type Found = { membership: Membership | null; removedFrom?: string };

async function loadMembership(userId: string): Promise<Found> {
  const { data, error } = await supabase.rpc('my_shop');
  if (error) throw error;
  const row = (data as ShopRow[] | null)?.[0];
  const removed = row?.active === false;
  const found: Membership | null =
    row && !removed
      ? {
          shopId: row.shop_id,
          shopName: row.shop_name,
          role: row.role,
          personId: row.person_id,
          seesMoney: row.role === 'owner' || row.sees_money === true,
          deleteAfter: row.delete_after ?? undefined,
        }
      : null;
  await (found ? AsyncStorage.setItem(membershipKey(userId), JSON.stringify(found)) : AsyncStorage.removeItem(membershipKey(userId)));
  return { membership: found, removedFrom: removed ? row.shop_name : undefined };
}

/** Everything this account kept on this phone. */
async function clearPhone(userId: string, shopId?: string) {
  const keys = [membershipKey(userId)];
  if (shopId) keys.push(`kasuwa.shop.${shopId}`, `kasuwa.shop.${shopId}.sync`);
  await AsyncStorage.multiRemove(keys).catch(() => {});
  await removeLock(userId).catch(() => {});
}

/** From Supabase when there is data; otherwise what this phone remembered last time. */
async function membershipFor(userId: string): Promise<Found> {
  try {
    return await loadMembership(userId);
  } catch {
    const saved = await AsyncStorage.getItem(membershipKey(userId));
    return { membership: saved ? (JSON.parse(saved) as Membership) : null };
  }
}

/** Where a signed-in person stands: in their shop, in a closed one, or in none. */
function stateFor(who: { userId: string; name: string; email: string }, { membership, removedFrom }: Found): AccountStatus {
  if (!membership) return { status: 'no-shop', ...who, removedFrom };
  if (membership.deleteAfter) return { status: 'shop-closed', ...who, membership, deleteAfter: new Date(membership.deleteAfter) };
  return { status: 'signed-in', ...who, membership };
}

const RECHECK_EVERY = 60_000;

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AccountStatus>({ status: 'loading' });

  const settle = useCallback(async (session: Session | null) => {
    if (!session) {
      const demo = await AsyncStorage.getItem(DEMO_KEY);
      setState(demo ? { status: 'demo' } : { status: 'signed-out' });
      return;
    }
    const meta = session.user.user_metadata as { name?: string };
    const who = { userId: session.user.id, name: meta.name ?? '', email: session.user.email ?? '' };
    setState(stateFor(who, await membershipFor(session.user.id)));
  }, []);

  // While the app is open, keep asking what this person may do: the owner can turn them off, or change their role,
  // at any time. With no data nothing changes until the phone is back online.
  useEffect(() => {
    if (!('userId' in state) || !supabaseReady) return;
    const { userId, name, email } = state;
    let stopped = false;
    const check = () =>
      loadMembership(userId).then(
        (found) => {
          if (stopped) return;
          // `stopped` covers answers that arrive after signing out, joining or anything else has moved on.
          const next = stateFor({ userId, name, email }, found);
          if (JSON.stringify(next) !== JSON.stringify(state)) setState(next);
        },
        () => {},
      );
    const timer = setInterval(check, RECHECK_EVERY);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      stopped = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [state]);

  useEffect(() => {
    const saved = supabaseReady ? supabase.auth.getSession().then(({ data }) => data.session) : Promise.resolve(null);
    saved.then(settle, () => settle(null));
    if (!supabaseReady) return;
    // Signing out (or the sign-in running out) anywhere brings the welcome screen back.
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') settle(null);
      else if (event === 'TOKEN_REFRESHED' && !session) settle(null);
    });
    return () => data.subscription.unsubscribe();
  }, [settle]);

  const startDemo = useCallback(() => {
    AsyncStorage.setItem(DEMO_KEY, '1').catch(() => {});
    setState({ status: 'demo' });
  }, []);

  /** Make a new account, or sign in to the existing one if the password matches (staff joining a second shop). */
  /** Waiting for the emailed code: who, and what to do after. */
  const [pending, setPending] = useState<{ email: string; then: Then } | null>(null);

  const [justJoined, setJustJoined] = useState(false);
  const joinedShown = useCallback(() => setJustJoined(false), []);

  /** Signed in: make the shop or join it if that's what they came for, then open the app. */
  const finish = useCallback(
    async (session: Session, then: Then): Promise<Result> => {
      const { membership: already } = await membershipFor(session.user.id);
      if (then.kind === 'start-shop' && !already) {
        const made = await supabase.rpc('create_shop', { shop_name: then.shopName.trim(), owner_person_id: OWNER_PERSON_ID });
        if (made.error) return { ok: false, message: friendly(made.error) };
      }
      if (then.kind === 'join') {
        const joined = await supabase.rpc('join_shop', { join_code: then.joinCode });
        if (joined.error) return { ok: false, message: friendly(joined.error) };
        setJustJoined(true);
      }
      await AsyncStorage.removeItem(DEMO_KEY);
      setPending(null);
      await settle(session);
      return { ok: true };
    },
    [settle],
  );

  /** A new account, or (for staff) the one they already have. No session yet means the emailed code comes next. */
  const signUpThen = useCallback(
    async (email: string, password: string, name: string, then: Then, allowExisting: boolean): Promise<Result> => {
      if (!supabaseReady) return { ok: false, message: NOT_SET_UP };
      try {
        const up = await supabase.auth.signUp({ email, password, options: { data: { name } } });
        if (!up.error && up.data.session) return finish(up.data.session, then);
        // With Confirm email on, Supabase doesn't say an email is taken (so nobody can fish for who has an
        // account): it answers as if it worked, with no sign-in methods on the user. No code is sent then.
        const taken = alreadyRegistered(up.error) || (!up.error && up.data.user?.identities?.length === 0);
        if (!up.error && !taken) {
          setPending({ email, then });
          return { ok: true, needsCode: true };
        }
        if (allowExisting && taken) {
          const inn = await supabase.auth.signInWithPassword({ email, password });
          if (!inn.error) return finish(inn.data.session, then);
          return { ok: false, message: friendly(inn.error) };
        }
        return { ok: false, message: friendly(up.error ?? { code: 'user_already_exists' }) };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [finish],
  );

  const signUpOwner = useCallback<Account['signUpOwner']>(
    ({ shopName, ownerName, email, password }) =>
      signUpThen(email.trim().toLowerCase(), password, ownerName.trim(), { kind: 'start-shop', shopName }, false),
    [signUpThen],
  );

  const joinShop = useCallback<Account['joinShop']>(
    async ({ name, login, password, code }) => {
      const who = loginFor(login);
      if (!who) return { ok: false, message: 'Type a phone number or an email address.' };
      const then: Then = { kind: 'join', joinCode: code };
      if (!who.phone) return signUpThen(who.address, password, name.trim(), then, true);
      if (!supabaseReady) return { ok: false, message: NOT_SET_UP };
      try {
        const { data, error } = await supabase.functions.invoke<{ ok: boolean; message?: string; existing?: boolean }>('staff-join', {
          body: { code, name: name.trim(), phone: who.phone, password },
        });
        if (error) return { ok: false, message: friendly(error) };
        if (!data?.ok) return { ok: false, message: data?.message ?? GENERIC };
        const inn = await supabase.auth.signInWithPassword({ email: who.address, password });
        if (!inn.error) return finish(inn.data.session, then);
        if (data.existing && inn.error.code === 'invalid_credentials') {
          return { ok: false, message: 'This number is already used in another shop. Type the password you chose there, or join with an email.' };
        }
        return { ok: false, message: friendly(inn.error) };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [finish, signUpThen],
  );

  const signIn = useCallback<Account['signIn']>(
    async ({ login, password }) => {
      if (!supabaseReady) return { ok: false, message: NOT_SET_UP };
      const address = loginFor(login)?.address ?? login.trim().toLowerCase();
      try {
        const { data, error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (!error) return finish(data.session, { kind: 'sign-in' });
        // Signed up but never typed the code: send a fresh one.
        if (error.code === 'email_not_confirmed') {
          const again = await supabase.auth.resend({ type: 'signup', email: address });
          if (again.error) return { ok: false, message: friendly(again.error) };
          setPending({ email: address, then: { kind: 'sign-in' } });
          return { ok: true, needsCode: true };
        }
        return { ok: false, message: friendly(error) };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [finish],
  );

  const checkEmailCode = useCallback<Account['checkEmailCode']>(
    async (code) => {
      if (!pending) return { ok: false, message: 'Start again: sign up or sign in.' };
      try {
        const { data, error } = await supabase.auth.verifyOtp({ email: pending.email, token: code.trim(), type: 'email' });
        if (error || !data.session) return { ok: false, message: friendly(error ?? { code: 'otp_expired' }) };
        return finish(data.session, pending.then);
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [finish, pending],
  );

  const sendCodeAgain = useCallback<Account['sendCodeAgain']>(async () => {
    if (!pending) return { ok: false, message: 'Start again: sign up or sign in.' };
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: pending.email });
      return error ? { ok: false, message: friendly(error) } : { ok: true };
    } catch (e) {
      return { ok: false, message: friendly(e as Error) };
    }
  }, [pending]);

  const finishShop = useCallback<Account['finishShop']>(
    async (input) => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return { ok: false, message: 'Sign in again first.' };
        const done =
          'code' in input
            ? await supabase.rpc('join_shop', { join_code: input.code })
            : await supabase.rpc('create_shop', { shop_name: input.shopName.trim(), owner_person_id: OWNER_PERSON_ID });
        if (done.error) return { ok: false, message: friendly(done.error) };
        if ('code' in input) setJustJoined(true);
        await settle(data.session);
        return { ok: true };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [settle],
  );

  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const deleteAccount = useCallback<Account['deleteAccount']>(
    async ({ password, shopName }) => {
      if (state.status !== 'signed-in' && state.status !== 'no-shop' && state.status !== 'shop-closed') {
        return { ok: false, message: 'Sign in first.' };
      }
      const { userId, email } = state;
      const shopId = 'membership' in state ? state.membership.shopId : undefined;
      try {
        // The password again, so nobody else holding the phone can delete the account.
        const check = await supabase.auth.signInWithPassword({ email, password });
        if (check.error) return { ok: false, message: friendly(check.error) };
        const { data, error } = await supabase.rpc('delete_my_account', { confirm_shop_name: shopName ?? null });
        if (error) return { ok: false, message: friendly(error) };
        await clearPhone(userId, shopId);
        if (data === 'deleted') {
          await supabase.auth.signOut().catch(() => {});
          setState({ status: 'signed-out' });
        } else {
          await settle(check.data.session);
        }
        // Once more, in case the shop screen saved one last time while closing.
        await clearPhone(userId, shopId);
        return { ok: true };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [state, settle],
  );

  const keepShop = useCallback<Account['keepShop']>(async () => {
    try {
      const { error } = await supabase.rpc('keep_my_shop');
      if (error) return { ok: false, message: friendly(error) };
      const { data } = await supabase.auth.getSession();
      await settle(data.session);
      return { ok: true };
    } catch (e) {
      return { ok: false, message: friendly(e as Error) };
    }
  }, [settle]);

  const sendResetCode = useCallback<Account['sendResetCode']>(async (email) => {
    if (!supabaseReady) return { ok: false, message: NOT_SET_UP };
    const address = email.trim().toLowerCase();
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(address);
      if (error) return { ok: false, message: friendly(error) };
      setResetSentTo(address);
      return { ok: true };
    } catch (e) {
      return { ok: false, message: friendly(e as Error) };
    }
  }, []);

  const resetPassword = useCallback<Account['resetPassword']>(
    async ({ code, password }) => {
      if (!resetSentTo) return { ok: false, message: 'Start again: type your email first.' };
      try {
        const { data, error } = await supabase.auth.verifyOtp({ email: resetSentTo, token: code.trim(), type: 'recovery' });
        if (error || !data.session) return { ok: false, message: friendly(error ?? { code: 'otp_expired' }) };
        const changed = await supabase.auth.updateUser({ password });
        if (changed.error) return { ok: false, message: friendly(changed.error) };
        setResetSentTo(null);
        return finish(data.session, { kind: 'sign-in' });
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [resetSentTo, finish],
  );

  const email = 'email' in state ? state.email : null;
  const checkPassword = useCallback<Account['checkPassword']>(
    async (password) => {
      if (!email) return { ok: false, message: 'Sign in first.' };
      try {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error?.code === 'invalid_credentials') return { ok: false, message: 'That is not your password. Try again.' };
        return error ? { ok: false, message: friendly(error) } : { ok: true };
      } catch (e) {
        return { ok: false, message: friendly(e as Error) };
      }
    },
    [email],
  );

  const signOut = useCallback(async () => {
    setJustJoined(false);
    await AsyncStorage.removeItem(DEMO_KEY);
    await removeLock('demo').catch(() => {});
    if (supabaseReady) await supabase.auth.signOut().catch(() => {});
    setState({ status: 'signed-out' });
  }, []);

  const value = useMemo<Account>(
    () => ({
      ...state,
      startDemo,
      signUpOwner,
      signIn,
      joinShop,
      justJoined,
      joinedShown,
      codeSentTo: pending?.email ?? null,
      checkEmailCode,
      sendCodeAgain,
      finishShop,
      deleteAccount,
      keepShop,
      sendResetCode,
      resetSentTo,
      resetPassword,
      checkPassword,
      signOut,
    }),
    [
      state,
      startDemo,
      signUpOwner,
      signIn,
      joinShop,
      justJoined,
      joinedShown,
      pending,
      checkEmailCode,
      sendCodeAgain,
      finishShop,
      deleteAccount,
      keepShop,
      sendResetCode,
      resetSentTo,
      resetPassword,
      checkPassword,
      signOut,
    ],
  );

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount(): Account {
  const a = useContext(AccountContext);
  if (!a) throw new Error('useAccount must be used inside <AccountProvider>');
  return a;
}

/** The owner's person id in a new shop's records. */
export const NEW_SHOP_OWNER_ID = OWNER_PERSON_ID;
