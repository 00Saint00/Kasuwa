/**
 * Step 1 demo: every shared component on one screen, using figures from the designs.
 * Not a real screen — it is replaced when Home is built.
 */
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BottomTabBar,
  Button,
  NairaText,
  OWNER_ONLY_TABS,
  OWNER_TABS,
  QuantityStepper,
  STAFF_TABS,
  StatTile,
  StatusCard,
} from '@/components/ui';

type BarMode = 'owner' | 'owner-only' | 'staff';

const PIECES_PER_CARTON = 40;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="font-label text-label uppercase tracking-wider text-ink-muted">
        {title}
      </Text>
      {children}
    </View>
  );
}

export default function ComponentDemo() {
  const [cartons, setCartons] = useState(2);
  const [count, setCount] = useState(30);
  const [mode, setMode] = useState<BarMode>('owner');
  const [ownerTab, setOwnerTab] = useState<string>('home');
  const [staffTab, setStaffTab] = useState<string>('today');
  const [busy, setBusy] = useState(false);

  const fakeSave = () => {
    setBusy(true);
    setTimeout(() => setBusy(false), 1200);
  };

  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-8 px-gutter pb-10 pt-4">
        <View className="gap-1">
          <Text accessibilityRole="header" className="font-display text-title text-ink">
            Kasuwa components
          </Text>
          <Text className="font-body text-body text-ink-muted">
            Step 1 demo. Every piece here is reused across all the screens.
          </Text>
        </View>

        <Section title="Naira text">
          <View className="gap-1 rounded-card border border-paper-line bg-paper-card p-card">
            <NairaText amount={612000} size="display" />
            <NairaText amount={94200} size="title" tone="green" />
            <NairaText amount={-4500} size="heading" tone="red" />
            <NairaText amount={12500} size="body" />
            <NairaText amount={1250.5} size="label" tone="muted" />
          </View>
        </Section>

        <Section title="Stat tiles">
          <View className="flex-row gap-3">
            <StatTile label="Money made" amount={38500} highlight onPress={() => {}} />
            <StatTile label="Profit" amount={9800} onPress={() => {}} />
          </View>
          <View className="flex-row gap-3">
            <StatTile size="sm" label="Shop expenses" amount={3200} onPress={() => {}} />
            <StatTile size="sm" label="Money spent" amount={450000} onPress={() => {}} />
          </View>
          <StatTile label="Stock on shelf is worth" amount={612000} hint="If you sell it all at your prices" />
          <View className="flex-row gap-3">
            <StatTile size="sm" label="Sold (30 days)" value="128" />
            <StatTile size="sm" label="Days with money missing" value="2" />
          </View>
        </Section>

        <Section title="Status cards">
          <StatusCard tone="green" title="Tunde: money matched every day" />
          <StatusCard tone="amber" title="3 items running low" message="Indomie Onion Chicken and 2 others are under 10 pieces." onPress={() => {}} />
          <StatusCard tone="red" title="Amaka: ₦4,500 missing yesterday" message="Which product? Tap to check the handover." onPress={() => {}} />
          <StatusCard tone="grey" title="Bisi: no sales today" />
          <StatusCard tone="amber" icon="wifi-off" title="Offline — saved on your phone" />
          <StatusCard tone="grey" icon="lock" title="Only the owner can see this" message="Buying prices, profit and staff money stay on Mama Ngozi's login." />
        </Section>

        <Section title="Quantity stepper">
          <View className="gap-3 rounded-card border border-paper-line bg-paper-card p-card">
            <Text className="font-label text-label text-ink">How many cartons?</Text>
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <QuantityStepper value={cartons} onChange={setCartons} label="Cartons of Indomie Chicken 70g" />
              <Text className="font-display text-heading text-green-ink">= {cartons * PIECES_PER_CARTON} pieces</Text>
            </View>
          </View>
          <View className="gap-3 rounded-card border-2 border-green bg-paper-card p-card">
            <Text className="font-body text-small text-ink-muted">Records say 32 pieces. Count the shelf and enter what you see.</Text>
            <QuantityStepper size="lg" value={count} onChange={setCount} label="Pieces counted of Indomie Chicken 70g" />
          </View>
        </Section>

        <Section title="Buttons">
          <Button label="Record sale" icon="plus" />
          <Button label="Continue" iconRight="arrow-right" loading={busy} onPress={fakeSave} />
          <Button label="Add expense" variant="secondary" icon="receipt" />
          <Button label="Record sale" variant="amber" size="lg" icon="plus" />
          <View className="flex-row gap-3">
            <Button label="Keep sale" variant="secondary" fullWidth={false} />
            <Button label="Void sale" variant="danger" fullWidth={false} />
          </View>
          <Button label="Flag it" variant="danger-secondary" />
          <Button label="Save price" disabled />
          <Button label="Staff? Log in with PIN" variant="link" icon="key" />
        </Section>

        <Section title="Tab bar">
          <View className="flex-row gap-2">
            {(['owner', 'owner-only', 'staff'] as const).map((m) => (
              <Button
                key={m}
                label={m === 'owner' ? '5 tabs' : m === 'owner-only' ? '4 tabs' : 'Staff'}
                variant={mode === m ? 'primary' : 'secondary'}
                fullWidth={false}
                accessibilityLabel={`Show the ${m === 'owner' ? 'owner' : m === 'owner-only' ? 'owner-only' : 'salesperson'} tab bar`}
                onPress={() => setMode(m)}
              />
            ))}
          </View>
          <Text className="font-body text-small text-ink-muted">The bar below changes. Tap its tabs to move the highlight.</Text>
        </Section>
      </ScrollView>

      {mode === 'staff' ? (
        <BottomTabBar tabs={STAFF_TABS} activeKey={staffTab} onSelect={setStaffTab} />
      ) : (
        <BottomTabBar
          tabs={mode === 'owner' ? OWNER_TABS : OWNER_ONLY_TABS}
          activeKey={ownerTab}
          onSelect={setOwnerTab}
        />
      )}
    </SafeAreaView>
  );
}
