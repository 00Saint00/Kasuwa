/** The money figures for a period: the owner's Home, and the Money tab for managers the owner lets see them. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { PeriodTabs, StatTile } from '@/components/ui';
import { homeFigures } from '@/data/selectors';
import { useNow, useShop } from '@/data/store';
import { useSession } from '@/lib/session';
import { PERIOD_OPTIONS, type Period } from '@/lib/time';

const PERIOD_WORDS: Record<Period, string> = { today: 'today', week: 'this week', month: 'this month', quarter: 'this quarter' };

export function MoneyFigures() {
  const { data } = useShop();
  const { role } = useSession();
  const now = useNow();
  const [period, setPeriod] = useState<Period>('today');
  const figures = useMemo(() => homeFigures(data, period, now), [data, period, now]);

  return (
    <>
      <PeriodTabs label="Show figures for" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} />

      <View className="gap-3">
        <View className="flex-row gap-3">
          <StatTile label="Money made" amount={figures.moneyMade} highlight hint={`${figures.salesCount} sales ${PERIOD_WORDS[period]}`} />
          <StatTile
            label="Profit"
            amount={figures.profit}
            hint={figures.stockMissing ? 'After buying price, expenses and stock missing' : 'After buying price and expenses'}
          />
        </View>
        <View className="flex-row gap-3">
          <StatTile
            size="sm"
            label="Shop expenses"
            amount={figures.shopExpenses}
            hint={PERIOD_WORDS[period].replace(/^./, (c) => c.toUpperCase())}
            onPress={role === 'owner' ? () => router.push({ pathname: '/expenses', params: { period } }) : undefined}
          />
          <StatTile size="sm" label="Money spent on stock" amount={figures.moneySpent} />
        </View>
        <View className="flex-row gap-3">
          <StatTile size="sm" label="Stock on shelf is worth" amount={figures.stockWorth} hint="If you sell it all at your prices" />
          {figures.stockMissing ? (
            <StatTile size="sm" label="Stock missing" amount={figures.stockMissing} hint="From stock counts you accepted" />
          ) : null}
        </View>
      </View>
    </>
  );
}
