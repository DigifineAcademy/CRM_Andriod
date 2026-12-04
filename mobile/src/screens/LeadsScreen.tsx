import React, { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { Card, Chips, Empty, ErrorBox, Loading, StageBadge, TempBadge } from "../components/ui";
import { SOURCE_LABEL, SUBSTATUS_LABEL, when } from "../lib/format";
import { colors, space } from "../theme";

const FILTERS = [
  { value: "open", label: "Open" }, { value: "hot", label: "Hot" }, { value: "NEW", label: "New" },
  { value: "VISIT_SCHEDULED", label: "Visit booked" }, { value: "DEMO_SCHEDULED", label: "Demo booked" },
  { value: "DEMO_COMPLETED", label: "Demo done" }, { value: "nonext", label: "No next step" },
  { value: "ENROLLED", label: "Enrolled" }, { value: "LOST", label: "Lost" },
] as const;
type F = (typeof FILTERS)[number]["value"];

export default function LeadsScreen() {
  const nav = useNavigation<any>();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<F>("open");
  const [items, setItems] = useState<any[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const p = new URLSearchParams({ pageSize: "50" });
    if (q.trim()) p.set("q", q.trim());
    if (filter === "open") p.set("open", "1");
    else if (filter === "hot") { p.set("open", "1"); p.set("temperature", "HOT"); }
    else if (filter === "nonext") p.set("noNextAction", "1");
    else p.set("stage", filter);
    try { setError(null); const r = await api.get(`/enquiries?${p}`); setItems(r.items); setTotal(r.total); }
    catch (e: any) { setError(e.message); }
  }, [q, filter]);

  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <View style={{ padding: space(4), paddingBottom: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12 }}>
          <Ionicons name="search" size={18} color={colors.textSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search name, phone or email" placeholderTextColor={colors.textSecondary}
            style={{ flex: 1, paddingVertical: 12, paddingHorizontal: 8, fontSize: 16, color: colors.text }} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: space(3) }}>
          <Chips value={filter} onChange={setFilter} options={FILTERS as any} />
        </ScrollView>
        <ErrorBox message={error} />
      </View>
      {!items ? <Loading /> : (
        <FlatList
          data={items} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: space(4), paddingTop: 0 }}
          ListHeaderComponent={<Text style={{ color: colors.textSecondary, marginBottom: 8 }}>{total} lead{total === 1 ? "" : "s"}</Text>}
          ListEmptyComponent={<Empty text="No leads match" />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          renderItem={({ item: e }) => (
            <Card onPress={() => nav.navigate("Lead", { id: e.id })}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{e.contact.name}</Text>
                <TempBadge t={e.temperature} />
              </View>
              <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
                {e.course?.name ?? "Course not set"} · {SOURCE_LABEL[e.source] ?? e.source}{e.owner ? ` · ${e.owner.name}` : ""}
              </Text>
              <View style={{ flexDirection: "row", gap: 8, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
                <StageBadge stage={e.stage} />
                {e.subStatus ? <Text style={{ color: colors.warning, fontSize: 13 }}>{SUBSTATUS_LABEL[e.subStatus]}</Text> : null}
                <Text style={{ color: e.nextActionAt ? colors.textSecondary : colors.danger, fontSize: 13 }}>
                  {e.nextActionAt ? `Next: ${when(e.nextActionAt)}` : ["ENROLLED", "LOST"].includes(e.stage) ? "" : "No next step"}
                </Text>
              </View>
            </Card>
          )}
        />
      )}
    </View>
  );
}
