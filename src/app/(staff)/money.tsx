/** Money tab: only for managers the owner lets see buying prices and profit. */
import { ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MoneyFigures } from '@/components/shop/MoneyFigures';

export default function MoneyScreen() {
  return (
    <SafeAreaView edges={['top']} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-4 px-gutter pb-6 pt-3">
        <Text accessibilityRole="header" className="font-display text-title text-ink">
          Money
        </Text>
        <MoneyFigures />
      </ScrollView>
    </SafeAreaView>
  );
}
