import React, { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Chips, DateField, ymd } from "./ui";
import { colors } from "../theme";

export type Range = { query: string; label: string };

const PRESETS = [
  { value: "1", label: "Today" }, { value: "7", label: "7 days" }, { value: "30", label: "30 days" },
  { value: "90", label: "90 days" }, { value: "custom", label: "Custom" },
];

/** Date range chips with a custom from/to option. Calls onChange with an API query string. */
export function RangePicker({ initial = "30", onChange }: { initial?: string; onChange: (r: Range) => void }) {
  const [mode, setMode] = useState(initial);
  const today = new Date();
  const [from, setFrom] = useState<Date>(new Date(today.getFullYear(), today.getMonth(), 1));
  const [to, setTo] = useState<Date>(today);

  useEffect(() => {
    if (mode === "custom") {
      const a = from <= to ? from : to, b = from <= to ? to : from;
      const fmt = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
      onChange({ query: `from=${ymd(a)}&to=${ymd(b)}`, label: `${fmt(a)} – ${fmt(b)}` });
    } else {
      onChange({ query: `days=${mode}`, label: PRESETS.find((p) => p.value === mode)!.label });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, from, to]);

  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Chips value={mode} onChange={setMode} options={PRESETS} />
      </ScrollView>
      {mode === "custom" && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}><DateField label="From" value={from} onChange={setFrom} /></View>
          <View style={{ flex: 1 }}><DateField label="To" value={to} onChange={setTo} /></View>
        </View>
      )}
      {mode === "custom" && from > to ? <Text style={{ color: colors.warning, marginBottom: 8 }}>Dates swapped: showing earlier to later.</Text> : null}
    </View>
  );
}
