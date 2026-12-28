/**
 * Screen 25 — Add or edit staff: name, phone, role, a 4-digit PIN for a shared
 * shop phone, and for managers only whether they can see buying prices and profit.
 * Each person needs a phone number or a PIN to get in. Adding the first person switches staff mode on.
 * Deactivating keeps every sale and handover they made.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BottomSheet,
  Button,
  ChipGroup,
  ConfirmDialog,
  Icon,
  ScreenHeader,
  StatusCard,
  SwitchRow,
  TextField,
  useToast,
} from '@/components/ui';
import { JoinCodeCard } from '@/components/shop/JoinCodeCard';
import { useShop } from '@/data/store';
import { checkPin, checkStaff, formatPhone, type PinProblem } from '@/domain';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

const ROLES = [
  { value: 'salesperson', label: 'Salesperson' },
  { value: 'manager', label: 'Manager' },
] as const;

const PIN_PROBLEM: Record<PinProblem, string> = {
  'not-4-digits': 'Type 4 numbers.',
  'too-easy': 'This PIN is too easy to guess. Choose another.',
  'not-the-same': 'The two PINs are not the same. Type them again.',
};

export default function EditStaffScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { data, saveStaff, setStaffActive } = useShop();
  const { role: myRole, staffMode, setStaffMode } = useSession();
  const toast = useToast();

  const person = id ? data.people.find((p) => p.id === id && p.role !== 'owner') : undefined;

  const [name, setName] = useState(person?.name ?? '');
  const [phone, setPhone] = useState(person?.phone ? formatPhone(person.phone) : '');
  const [role, setRole] = useState<'salesperson' | 'manager'>(person?.role === 'manager' ? 'manager' : 'salesperson');
  const [canSeeMoney, setCanSeeMoney] = useState(person?.canSeeMoney ?? false);
  const [pinSet, setPinSet] = useState(false);
  const [pinSheet, setPinSheet] = useState(false);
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

  const hasPin = pinSet || Boolean(person?.hasPin);
  const others = data.people.filter((p) => p.id !== person?.id);
  const check = checkStaff({ name, phone, hasPin }, others);
  const show = (p: keyof typeof check.problems) => tried && check.problems[p];
  const typedFirst = name.trim().split(' ')[0];
  /** "Amaka", or "they" before a name is typed. */
  const firstName = typedFirst || 'they';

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
    const saved = saveStaff({ id: person?.id, name, phone, role, canSeeMoney, pinSet });
    if (!saved) return;
    // Adding the first staff member switches on staff mode: the Staff tab and end-of-day handovers.
    if (!person && !staffMode) setStaffMode(true);
    toast.show(person ? `${saved.name} saved` : `${saved.name} added`);
    if (router.canGoBack()) router.back();
    else router.replace('/staff');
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
          helper={`So you can reach them. To use Ṣówóná on their own phone, ${firstName} needs a join code: save first, then open their name and tap Edit.`}
          error={phoneError}
        />

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Role</Text>
          <ChipGroup label="Role" options={ROLES} value={role} onChange={setRole} />
          <Text className="font-body text-small text-ink-muted">
            {role === 'manager'
              ? 'A manager can add stock, set prices, record sales and do the stock check.'
              : 'A salesperson records sales and sends the end of day. They never see your money.'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hasPin ? '4-digit PIN is set. Change PIN' : 'Set a 4-digit PIN'}
          onPress={() => setPinSheet(true)}
          className="min-h-tap flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card px-card py-3 active:bg-paper-sunk">
          <Icon name="key" size={20} color={colors.ink.muted} />
          <View className="flex-1">
            <Text className="font-label text-label text-ink">4-digit PIN</Text>
            <Text className="font-body text-small text-ink-muted">
              {hasPin ? '•••• (tap to change)' : 'For a shared shop phone (tap to set)'}
            </Text>
          </View>
          <Icon name="chevron-right" size={20} color={colors.ink.muted} />
        </Pressable>

        {show('no-way-in') ? (
          <StatusCard
            tone="amber"
            title="Add a phone number or set a PIN"
            message={typedFirst ? `${typedFirst} needs one of them to get into the app.` : 'They need one of them to get into the app.'}
          />
        ) : null}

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

        {person?.active ? <JoinCodeCard personId={person.id} firstName={person.name.split(' ')[0]} /> : null}
      </ScrollView>

      <View className="gap-1 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={person ? 'Save changes' : 'Save staff'} icon="check-circle" onPress={save} />
        {person ? (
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

      {pinSheet ? (
        <PinSheet
          name={firstName}
          onClose={() => setPinSheet(false)}
          onSave={() => {
            setPinSet(true);
            setPinSheet(false);
            toast.show('PIN set. Tell them the PIN yourself.');
          }}
        />
      ) : null}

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

/** Set a PIN: type it twice. The app keeps only that a PIN is set; the real app stores a hash, never the digits. */
function PinSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: () => void }) {
  const [pin, setPin] = useState('');
  const [again, setAgain] = useState('');
  const [tried, setTried] = useState(false);
  const problem = checkPin(pin, again);
  const digits = (t: string) => t.replace(/[^0-9]/g, '').slice(0, 4);

  return (
    <BottomSheet visible onClose={onClose} title="Set a 4-digit PIN">
      <Text className="font-body text-body text-ink-muted">
        {name === 'they' ? 'They use' : `${name} uses`} this PIN to open the app on the shop phone.
      </Text>
      <TextField
        label="PIN"
        value={pin}
        onChangeText={(t) => setPin(digits(t))}
        keyboardType="number-pad"
        inputMode="numeric"
        secureTextEntry
        maxLength={4}
        autoFocus
        error={tried && problem && problem !== 'not-the-same' ? PIN_PROBLEM[problem] : undefined}
      />
      <TextField
        label="Type it again"
        value={again}
        onChangeText={(t) => setAgain(digits(t))}
        keyboardType="number-pad"
        inputMode="numeric"
        secureTextEntry
        maxLength={4}
        error={tried && problem === 'not-the-same' ? PIN_PROBLEM[problem] : undefined}
      />
      <Button
        label="Set PIN"
        onPress={() => {
          setTried(true);
          if (!problem) onSave();
        }}
      />
    </BottomSheet>
  );
}
