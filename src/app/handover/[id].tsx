/**
 * Screens 23 / 23b — the owner checks one handover: what the sales should have brought in at your prices,
 * the price changes staff explained, what was recorded, what was handed over, and what is unaccounted for.
 * Accept records it as it is; Flag it keeps it open. "Which product?" comes with the closing stock count.
 */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { SaleRow } from "@/components/shop/SaleRow";
import {
  Button,
  Card,
  EmptyState,
  NairaText,
  ScreenHeader,
  StatusCard,
  TextField,
  useToast,
} from "@/components/ui";
import { findHandover, handoverSummary, personName } from "@/data/selectors";
import { useNow, useShop } from "@/data/store";
import type { Kobo } from "@/domain";
import { formatKobo } from "@/lib/naira";
import { formatDay, formatTime } from "@/lib/time";

function Row({
  label,
  amount,
  tone = "ink",
  bold,
}: {
  label: string;
  amount: Kobo;
  tone?: "ink" | "red" | "green";
  bold?: boolean;
}) {
  return (
    <View className="min-h-8 flex-row items-center justify-between gap-3">
      <Text
        className={`flex-1 font-body text-body ${bold ? "font-label text-ink" : "text-ink-muted"}`}
      >
        {label}
      </Text>
      <NairaText amount={amount} size="label" tone={tone} />
    </View>
  );
}

export default function HandoverScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, decideHandover } = useShop();
  const now = useNow();
  const toast = useToast();
  const handover = findHandover(data, id);
  const [note, setNote] = useState(handover?.ownerNote ?? "");

  if (!handover) {
    return (
      <SafeAreaView className="flex-1 bg-paper px-gutter pt-3">
        <ScreenHeader title="Handover" back />
        <EmptyState icon="staff" title="Handover not found" />
      </SafeAreaView>
    );
  }

  const s = handoverSummary(data, handover);
  const { check } = s;
  const name = personName(data, handover.staffId);
  // Expected in hand includes money collected for earlier Pay later sales.
  const cashShort = Math.max(s.mine.cash.sold - handover.cash, 0);
  const transferShort = Math.max(s.mine.transfer.sold - handover.transfer, 0);

  const decide = (decision: "accepted" | "flagged") => {
    decideHandover(handover.id, decision, note);
    toast.show(
      decision === "accepted" ? "Handover accepted" : "Flagged. It stays open.",
    );
    router.back();
  };

  return (
    <SafeAreaView className="flex-1 bg-paper">
      <ScrollView
        contentContainerClassName="gap-3 px-gutter pb-6 pt-3"
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader title="Handover" back aside={formatDay(handover.at)} />
        <View className="flex-row items-center gap-2">
          <View className="h-9 w-9 items-center justify-center rounded-full bg-amber-tint">
            <Text className="font-label text-label text-amber-ink">
              {name[0]}
            </Text>
          </View>
          <Text className="flex-1 font-label text-label text-ink">
            {`${name}'s handover · sent ${formatTime(handover.at)}`}
          </Text>
        </View>

        <Card>
          <Row label="Expected at your prices" amount={check.expected} />
          {check.priceChanges !== 0 ? (
            <Row
              label={`${s.priceChangeCount} price ${s.priceChangeCount === 1 ? "change" : "changes"} · ${check.priceChanges > 0 ? "less" : "more"} than your prices`}
              amount={Math.abs(check.priceChanges)}
            />
          ) : null}
          <Row label="Recorded in the app" amount={check.recorded} />
          {check.payLater ? (
            <Row
              label="Pay later · customers owe, not expected today"
              amount={check.payLater}
            />
          ) : null}
          {check.collected ? (
            <Row
              label="Collected for earlier Pay later sales"
              amount={check.collected}
            />
          ) : null}
          <View className="border-t border-paper-line pt-2">
            <Row label="Cash handed over" amount={handover.cash} />
            <Row label="Transfers received" amount={handover.transfer} />
            {s.sold.pos ? (
              <Row label="POS (straight to your account)" amount={s.sold.pos} />
            ) : null}
            {handover.firstCount ? (
              <Text className="font-body text-small text-amber-ink">
                {name} counted again. First count: cash{" "}
                {formatKobo(handover.firstCount.cash)}, transfers{" "}
                {formatKobo(handover.firstCount.transfer)}.
              </Text>
            ) : null}
          </View>
          <View className="border-t border-paper-line pt-2">
            <Row
              label="Unaccounted for"
              amount={check.moneyMissing}
              tone={check.moneyMissing ? "red" : "green"}
              bold
            />
          </View>
        </Card>

        {check.status === "money-missing" ? (
          <StatusCard
            tone="red"
            title={`${formatKobo(check.moneyMissing)} is missing`}
            message={[
              cashShort
                ? `Cash: ${formatKobo(handover.cash)} handed over of ${formatKobo(s.mine.cash.sold)} expected.`
                : "",
              transferShort
                ? `Transfers: ${formatKobo(handover.transfer)} received of ${formatKobo(s.mine.transfer.sold)} expected.`
                : "",
            ]
              .filter(Boolean)
              .join(" ")}
          />
        ) : check.status === "over" ? (
          <StatusCard
            tone="amber"
            title={`${formatKobo(check.over)} more than the sales`}
            message="A sale may not have been recorded."
          />
        ) : check.status === "no-sales" ? (
          <StatusCard
            tone="grey"
            title="No sales"
            message="Nothing to hand over."
          />
        ) : (
          <StatusCard
            tone="green"
            title="Everything matched. Nothing is missing."
          />
        )}
        {s.editedCount ? (
          <StatusCard
            tone="amber"
            icon="edit"
            title={`${s.editedCount} ${s.editedCount === 1 ? "sale was" : "sales were"} fixed after recording`}
            message="Tap a sale below to see what changed."
          />
        ) : null}

        {handover.note ? (
          <Card title={`${name}'s note`}>
            <Text className="font-body text-body text-ink">
              {handover.note}
            </Text>
          </Card>
        ) : null}

        <Card title="Sales in this handover" aside={`${s.sales.length}`}>
          <View className="-mx-card -mb-card overflow-hidden">
            {s.sales.map((sale, i) => (
              <SaleRow
                key={sale.id}
                data={data}
                sale={sale}
                now={now}
                first={i === 0}
                showStaff={false}
              />
            ))}
          </View>
        </Card>

        {handover.decision === "waiting" ? (
          <>
            <TextField
              label="Your note (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="Only you see this"
              multiline
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <Button label="Accept" onPress={() => decide("accepted")} />
              </View>
              <View className="flex-1">
                <Button
                  label="Flag it"
                  variant="danger-secondary"
                  onPress={() => decide("flagged")}
                />
              </View>
            </View>
            <Text className="text-center font-body text-small text-ink-muted">
              Accepting records what is missing. Flagging keeps it open so you
              can talk to {name}.
            </Text>
          </>
        ) : (
          <StatusCard
            tone={handover.decision === "accepted" ? "green" : "amber"}
            title={
              handover.decision === "accepted"
                ? "You accepted this handover"
                : "You flagged this handover"
            }
            message={handover.ownerNote}
          />
        )}
        {handover.decision === "flagged" ? (
          <Button
            label="Accept now"
            variant="secondary"
            onPress={() => decide("accepted")}
          />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
