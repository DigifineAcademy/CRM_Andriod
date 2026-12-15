import React, { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { api } from "../lib/api";
import { Chips, Empty, ErrorBox, Loading, Select } from "../components/ui";
import { colors, space } from "../theme";

const GROUPS = [
  { value: "all", label: "Everything" }, { value: "signin", label: "Sign-ins" },
  { value: "leads", label: "Leads" }, { value: "admin", label: "Access and data" },
];
const tz = { timeZone: "Asia/Kolkata" } as const;
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { ...tz, weekday: "short", day: "numeric", month: "short", year: "numeric" });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { ...tz, hour: "2-digit", minute: "2-digit", hour12: true });
const ALERT = new Set(["sign_in_failed", "sign_in_code_wrong", "sign_in_code_locked", "signed_out_idle"]);

/** User history: what each person did in the app, newest first. Read-only. */
export default function HistoryScreen() {
  const nav = useNavigation<any>();
  const [person, setPerson] = useState<string>("all");
  const [group, setGroup] = useState<string>("all");
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [items, setItems] = useState<any[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = useCallback((before?: string | null) => {
    const p = new URLSearchParams({ limit: "50" });
    if (person !== "all") p.set("userId", person);
    if (group !== "all") p.set("group", group);
    if (before) p.set("before", before);
    return `/history?${p}`;
  }, [person, group]);

  const load = useCallback(async () => {
    try {
      setError(null);
      const r = await api.get(query());
      setItems(r.items); setNext(r.next); setPeople(r.people);
    } catch (e: any) { setError(e.message); setItems([]); }
  }, [query]);
  useEffect(() => { setItems(null); void load(); }, [load]);

  const more = async () => {
    if (!next || busy) return;
    setBusy(true);
    try { const r = await api.get(query(next)); setItems((x) => [...(x ?? []), ...r.items]); setNext(r.next); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ padding: space(4), paddingBottom: 0 }}>
        <Select label="Person" value={person} onChange={setPerson}
          options={[{ value: "all", label: "Everyone I can see" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
        <Chips value={group} onChange={setGroup} options={GROUPS} />
        <ErrorBox message={error} />
      </View>
      {!items ? <Loading /> : (
        <FlatList
          data={items} keyExtractor={(i) => i.id}
          contentContainerStyle={{ padding: space(4), paddingTop: space(2) }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}
          ListEmptyComponent={<Empty text="Nothing recorded yet" />}
          onEndReached={more} onEndReachedThreshold={0.4}
          ListFooterComponent={busy ? <Loading /> : undefined}
          renderItem={({ item, index }) => {
            const newDay = index === 0 || dayOf(items[index - 1].at) !== dayOf(item.at);
            return (
              <View>
                {newDay ? <Text style={{ color: colors.textSecondary, fontWeight: "700", marginTop: space(3), marginBottom: 6 }}>{dayOf(item.at)}</Text> : null}
                <Pressable disabled={!item.enquiryId} onPress={() => nav.navigate("Lead", { id: item.enquiryId })}
                  style={{ backgroundColor: colors.bg, borderRadius: 10, padding: space(3), marginBottom: 6, borderLeftWidth: 3, borderLeftColor: ALERT.has(item.action) ? colors.danger : colors.border }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{item.person}</Text>
                    <Text style={{ color: colors.textSecondary }}>{timeOf(item.at)}</Text>
                  </View>
                  <Text style={{ color: colors.text }}>{item.label}{item.about ? `: ${item.about}` : ""}</Text>
                  {item.summary && item.summary !== item.label ? <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{item.summary}</Text> : null}
                  {item.device || item.ip ? <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}>{[item.device, item.ip].filter(Boolean).join(" · ")}</Text> : null}
                </Pressable>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
