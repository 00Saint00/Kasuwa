/**
 * Screens 17 and 19 — Sales. Two views: the Sales log (every sale with time, items, payment and who sold) and
 * Best and slow (every item ranked, families, and stock not selling).
 */
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BestAndSlow } from "@/components/shop/BestAndSlow";
import { DayCalendar, dayKey } from "@/components/shop/DayCalendar";
import { SaleRow } from "@/components/shop/SaleRow";
import {
  BottomSheet,
  Button,
  ChipGroup,
  EmptyState,
  Icon,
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
import { formatDate, formatDay, isSameDay, periodStart, type Period } from "@/lib/time";
import { colors } from "@/theme";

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
  /** A day picked on the calendar. While set, the log shows only that day. */
  const [day, setDay] = useState<Date | null>(null);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const switchView = (next: SalesView) => {
    // A single day says little about best and slow sellers, so that view opens on the week.
    if (next === "best" && period === "today") setPeriod("week");
    if (next === "best") setDay(null);
    setView(next);
  };

  const inPeriod = useMemo(
    () =>
      day
        ? salesBetween(data, day, new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1))
        : salesBetween(data, periodStart(period, now)),
    [data, period, now, day],
  );
  const daysWithSales = useMemo(
    () => new Set(data.sales.filter((s) => !s.voided).map((s) => dayKey(s.at))),
    [data],
  );
  const pickPeriod = (p: Exclude<Period, "quarter">) => {
    setDay(null);
    setPeriod(p);
  };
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
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            {day ? (
              <View className="min-h-tap flex-row items-center gap-2 self-start rounded-full border-2 border-green bg-green-tint pl-4">
                <Text className="font-label text-label text-green-ink">
                  {isSameDay(day, now) ? "Today" : formatDay(day)}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Stop showing one day"
                  onPress={() => setDay(null)}
                  className="h-tap w-tap items-center justify-center">
                  <Icon name="x" size={18} color={colors.green.ink} />
                </Pressable>
              </View>
            ) : (
              <ChipGroup
                label="Show sales for"
                options={PERIODS}
                value={period}
                onChange={pickPeriod}
              />
            )}
          </View>
          {view === "log" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pick a day on the calendar"
              onPress={() => setCalendarOpen(true)}
              className="h-tap w-tap items-center justify-center rounded-sm border border-paper-line bg-paper-card active:bg-paper-sunk">
              <Icon name="calendar" size={22} color={colors.ink.DEFAULT} />
            </Pressable>
          ) : null}
        </View>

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
                      : day && !isSameDay(day, now) ? "No sales that day" : "No sales yet"
                }
                message={
                  show === "price-changed"
                    ? "Every sale in this period was at your prices."
                    : show === "edited"
                      ? "No sale in this period was changed after it was recorded."
                      : day
                        ? "Nothing was sold on this day. Pick another day on the calendar."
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
                    showDay={!day && period !== "today"}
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

      <BottomSheet
        visible={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        title="Pick a day"
      >
        <DayCalendar
          selected={day}
          now={now}
          marked={daysWithSales}
          onPick={(d) => {
            setDay(d);
            setShow("all");
            setCalendarOpen(false);
          }}
        />
      </BottomSheet>
    </SafeAreaView>
  );
}
