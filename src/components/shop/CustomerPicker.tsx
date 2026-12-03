/**
 * "Who is buying?" for Pay later. Type a few letters: people already on the list show first, so
 * "Mama Chidi" isn't added three times with different spellings. Not there? Add them, with a phone number if
 * they give one (for a WhatsApp reminder later).
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Icon, TextField } from '@/components/ui';
import { balanceOf, findCustomer } from '@/data/selectors';
import { useShop } from '@/data/store';
import { matchNames, sameName } from '@/domain';
import { formatKobo } from '@/lib/naira';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

export function CustomerPicker({ value, onChange }: { value: string | null; onChange: (customerId: string | null) => void }) {
  const { data, addCustomer } = useShop();
  const { personId } = useSession();
  const [query, setQuery] = useState('');
  const [phone, setPhone] = useState('');
  const [adding, setAdding] = useState(false);

  const chosen = findCustomer(data, value ?? undefined);
  if (chosen) {
    const owed = balanceOf(data, chosen).owed;
    return (
      <View className="gap-1.5">
        <Text className="font-label text-label text-ink">Who is buying?</Text>
        <View className="min-h-button flex-row items-center gap-3 rounded-field border-2 border-green bg-paper-card px-4 py-2">
          <Icon name="staff" size={20} color={colors.green.ink} />
          <View className="flex-1">
            <Text className="font-label text-label text-ink">{chosen.name}</Text>
            <Text className="font-body text-small text-ink-muted">
              {[chosen.phone, owed ? `Already owes ${formatKobo(owed)}` : null].filter(Boolean).join(' · ') || 'No phone number'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Change customer, now ${chosen.name}`}
            onPress={() => {
              onChange(null);
              setQuery('');
            }}
            className="min-h-tap justify-center">
            <Text className="font-label text-label text-green-ink">Change</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const matches = matchNames(query, data.customers, (c) => c.name);
  const exact = matches.some((c) => sameName(c.name, query));
  const typed = query.replace(/\s+/g, ' ').trim();

  const save = () => {
    if (!typed) return;
    const c = addCustomer({ name: typed, phone, byId: personId });
    onChange(c.id);
    setAdding(false);
    setPhone('');
  };

  return (
    <View className="gap-2">
      <TextField
        label="Who is buying? (required)"
        helper="Type their name. People already on the list show below."
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          setAdding(false);
        }}
        placeholder="For example: Mama Chidi"
        autoCapitalize="words"
      />
      {matches.map((c) => {
        const owed = balanceOf(data, c).owed;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={`Choose ${c.name}${owed ? `, already owes ${formatKobo(owed)}` : ''}`}
            onPress={() => onChange(c.id)}
            className="min-h-tap flex-row items-center gap-3 rounded-card border border-paper-line bg-paper-card px-card py-2 active:bg-paper-sunk">
            <Icon name="staff" size={18} color={colors.ink.muted} />
            <Text className="flex-1 font-label text-label text-ink">{c.name}</Text>
            {owed ? <Text className="font-body text-small text-amber-ink">Owes {formatKobo(owed)}</Text> : null}
            <Icon name="chevron-right" size={18} color={colors.ink.muted} />
          </Pressable>
        );
      })}
      {typed && !exact ? (
        adding ? (
          <View className="gap-2 rounded-card border border-paper-line bg-paper-sunk p-card">
            <Text className="font-label text-label text-ink">New customer: {typed}</Text>
            <TextField
              label="Phone number (optional)"
              helper="For a WhatsApp reminder later"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="0803 555 1212"
            />
            <Button label={`Save ${typed}`} icon="check" onPress={save} />
          </View>
        ) : (
          <Button label={`Add new customer: ${typed}`} variant="secondary" icon="plus" onPress={() => setAdding(true)} />
        )
      ) : null}
    </View>
  );
}
