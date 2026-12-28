/**
 * Who is using the app right now: owner, manager or salesperson, and which person in the shop's records.
 *
 * A real account takes its role and person from Supabase (see account.tsx). The demo shop keeps the old
 * testing switch between Ngozi (owner), Bisi (manager) and Amaka (salesperson).
 * Staff mode is on once the shop has any active staff; the demo can force it on or off for testing.
 */
import { createContext, useContext, useMemo, useState } from 'react';

import { useShop } from '@/data/store';
import { useAccount } from '@/lib/account';

export type Role = 'owner' | 'manager' | 'salesperson';

const DEMO_PERSON: Record<Role, string> = { owner: 'ngozi', manager: 'bisi', salesperson: 'amaka' };

type Session = {
  role: Role;
  /** Owner and managers: add stock, set prices, stock checks, exact numbers left. */
  managesStock: boolean;
  /** Buying prices, profit and everyone's sales: the owner, and managers they allow. */
  seesMoney: boolean;
  /** On when the shop has staff (5 tabs). Off = owner-only mode (4 tabs). */
  staffMode: boolean;
  shopName: string;
  /** Who is using the phone — matches a person in the shop data. */
  personId: string;
  personName: string;
  /** True for the sample shop with no account. */
  demo: boolean;
  /** Demo only: switch between the owner, manager and salesperson views. */
  setRole: (role: Role) => void;
  /** Demo only: force staff mode on or off. */
  setStaffMode: (on: boolean) => void;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const account = useAccount();
  const { data } = useShop();
  const demo = account.status === 'demo';
  const [demoRole, setDemoRole] = useState<Role>('owner');
  const [forcedStaffMode, setForcedStaffMode] = useState<boolean | null>(null);

  const value = useMemo<Session>(() => {
    const membership = account.status === 'signed-in' ? account.membership : null;
    const role: Role = membership ? membership.role : demoRole;
    const personId = membership ? membership.personId : DEMO_PERSON[role];
    const person = data.people.find((p) => p.id === personId);
    const hasStaff = data.people.some((p) => p.active && p.role !== 'owner');
    return {
      role,
      managesStock: role !== 'salesperson',
      seesMoney: role === 'owner' || (role === 'manager' && Boolean(membership ? membership.seesMoney : person?.canSeeMoney)),
      staffMode: demo ? (forcedStaffMode ?? true) : hasStaff,
      shopName: data.shop.name,
      personId,
      personName: (person?.name ?? (account.status === 'signed-in' ? account.name : '')).split(' ')[0] || 'there',
      demo,
      setRole: setDemoRole,
      setStaffMode: setForcedStaffMode,
    };
  }, [account, data.people, data.shop.name, demo, demoRole, forcedStaffMode]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <SessionProvider>');
  return s;
}
