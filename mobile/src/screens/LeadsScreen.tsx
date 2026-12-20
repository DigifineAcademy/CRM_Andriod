import React, { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import * as Store from "../lib/storage";
import { can, isFounder, useSession } from "../lib/session";
import { Alert } from "../lib/dialog";
import { Button, Chips, Empty, ErrorBox, Loading, Select } from "../components/ui";
import { LeadCard } from "../components/LeadCard";
import { colors, space } from "../theme";

const FILTERS = [
  { value: "open", label: "Open" }, { value: "unassigned", label: "Unassigned" }, { value: "hot", label: "Hot" }, { value: "NEW", label: "New" },
  { value: "VISIT_SCHEDULED", label: "Visit booked" }, { value: "DEMO_SCHEDULED", label: "Demo booked" },
  { value: "DEMO_COMPLETED", label: "Demo done" }, { value: "nonext", label: "No next step" },
  { value: "ENROLLED", label: "Enrolled" }, { value: "LOST", label: "Lost" },
] as const;
type F = (typeof FILTERS)[number]["value"];
const SORTS = [
  { value: "newest", label: "Newest" }, { value: "oldest", label: "Oldest" },
  { value: "next", label: "Next follow-up" }, { value: "hot", label: "Hottest" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

export default function LeadsScreen() {
  const nav = useNavigation<any>();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<F>("open");
  const { me } = useSession();
  const sortKey = `leadsSort:${me?.id ?? ""}`;
  const [sort, setSortState] = useState<Sort | null>(null);
  // each person's choice is remembered on this device
  useEffect(() => { Store.getItemAsync(sortKey).then((v) => setSortState(SORTS.some((x) => x.value === v) ? (v as Sort) : "newest")).catch(() => setSortState("newest")); }, [sortKey]);
  const setSort = (v: Sort) => { setSortState(v); void Store.setItemAsync(sortKey, v).catch(() => {}); };
  const [items, setItems] = useState<any[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { meta } = useSession();
  // bulk reassign: pick leads, then a person
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const reassign = async (ownerId: string) => {
    setBusy(true);
    try {
      const r = await api.post("/enquiries/bulk-assign", { enquiryIds: [...picked], ownerId });
      Alert.alert("Reassigned", `${r.moved} lead${r.moved === 1 ? "" : "s"} moved to ${meta?.team.find((u) => u.id === ownerId)?.name ?? "them"}.`);
      setPicked(new Set()); setSelecting(false); await load();
    } catch (e: any) { Alert.alert("Not reassigned", e.message); } finally { setBusy(false); }
  };

  // founder only: delete the picked leads (test or wrong data); they can be brought back from More → Deleted leads
  const remove = () => Alert.alert(`Delete ${picked.size} lead${picked.size === 1 ? "" : "s"}?`,
    "They will be removed from every list, report and count. You can bring them back from More → Deleted leads.", [
      { text: "Keep", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        setBusy(true);
        try {
          const r = await api.post("/enquiries/delete", { enquiryIds: [...picked] });
          Alert.alert("Deleted", `${r.deleted} lead${r.deleted === 1 ? "" : "s"} deleted.`);
          setPicked(new Set()); setSelecting(false); await load();
        } catch (e: any) { Alert.alert("Not deleted", e.message); } finally { setBusy(false); }
      } },
    ]);

  const load = useCallback(async () => {
    if (!sort) return;
    const p = new URLSearchParams({ pageSize: "50", sort });
    if (q.trim()) p.set("q", q.trim());
    if (filter === "open") p.set("open", "1");
    else if (filter === "hot") { p.set("open", "1"); p.set("temperature", "HOT"); }
    else if (filter === "nonext") p.set("noNextAction", "1");
    else if (filter === "unassigned") { p.set("open", "1"); p.set("unassigned", "1"); }
    else p.set("stage", filter);
    try { setError(null); const r = await api.get(`/enquiries?${p}`); setItems(r.items); setTotal(r.total); }
    catch (e: any) { setError(e.message); }
  }, [q, filter, sort]);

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
          <Chips value={filter} onChange={setFilter} options={(can(me, "canAssignLeads") ? FILTERS : FILTERS.filter((f) => f.value !== "unassigned")) as any} />
        </ScrollView>
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: space(2) }}>
          <Text style={{ color: colors.textSecondary, marginRight: 8 }}>Sort</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chips value={sort} onChange={setSort} options={SORTS as any} />
          </ScrollView>
        </View>
        <ErrorBox message={error} />
      </View>
      {!items ? <Loading /> : (
        <FlatList
          data={items} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: space(4), paddingTop: 0 }}
          ListHeaderComponent={
            <View style={{ marginBottom: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                <Text style={{ color: colors.textSecondary }}>{selecting ? `${picked.size} selected` : `${total} lead${total === 1 ? "" : "s"}`}</Text>
                {can(me, "canAssignLeads") ? (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {selecting && items.length ? <Button compact kind="ghost" title={picked.size === items.length ? "Clear" : "Select all shown"} onPress={() => setPicked(picked.size === items.length ? new Set() : new Set(items.map((i) => i.id)))} /> : null}
                    <Button compact kind="secondary" title={selecting ? "Done" : filter === "unassigned" ? "Select to assign" : "Select to reassign"} onPress={() => { setSelecting(!selecting); setPicked(new Set()); }} />
                  </View>
                ) : null}
              </View>
              {selecting && picked.size && meta ? (
                <View style={{ marginTop: space(2) }}>
                  <Select label={busy ? "Moving…" : `Give ${picked.size} lead${picked.size === 1 ? "" : "s"} to`} value={null} placeholder="Pick a person" onChange={reassign}
                    options={meta.team.map((u) => ({ value: u.id, label: u.name }))} />
                  {isFounder(me) ? <Button compact kind="danger" icon="trash-outline" title={`Delete ${picked.size} selected`} disabled={busy} onPress={remove} style={{ alignSelf: "flex-start" }} /> : null}
                </View>
              ) : null}
            </View>
          }
          ListEmptyComponent={<Empty text="No leads match" />}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
          renderItem={({ item: e }) => <LeadCard e={e} selected={selecting ? picked.has(e.id) : undefined} onPress={() => (selecting ? toggle(e.id) : nav.navigate("Lead", { id: e.id }))} />}
        />
      )}
    </View>
  );
}
