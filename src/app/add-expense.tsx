/**
 * Screen 21 — Add expense: how much, what it was for, an optional note, and the day.
 * Shop expenses are taken off profit, never off stock.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ChipGroup, NairaInput, ScreenHeader, TextField, useToast } from '@/components/ui';
import { useShop } from '@/data/store';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '@/data/types';
import type { Kobo } from '@/domain';
import { formatKobo } from '@/lib/naira';

const DAYS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
] as const;

export default function AddExpenseScreen() {
  const { addExpense } = useShop();
  const toast = useToast();
  const [amount, setAmount] = useState<Kobo | null>(null);
  const [category, setCategory] = useState<ExpenseCategory | null>(null);
  const [note, setNote] = useState('');
  const [day, setDay] = useState<'today' | 'yesterday'>('today');

  const ready = amount !== null && amount > 0 && category !== null;

  const save = () => {
    if (!ready || amount === null || category === null) return;
    const at = new Date();
    if (day === 'yesterday') at.setDate(at.getDate() - 1);
    addExpense({ amount, category, note, at });
    toast.show(`${formatKobo(amount)} expense saved`);
    router.back();
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Add expense" back />
        <NairaInput label="How much?" size="lg" value={amount} onChange={setAmount} placeholder="0" autoFocus />

        <View className="gap-2">
          <Text className="font-label text-label text-ink">What was it for?</Text>
          <ChipGroup label="What was it for?" options={EXPENSE_CATEGORIES} value={category} onChange={setCategory} />
        </View>

        <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="For example: bike to the market" />

        <View className="gap-2">
          <Text className="font-label text-label text-ink">When?</Text>
          <ChipGroup label="When?" options={DAYS} value={day} onChange={setDay} />
        </View>
      </ScrollView>

      <View className="gap-2 border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label={amount ? `Save expense — ${formatKobo(amount)}` : 'Save expense'} icon="check-circle" disabled={!ready} onPress={save} />
        <Text className="text-center font-body text-small text-ink-muted">
          {ready ? 'Shop expenses are taken off profit, never off stock.' : 'Type the amount and choose what it was for.'}
        </Text>
      </View>
    </SafeAreaView>
  );
}
