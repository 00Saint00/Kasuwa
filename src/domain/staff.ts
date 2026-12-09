/**
 * Adding and changing staff. Each person needs a way to get in: their own phone number (they get a code by SMS)
 * or a 4-digit PIN for a shared shop phone. Names must be different so the owner can tell people apart
 * in handovers and the Sales log.
 */
import { sameName } from './names.ts';

export type StaffInput = {
  name: string;
  /** As typed: "0803 555 1212", "+234 803 555 1212" or empty. */
  phone: string;
  /** True when a PIN has been set now or before. */
  hasPin: boolean;
};

export type StaffProblem = 'name-missing' | 'name-taken' | 'phone-not-valid' | 'phone-taken' | 'no-way-in';

export type StaffCheck = { ok: boolean; problems: Partial<Record<StaffProblem, true>> };

/**
 * A Nigerian mobile number in the form 0XXXXXXXXXX (11 digits), or null if it isn't one.
 * Accepts +234 / 234 at the start and any spaces or dashes.
 */
export function normalisePhone(typed: string): string | null {
  let digits = typed.replace(/[^0-9]/g, '');
  if (digits.startsWith('234')) digits = `0${digits.slice(3)}`;
  if (digits.length === 10 && !digits.startsWith('0')) digits = `0${digits}`;
  return /^0[789][01]\d{8}$/.test(digits) ? digits : null;
}

/** "08035551212" → "0803 555 1212". */
export const formatPhone = (phone: string) => phone.replace(/^(\d{4})(\d{3})(\d{4})$/, '$1 $2 $3');

/**
 * Checks a new or changed staff member against everyone else in the shop (`others` leaves out the person
 * being edited). Inactive people still count for phone numbers, so a number can't belong to two people.
 */
export function checkStaff(
  input: StaffInput,
  others: readonly { name: string; phone?: string; active: boolean }[],
): StaffCheck {
  const problems: StaffCheck['problems'] = {};
  const name = input.name.trim();
  const phoneTyped = input.phone.trim();
  const phone = phoneTyped ? normalisePhone(phoneTyped) : null;

  if (!name) problems['name-missing'] = true;
  else if (others.some((o) => o.active && sameName(o.name, name))) problems['name-taken'] = true;

  if (phoneTyped && !phone) problems['phone-not-valid'] = true;
  else if (phone && others.some((o) => o.phone === phone)) problems['phone-taken'] = true;

  if (!phoneTyped && !input.hasPin) problems['no-way-in'] = true;

  return { ok: Object.keys(problems).length === 0, problems };
}

export type PinProblem = 'not-4-digits' | 'too-easy' | 'not-the-same';

/** Four digits, not something anyone would guess first (1111, 1234, 4321), typed the same twice. */
export function checkPin(pin: string, again: string): PinProblem | null {
  if (!/^\d{4}$/.test(pin)) return 'not-4-digits';
  if (isEasyPin(pin)) return 'too-easy';
  if (pin !== again) return 'not-the-same';
  return null;
}

export function isEasyPin(pin: string): boolean {
  if (/^(\d)\1{3}$/.test(pin)) return true;
  const d = [...pin].map(Number);
  const steps = d.slice(1).map((x, i) => x - d[i]);
  return steps.every((s) => s === 1) || steps.every((s) => s === -1);
}
