/**
 * Screen 27 — Shop settings: shop and owner names, shop phone, whether staff may change prices at the till
 * (lowering one always needs a reason), the "warn me at" level for new products, and the stock-check reminder.
 * There is no lowest price: that was dropped after the brief (PLAN.md, decision 2).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, ChipGroup, QuantityStepper, ScreenHeader, StatusCard, SwitchRow, TextField, useToast } from '@/components/ui';
import { useShop } from '@/data/store';
import { formatPhone, normalisePhone } from '@/domain';
import { useSession } from '@/lib/session';

const REMINDERS = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
] as const;

export default function ShopSettingsScreen() {
  const { data, updateShop } = useShop();
  const { role } = useSession();
  const toast = useToast();
  const shop = data.shop;

  const [name, setName] = useState(shop.name);
  const [ownerName, setOwnerName] = useState(shop.ownerName);
  const [phone, setPhone] = useState(shop.phone ? formatPhone(shop.phone) : '');
  const [staffCanChangePrices, setStaffCanChangePrices] = useState(shop.staffCanChangePrices);
  const [lowStock, setLowStock] = useState(shop.defaultLowStock);
  const [reminder, setReminder] = useState(shop.stockCheckReminder);
  const [tried, setTried] = useState(false);

  if (role !== 'owner') {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Shop settings" back />
        <StatusCard tone="grey" icon="lock" title="Only the owner can change shop settings" />
      </SafeAreaView>
    );
  }

  const phoneOk = !phone.trim() || normalisePhone(phone) !== null;
  const nameError = tried && !name.trim() ? 'Type the shop name.' : undefined;
  const ownerError = tried && !ownerName.trim() ? 'Type your name.' : undefined;
  const phoneError = tried && !phoneOk ? 'Check the number. It has 11 numbers, like 0803 111 2222.' : undefined;

  const save = () => {
    setTried(true);
    if (!name.trim() || !ownerName.trim() || !phoneOk) return;
    updateShop({
      name,
      ownerName,
      phone: phone.trim() ? (normalisePhone(phone) ?? undefined) : undefined,
      staffCanChangePrices,
      defaultLowStock: lowStock,
      stockCheckReminder: reminder,
    });
    toast.show('Settings saved');
    if (router.canGoBack()) router.back();
    else router.replace('/more');
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
        <ScreenHeader title="Shop settings" back />

        <TextField label="Shop name" value={name} onChangeText={setName} autoCapitalize="words" error={nameError} />
        <TextField label="Owner name" value={ownerName} onChangeText={setOwnerName} autoCapitalize="words" error={ownerError} />
        <TextField
          label="Shop phone (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="0803 111 2222"
          keyboardType="phone-pad"
          inputMode="tel"
          error={phoneError}
        />

        <SwitchRow
          label="Let staff change prices"
          helper={staffCanChangePrices ? 'If they lower a price, they must choose a reason. You see every one.' : 'Staff sell at your prices only.'}
          value={staffCanChangePrices}
          onChange={setStaffCanChangePrices}
        />

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Warn me when stock is low</Text>
          <View className="flex-row items-center justify-between gap-3 rounded-card border border-paper-line bg-paper-card px-card py-2">
            <Text className="flex-1 font-body text-body text-ink">Warn me at</Text>
            <QuantityStepper value={lowStock} onChange={setLowStock} min={0} max={999} label="Warn me at, pieces" />
            <Text className="font-body text-body text-ink-muted">pieces</Text>
          </View>
          <Text className="font-body text-small text-ink-muted">
            For new products. You can change it for each product on its page.
          </Text>
        </View>

        <View className="gap-2">
          <Text className="font-label text-label text-ink">Stock check reminder</Text>
          <ChipGroup label="Stock check reminder" options={REMINDERS} value={reminder} onChange={setReminder} />
          <Text className="font-body text-small text-ink-muted">Reminders start once notifications are added to the app.</Text>
        </View>
      </ScrollView>

      <View className="border-t border-paper-line bg-paper px-gutter pb-4 pt-3">
        <Button label="Save settings" icon="check-circle" onPress={save} />
      </View>
    </SafeAreaView>
  );
}
