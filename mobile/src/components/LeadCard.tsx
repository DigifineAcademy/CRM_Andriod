import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, StageBadge, TempBadge } from "./ui";
import { SOURCE_LABEL, SUBSTATUS_LABEL, when } from "../lib/format";
import { colors } from "../theme";

/** When the lead came in, e.g. "16 Dec 2026, 2:03 pm" (India time). */
const cameIn = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true });

export function LeadCard({ e, onPress, selected }: { e: any; onPress: () => void; selected?: boolean }) {
  return (
    <Card onPress={onPress} style={selected ? { borderColor: colors.navy, borderWidth: 2 } : undefined}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        {selected !== undefined ? <Ionicons name={selected ? "checkbox" : "square-outline"} size={22} color={selected ? colors.navy : colors.textSecondary} style={{ marginRight: 8 }} /> : null}
        <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{e.contact.name}</Text>
        <TempBadge t={e.temperature} />
      </View>
      <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
        {e.course?.name ?? "Course not set"} · {SOURCE_LABEL[e.source] ?? e.source} · {e.owner ? e.owner.name : "Unassigned"}
      </Text>
      {e.createdAt ? <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 2 }}>Came in {cameIn(e.createdAt)}</Text> : null}
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
        <StageBadge stage={e.stage} />
        {e.subStatus ? <Text style={{ color: colors.warning, fontSize: 13 }}>{SUBSTATUS_LABEL[e.subStatus]}</Text> : null}
        <Text style={{ color: e.nextActionAt ? colors.textSecondary : colors.danger, fontSize: 13 }}>
          {e.nextActionAt ? `Next: ${when(e.nextActionAt)}` : ["ENROLLED", "LOST"].includes(e.stage) ? "" : "No next step"}
        </Text>
      </View>
    </Card>
  );
}
