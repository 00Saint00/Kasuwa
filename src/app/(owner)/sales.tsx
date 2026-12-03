/**
 * Screens 17 and 19 — Sales. Two views: the Sales log (every sale with time, items, payment and who sold) and
 * Best and slow (every item ranked, families, and stock not selling).
 */
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BestAndSlow } from "@/components/shop/BestAndSlow";
import { SaleRow } from "@/components/shop/SaleRow";
import {
  Button,
  ChipGroup,
  EmptyState,
  NairaText,
  PeriodTabs,
} from "@/components/ui";
import {
  hasPriceChange,
  keptSales,
  salesBetween,
  saleTotalOf,
  wasEdited,
} from "@/data/selectors";
import { useNow, useShop } from "@/data/store";
import { sum } from "@/domain";
import { formatDate, periodStart, type Period } from "@/lib/time";

const PERIODS = [
  { value: "today", label: "Today" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
] as const;

const SHOW = [
  { value: "all", label: "All sales" },
  { value: "price-changed", label: "Price changed", icon: "tag" },
  { value: "edited", label: "Edited", icon: "edit" },
] as const;
type Show = (typeof SHOW)[number]["value"];

const VIEWS = [
  { value: "log", label: "Sales log" },
  { value: "best", label: "Best and slow" },
] as const;
type SalesView = (typeof VIEWS)[number]["value"];

export default function SalesScreen() {
  const { data } = useShop();
  const now = useNow();
  const [period, setPeriod] = useState<Exclude<Period, "quarter">>("today");
  const [show, setShow] = useState<Show>("all");
  const [view, setView] = useState<SalesView>("log");

  const switchView = (next: SalesView) => {
    // A single day says little about best and slow sellers, so that view opens on the week.
    if (next === "best" && period === "today") setPeriod("week");
    setView(next);
  };

  const inPeriod = useMemo(
    () => salesBetween(data, periodStart(period, now)),
    [data, period, now],
  );
  const listed = inPeriod
    .filter(
      (s) =>
        show === "all" ||
        (show === "edited" ? wasEdited(s) || s.voidRequest : hasPriceChange(s)),
    )
    .sort((a, b) => b.at.getTime() - a.at.getTime());
  const kept = keptSales(inPeriod);
  const total = sum(kept.map(saleTotalOf));

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-paper">
      <ScrollView contentContainerClassName="gap-3 px-gutter pb-6 pt-3">
        <View className="flex-row items-baseline justify-between">
          <Text
            accessibilityRole="header"
            className="font-display text-title text-ink"
          >
            Sales
          </Text>
          <Text className="font-body-semibold text-small text-ink-muted">
            Today, {formatDate(now)}
          </Text>
        </View>

        <PeriodTabs
          label="Sales view"
          options={VIEWS}
          value={view}
          onChange={switchView}
        />
        <ChipGroup
          label="Show sales for"
          options={PERIODS}
          value={period}
          onChange={setPeriod}
        />

        {view === "best" ? (
          <BestAndSlow data={data} period={period} now={now} />
        ) : (
          <>
            <ChipGroup
              label="Which sales"
              options={SHOW}
              value={show}
              onChange={setShow}
            />

            <View className="flex-row items-baseline justify-between">
              <NairaText amount={total} size="title" />
              <Text className="font-body text-small text-ink-muted">
                {kept.length} {kept.length === 1 ? "sale" : "sales"}
              </Text>
            </View>

            {listed.length === 0 ? (
              <EmptyState
                icon="sales"
                title={
                  show === "price-changed"
                    ? "No price changes"
                    : show === "edited"
                      ? "No sales fixed"
                      : "No sales yet"
                }
                message={
                  show === "price-changed"
                    ? "Every sale in this period was at your prices."
                    : show === "edited"
                      ? "No sale in this period was changed after it was recorded."
                      : "Tap Record sale after each customer. Every sale is saved, even without data."
                }
              />
            ) : (
              <View className="overflow-hidden rounded-card border border-paper-line bg-paper-card">
                {listed.slice(0, 80).map((s, i) => (
                  <SaleRow
                    key={s.id}
                    data={data}
                    sale={s}
                    now={now}
                    first={i === 0}
                    showDay={period !== "today"}
                  />
                ))}
              </View>
            )}
          </>
        )}

        <Button
          label="Record sale"
          icon="plus"
          onPress={() => router.push("/record-sale/find")}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
