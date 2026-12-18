/**
 * A month calendar for picking one day. Days with sales get a dot; days after today can't be picked.
 * Weeks start on Monday.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { isSameDay, startOfDay } from '@/lib/time';
import { colors } from '@/theme';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "2026-12-8": the key for a day in `marked`. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

/** The days of a month laid out in weeks from Monday, with nulls before the 1st and after the last day. */
export function monthGrid(year: number, month: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const blanks = (first.getDay() + 6) % 7;
  const cells: (Date | null)[] = [...Array(blanks).fill(null), ...Array.from({ length: days }, (_, i) => new Date(year, month, i + 1))];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

export function DayCalendar({
  selected,
  now,
  marked,
  onPick,
}: {
  selected: Date | null;
  now: Date;
  /** Days that have sales, by dayKey. */
  marked: ReadonlySet<string>;
  onPick: (day: Date) => void;
}) {
  const start = selected ?? now;
  const [view, setView] = useState({ year: start.getFullYear(), month: start.getMonth() });
  const today = startOfDay(now);
  const atThisMonth = view.year === now.getFullYear() && view.month === now.getMonth();
  const move = (by: number) => {
    const d = new Date(view.year, view.month + by, 1);
    setView({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={() => move(-1)}
          className="h-tap w-tap items-center justify-center rounded-sm active:bg-paper-sunk">
          <Icon name="chevron-left" size={22} color={colors.ink.DEFAULT} />
        </Pressable>
        <Text accessibilityRole="header" className="font-display text-heading text-ink">
          {MONTHS[view.month]} {view.year}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: atThisMonth }}
          disabled={atThisMonth}
          onPress={() => move(1)}
          className={`h-tap w-tap items-center justify-center rounded-sm active:bg-paper-sunk ${atThisMonth ? 'opacity-30' : ''}`}>
          <Icon name="chevron-right" size={22} color={colors.ink.DEFAULT} />
        </Pressable>
      </View>

      <View className="flex-row">
        {WEEKDAYS.map((w) => (
          <Text key={w} className="flex-1 text-center font-label text-small text-ink-muted">
            {w}
          </Text>
        ))}
      </View>

      {monthGrid(view.year, view.month).map((week, w) => (
        <View key={w} className="flex-row">
          {week.map((day, i) => {
            if (!day) return <View key={i} className="h-12 flex-1" />;
            const future = day > today;
            const isPicked = !!selected && isSameDay(day, selected);
            const isToday = isSameDay(day, now);
            const hasSales = marked.has(dayKey(day));
            return (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${day.getDate()} ${MONTHS[day.getMonth()]}${isToday ? ', today' : ''}${hasSales ? ', has sales' : ', no sales'}`}
                accessibilityState={{ selected: isPicked, disabled: future }}
                disabled={future}
                onPress={() => onPick(day)}
                className="h-12 flex-1 items-center justify-center">
                <View
                  className={`h-10 w-10 items-center justify-center rounded-full ${
                    isPicked ? 'bg-green' : isToday ? 'border border-green' : ''
                  }`}>
                  <Text
                    className={`font-body-semibold text-body ${isPicked ? 'text-white' : future ? 'text-ink-muted opacity-40' : 'text-ink'}`}>
                    {day.getDate()}
                  </Text>
                  {hasSales && !isPicked ? <View className="absolute bottom-1 h-1.5 w-1.5 rounded-full bg-green" /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
      <Text className="font-body text-small text-ink-muted">A green dot means there were sales that day.</Text>
    </View>
  );
}
