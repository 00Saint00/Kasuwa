/**
 * Signing in with an email, or for staff a phone number, and a password: the checks the screens show before
 * anything is sent.
 */
import { formatPhone, normalisePhone } from './staff.ts';

/** Looks like an email address: something@something.something, no spaces. */
export const looksLikeEmail = (typed: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(typed.trim());

/**
 * Staff who join with a phone number get a login name made from it. No mail can ever reach an address ending in
 * .invalid, so nobody can use one to ask for a new password. The same name is in supabase/functions/staff-join.
 */
const PHONE_LOGIN = '@staff.sowona.invalid';

/** What Supabase knows this person as, from the email or phone number they typed. Null if it is neither. */
export function loginFor(typed: string): { address: string; phone: string | null } | null {
  const phone = normalisePhone(typed);
  if (phone && !typed.includes('@')) return { address: `${phone}${PHONE_LOGIN}`, phone };
  if (looksLikeEmail(typed)) return { address: typed.trim().toLowerCase(), phone: null };
  return null;
}

/** "0803 555 1212" for a phone login, otherwise the email itself. */
export const showLogin = (address: string) =>
  address.endsWith(PHONE_LOGIN) ? formatPhone(address.slice(0, -PHONE_LOGIN.length)) : address;

/** What is wrong with a new password, in plain words, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'At least 8 letters or numbers.';
  if (password.length > 72) return 'Too long. Use 72 letters or numbers at most.';
  if (/^(.)\1+$/.test(password) || ['12345678', 'password', 'sowona123', 'kasuwa123', '87654321'].includes(password.toLowerCase())) {
    return 'That password is too easy to guess. Choose another.';
  }
  return null;
}
