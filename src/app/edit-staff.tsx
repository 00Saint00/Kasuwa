/**
 * Screen 25 — Add or edit staff: name, phone, role, and for managers only whether they can see buying prices
 * and profit. They get in with a join code, shown as soon as a new person is saved. The 4-digit PIN for a shared
 * shop phone is left out until that sign-in is built. Adding the first person switches staff mode on.
 * Deactivating keeps every sale and handover they made.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  ChipGroup,
  ConfirmDialog,
  ScreenHeader,
  StatusCard,
  SwitchRow,
  TextField,
  useKeyboardOpen,
  useToast,
} from '@/components/ui';
import { JoinCodeCard } from '@/components/shop/JoinCodeCard';
import { useShop } from '@/data/store';
import { checkStaff, formatPhone } from '@/domain';
import { useAccount } from '@/lib/account';
import { useSession } from '@/lib/session';

const ROLES = [
  { value: 'salesperson', label: 'Salesperson' },
  { value: 'manager', label: 'Manager' },
] as const;

export default function EditStaffScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveStaff, setStaffActive } = useShop();
  const { role: myRole, staffMode, setStaffMode } = useSession();
  const account = useAccount();
  const toast = useToast();
  const typing = useKeyboardOpen();

  const person = id ? data.people.find((p) => p.id === id && p.role !== 'owner') : undefined;

  const [name, setName] = useState(person?.name ?? '');
  const [phone, setPhone] = useState(person?.phone ? formatPhone(person.phone) : '');
  const [role, setRole] = useState<'salesperson' | 'manager'>(person?.role === 'manager' ? 'manager' : 'salesperson');
  const [canSeeMoney, setCanSeeMoney] = useState(person?.canSeeMoney ?? false);
  /** The new person just saved: the form gives way to their join code. */
  const [added, setAdded] = useState<{ id: string; name: string } | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [tried, setTried] = useState(false);

  if (myRole !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Staff" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can add or change staff" />
      </SafeAreaView>
    );
  }
  if (id && !person) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Edit staff" back />
        <StatusCard tone="grey" title="Person not found" />
      </SafeAreaView>
    );
  }

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/staff');
  };

  if (added) {
    const first = added.name.split(' ')[0];
    return (
      <SafeAreaView className="flex-1 bg-paper">
        <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3">
          <ScreenHeader title={`${added.name} added`} back />
          <Text className="font-body text-body text-ink-muted">
            One more step: {first} needs a code to join your shop. They choose their own password, so you never need to know it.
          </Text>
          {account.status === 'signed-in' ? (
            <JoinCodeCard personId={added.id} firstName={first} />
          ) : (
            <StatusCard tone="grey" title="This is the demo shop" message="In your own shop, you make their join code here." />
          )}
          <Text className="font-body text-small text-ink-muted">
            You can make a code later too: go to Staff, their name, then Edit.
          </Text>
        </ScrollView>
        <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
          <Button label="Done" icon="check-circle" onPress={leave} />
        </View>
      </SafeAreaView>
    );
  }

  const others = data.people.filter((p) => p.id !== person?.id);
  const check = checkStaff({ name, phone }, others);
  const show = (p: keyof typeof check.problems) => tried && check.problems[p];
  const nameError = show('name-missing')
    ? 'Type their name.'
    : show('name-taken')
      ? 'Someone in your shop already has this name. Add a surname so you can tell them apart.'
      : undefined;
  const phoneError = show('phone-not-valid')
    ? 'Check the number. It has 11 numbers, like 0803 555 1212.'
    : show('phone-taken')
      ? 'This number is already used by someone in your shop.'
      : undefined;

  const save = () => {
    setTried(true);
    if (!check.ok) return;
    const saved = saveStaff({ id: person?.id, name, phone, role, canSeeMoney });
    if (!saved) return;
    // Adding the first staff member switches on staff mode: the Staff tab and end-of-day handovers.
    if (!person && !staffMode) setStaffMode(true);
    if (!person) {
      setAdded({ id: saved.id, name: saved.name });
      return;
    }
    toast.show(`${saved.name} saved`);
    leave();
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title={person ? 'Edit staff' : 'Add staff'} back />

        {person && !person.active ? (
          <StatusCard
            tone="grey"
            icon="user-x"
            title={`${person.name} is deactivated`}
            message="They can't get into the app. Their past sales and handovers are kept."
          />
        ) : null}

        <TextField
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="For example: Amaka Okafor"
          autoCapitalize="words"
          autoComplete="off"
          error={nameError}
        />

        <TextField
          label="Phone number (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="0803 555 1212"
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="off"
          helper="So you can reach them. They choose how they sign in when they join."
          error={phoneError}
        />

        {person?.active ? <JoinCodeCard personId={person.id} firstName={person.name.split(' ')[0]} /> : null}

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Role</Text>
          <ChipGroup label="Role" options={ROLES} value={role} onChange={setRole} />
          <Text className="font-body text-small text-ink-muted">
            {role === 'manager'
              ? 'A manager can add stock, set prices, record sales and do the stock check.'
              : 'A salesperson records sales and sends the end of day. They never see your money.'}
          </Text>
        </View>

        <SwitchRow
          label="Can see cost and profit"
          helper={
            role === 'manager'
              ? 'Buying prices, profit and what your stock is worth.'
              : 'Managers only. Salespeople never see your money.'
          }
          value={role === 'manager' && canSeeMoney}
          onChange={setCanSeeMoney}
          disabled={role !== 'manager'}
        />

      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={person ? 'Save changes' : 'Save staff'} icon="check-circle" onPress={save} />
        {/* Out of the way while typing: little room, and easy to hit by mistake. */}
        {person && !typing ? (
          person.active ? (
            <Button
              label={`Deactivate ${person.name.split(' ')[0]}`}
              variant="danger-secondary"
              icon="user-x"
              onPress={() => setConfirmDeactivate(true)}
            />
          ) : (
            <Button
              label={`Bring back ${person.name.split(' ')[0]}`}
              variant="link"
              onPress={() => {
                setStaffActive(person.id, true);
                toast.show(`${person.name} can get in again`);
              }}
            />
          )
        ) : null}
      </View>

      {person ? (
        <ConfirmDialog
          visible={confirmDeactivate}
          title={`Deactivate ${person.name}?`}
          message="They are locked out as soon as both phones have data. Their past sales and handovers stay in your records."
          cancelLabel="Cancel"
          confirmLabel="Deactivate"
          destructive
          onCancel={() => setConfirmDeactivate(false)}
          onConfirm={() => {
            setStaffActive(person.id, false);
            setConfirmDeactivate(false);
            toast.show(`${person.name} deactivated`);
            // Their month page would be about someone who has left, so go straight back to Staff.
            router.dismissTo('/staff');
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
