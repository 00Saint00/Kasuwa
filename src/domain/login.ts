/** Signing in with email and password: the checks the screens show before anything is sent. */

/** Looks like an email address: something@something.something, no spaces. */
export const looksLikeEmail = (typed: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(typed.trim());

/** What is wrong with a new password, in plain words, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'At least 8 letters or numbers.';
  if (/^(.)\1+$/.test(password) || ['12345678', 'password', 'sowona123', 'kasuwa123', '87654321'].includes(password.toLowerCase())) {
    return 'That password is too easy to guess. Choose another.';
  }
  return null;
}
