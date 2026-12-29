/**
 * Screens 31–32 — End of day. A cash handover, never a sales target. The salesperson counts the cash, checks the
 * transfers that reached the shop, and sends it to the owner. It is a blind count: no money figure from the records
 * shows until they have typed what they counted, so they can't copy the expected amount. Those sales then lock for them.
 * They can keep selling after sending; the next handover covers only the newer sales.
 */
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  Button,
  Card,
  EmptyState,
  Icon,
  NairaInput,
  NairaText,
  StatusCard,
  TextField,
} from "@/components/ui";
import {
  collectedByMethod,
  customerName,
  handoversToday,
  handoverSummary,
  itemsSold,
  keptSales,
  methodLabel,
  notHandedOver,
  paymentsNotHandedOver,
  saleTotalOf,
} from "@/data/selectors";
import { useNow, useShop } from "@/data/store";
import {
  checkMyDay,
  soldByMethod,
  sum,
  type Kobo,
  type MyDayCheck,
} from "@/domain";
import { formatKobo } from "@/lib/naira";
import { useSession } from "@/lib/session";
import { formatDay, formatTime } from "@/lib/time";
import { colors } from "@/theme";

function Row({
  label,
  amount,
  bold,
}: {
  label: string;
  amount: Kobo;
  bold?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <Text
        className={`flex-1 font-body text-body ${bold ? "font-label text-ink" : "text-ink-muted"}`}
      >
        {label}
      </Text>
      <NairaText amount={amount} size="label" />
    </View>
  );
}

/** The live line under the fields: matches, less or more. */
function MyDayStatus({
  check,
  sent = false,
}: {
  check: MyDayCheck;
  sent?: boolean;
}) {
  if (check.status === "matches" || check.status === "no-sales") {
    return (
      <StatusCard
        tone="green"
        title="Matches your sales"
        message={`Cash ${formatKobo(check.cash.handedOver)} of ${formatKobo(check.cash.sold)} · Transfer ${formatKobo(check.transfer.received)} of ${formatKobo(check.transfer.sold)}`}
      />
    );
  }
  if (check.difference === 0) {
    return (
      <StatusCard
        tone="amber"
        title="Cash and transfer don't match"
        message={`Cash ${formatKobo(check.cash.handedOver)} of ${formatKobo(check.cash.sold)} · Transfer ${formatKobo(check.transfer.received)} of ${formatKobo(check.transfer.sold)}. Check how each customer paid.`}
      />
    );
  }
  return check.status === "less" ? (
    <StatusCard
      tone="red"
      title={`${formatKobo(-check.difference)} less than your sales`}
      message={
        sent
          ? "The owner will see this."
          : "Count again. If it's still less, add a note for the owner."
      }
    />
  ) : (
    <StatusCard
      tone="amber"
      title={`${formatKobo(check.difference)} more than your sales`}
      message={
        sent
          ? "The owner will see this."
          : "Did you forget to record a sale? Add a note for the owner."
      }
    />
  );
}

export default function EndOfDayScreen() {
  const { data, sendHandover } = useShop();
  const { personId } = useSession();
  const now = useNow();
  const owner = data.shop.ownerName.split(" ")[0];

  const pending = notHandedOver(data, personId, now);
  const kept = keptSales(pending);
  const sold = soldByMethod(kept);
  const took = paymentsNotHandedOver(data, personId, now);
  const collected = collectedByMethod(took);
  const sent = handoversToday(data, personId, now);
  const lastSent = sent.at(-1);
  // What should be in hand: today's sales plus money collected for earlier Pay later sales.
  const expect = {
    cash: sold.cash + collected.cash,
    transfer: sold.transfer + collected.transfer,
    pos: sold.pos + collected.pos,
  };

  const [cash, setCash] = useState<Kobo | null>(null);
  const [transfer, setTransfer] = useState<Kobo | null>(
    expect.transfer === 0 ? 0 : null,
  );
  const [note, setNote] = useState("");
  // Blind count: the expected figures stay hidden until they tap Check my count.
  const [checked, setChecked] = useState(false);
  const [firstCount, setFirstCount] = useState<{
    cash: Kobo;
    transfer: Kobo;
  } | null>(null);

  const header = (
    <View className="flex-row items-baseline justify-between">
      <Text
        accessibilityRole="header"
        className="font-display text-title text-ink"
      >
        End of day
      </Text>
      <Text className="font-body-semibold text-small text-ink-muted">
        {formatDay(now)}
      </Text>
    </View>
  );

  // Nothing waiting to hand over: show what was sent, or "No sales today".
  if (kept.length === 0 && took.length === 0) {
    if (lastSent) {
      const summary = handoverSummary(data, lastSent);
      return (
        <SafeAreaView edges={["top"]} className="flex-1 bg-paper">
          <ScrollView contentContainerClassName="flex-grow gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
            <View
              className="items-center gap-2 pt-6"
              accessibilityLiveRegion="polite"
            >
              <View className="h-24 w-24 items-center justify-center rounded-full bg-green-tint">
                <Icon name="check-circle" size={48} color={colors.green.ink} />
              </View>
              <Text
                accessibilityRole="header"
                className="font-display text-title text-ink"
              >
                Handover sent
              </Text>
              <Text className="font-body-semibold text-body text-green-ink">
                Sent to {owner} at {formatTime(lastSent.at)}
              </Text>
            </View>
            <Card>
              <Row
                label="Sales"
                amount={sum(keptSales(summary.sales).map(saleTotalOf))}
              />
              <Row label="Cash handed over" amount={lastSent.cash} />
              <Row label="Transfers received" amount={lastSent.transfer} />
              {summary.sold.later ? (
                <Row
                  label="Pay later (customers owe)"
                  amount={summary.sold.later}
                />
              ) : null}
              {summary.collectedPayments.length ? (
                <Row
                  label="Paid by customers who owed"
                  amount={summary.collectedPayments.reduce(
                    (t, p) => t + p.amount,
                    0,
                  )}
                />
              ) : null}
              {summary.sold.pos ? (
                <Row
                  label="POS (straight to the shop's account)"
                  amount={summary.sold.pos}
                />
              ) : null}
            </Card>
            <MyDayStatus check={summary.mine} sent />
            {lastSent.decision !== "waiting" ? (
              <StatusCard
                tone={lastSent.decision === "accepted" ? "green" : "amber"}
                title={
                  lastSent.decision === "accepted"
                    ? `${owner} accepted it`
                    : `${owner} wants to talk about it`
                }
                message={lastSent.ownerNote}
              />
            ) : null}
            <View className="flex-1" />
            <Button
              label="Back to Today"
              onPress={() => router.navigate("/today")}
            />
            <Text className="text-center font-body text-small text-ink-muted">
              You can still record sales. Send end of day again before you go
              home.
            </Text>
          </ScrollView>
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView edges={["top"]} className="flex-1 bg-paper">
        <ScrollView contentContainerClassName="flex-grow gap-4 px-gutter pb-6 pt-3" keyboardShouldPersistTaps="handled">
          {header}
          <EmptyState
            icon="minus"
            title="No sales today"
            message={`Nothing to hand over. ${owner} does not need a message today.`}
          />
          <View className="flex-1" />
          <Button
            label="Back to Today"
            onPress={() => router.navigate("/today")}
          />
        </ScrollView>
      </SafeAreaView>
    );
  }

  const ready = cash !== null && transfer !== null;
  const check = ready ? checkMyDay(sold, { cash, transfer }, collected) : null;
  const checkCount = () => {
    if (cash === null || transfer === null) return;
    if (!firstCount) setFirstCount({ cash, transfer });
    setChecked(true);
  };
  const countAgain = () => {
    setChecked(false);
    setCash(null);
  };
  const send = () => {
    if (cash === null || transfer === null || !checked) return;
    sendHandover(personId, cash, transfer, note, firstCount ?? undefined);
    setCash(null);
    setNote("");
    setChecked(false);
    setFirstCount(null);
  };

  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-paper">
      <ScrollView
        contentContainerClassName="gap-3 px-gutter pb-6 pt-3"
        keyboardShouldPersistTaps="handled"
      >
        {header}
        {lastSent ? (
          <StatusCard
            tone="grey"
            icon="info"
            title={`You sent ${formatKobo(lastSent.cash + lastSent.transfer)} at ${formatTime(lastSent.at)}`}
            message="This covers only the sales you made after that."
          />
        ) : null}

        {kept.length ? (
          <Card title="What you sold">
            {itemsSold(data, kept).map((row) =>
              checked ? (
                <Row
                  key={row.itemId}
                  label={`${row.title} ×${row.qty}`}
                  amount={row.value}
                />
              ) : (
                <Text
                  key={row.itemId}
                  className="font-body text-body text-ink-muted"
                >
                  {row.title} ×{row.qty}
                </Text>
              ),
            )}
            {checked ? (
              <>
                <View className="border-t border-paper-line pt-2">
                  <Row
                    label="Total sales"
                    amount={sum(kept.map(saleTotalOf))}
                    bold
                  />
                </View>
                {sold.later ? (
                  <Row
                    label="Of that, Pay later (customers owe, not handed over)"
                    amount={sold.later}
                  />
                ) : null}
              </>
            ) : null}
          </Card>
        ) : null}

        {took.length ? (
          <Card title="Money collected for earlier sales">
            {took.map((p) =>
              checked ? (
                <Row
                  key={p.id}
                  label={`${customerName(data, p.customerId)} · ${methodLabel(p.method)}`}
                  amount={p.amount}
                />
              ) : (
                <Text key={p.id} className="font-body text-body text-ink-muted">
                  {customerName(data, p.customerId)} · {methodLabel(p.method)}
                </Text>
              ),
            )}
            <Text className="font-body text-small text-ink-muted">
              Hand this over too. It is not a new sale.
            </Text>
          </Card>
        ) : null}

        {checked && cash !== null && transfer !== null ? (
          <Card title="You counted">
            <Row label="Cash" amount={cash} />
            <Row label="Transfers" amount={transfer} />
            <Button
              label="Count again"
              variant="link"
              icon="edit"
              onPress={countAgain}
            />
          </Card>
        ) : (
          <>
            <NairaInput
              label="Cash in your hand"
              helper="Count the notes and coins before you check"
              value={cash}
              onChange={setCash}
              placeholder="0"
              size="lg"
            />
            <NairaInput
              label="Transfers received"
              helper={
                expect.transfer
                  ? "Check they reached the shop's account"
                  : "No transfers today"
              }
              value={transfer}
              onChange={setTransfer}
              placeholder="0"
              size="lg"
            />
            <Button
              label="Check my count"
              icon="check-circle"
              disabled={!ready}
              onPress={checkCount}
            />
            <Text className="text-center font-body text-small text-ink-muted">
              {ready
                ? "The app shows what your sales say after you check."
                : "Type what you counted. The app shows what your sales say after that."}
            </Text>
          </>
        )}

        {checked ? (
          <>
            <Card
              title={
                took.length
                  ? "From your sales and collections"
                  : "From your sales"
              }
            >
              <View className="flex-row justify-between">
                {(["cash", "transfer", "pos"] as const).map((m) => (
                  <View key={m} className="gap-0.5">
                    <Text className="font-body text-small text-ink-muted">
                      {m === "pos" ? "POS" : m === "cash" ? "Cash" : "Transfer"}
                    </Text>
                    <NairaText amount={expect[m]} size="label" />
                  </View>
                ))}
              </View>
              {expect.pos ? (
                <Text className="font-body text-small text-ink-muted">
                  {
                    "POS goes straight to the shop's account, so you don't hand it over."
                  }
                </Text>
              ) : null}
            </Card>

            {check ? <MyDayStatus check={check} /> : null}

            <TextField
              label="Note for the owner (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="For example: a customer will pay tomorrow"
              multiline
            />

            <Button
              label={`Send to ${owner}`}
              icon="check-circle"
              onPress={send}
            />
            <Text className="text-center font-body text-small text-ink-muted">
              {firstCount &&
              (firstCount.cash !== cash || firstCount.transfer !== transfer)
                ? `${owner} will see your first count too. After you send, you can't fix these sales.`
                : `${owner} will check it against the records. After you send, you can't fix these sales.`}
            </Text>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
