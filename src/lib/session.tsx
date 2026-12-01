/**
 * TEMPORARY session state — in memory only, so the app shell can be tried in both views.
 * Replaced by Supabase auth (owner phone OTP, staff PIN / own phone) in a later step.
 */
import { createContext, useContext, useMemo, useState } from 'react';

export type Role = 'owner' | 'salesperson';

type Session = {
  role: Role;
  /** Staff mode switches on when the owner adds her first staff member. Off = owner-only mode (4 tabs). */
  staffMode: boolean;
  shopName: string;
  /** Who is using the phone — matches a person in the shop data. */
  personId: string;
  personName: string;
  setRole: (role: Role) => void;
  setStaffMode: (on: boolean) => void;
};

const SessionContext = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<Role>('owner');
  const [staffMode, setStaffMode] = useState(true);

  const value = useMemo<Session>(
    () => ({
      role,
      staffMode,
      shopName: 'Ngozi Stores',
      personId: role === 'owner' ? 'ngozi' : 'amaka',
      personName: role === 'owner' ? 'Ngozi' : 'Amaka',
      setRole,
      setStaffMode,
    }),
    [role, staffMode],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <SessionProvider>');
  return s;
}
