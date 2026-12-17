import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Alert } from "../lib/dialog";
import { Button, Chips, DateField, ErrorBox, Loading, ymd } from "../components/ui";
import { CourseMulti } from "./VisitorForms";
import { colors, space } from "../theme";

const lbl = { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary, marginBottom: 6 };

/** Someone left early (or is away): move their leads to one person, or split them equally among several. */
export default function MoveLeadsScreen() {
  const nav = useNavigation<any>();
  const { meta } = useSession();
  const { fromUserId, name } = useRoute<any>().params;
  const first = String(name).split(/[\s(]/)[0];
  const [scope, setScope] = useState<string>("open");
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [count, setCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = () => ({ fromUserId, scope, courseIds, from: from ? ymd(from) : null, to: to ? ymd(to) : null });

  useEffect(() => { nav.setOptions({ title: `Move ${first}'s leads` }); }, [nav, first]);
  useEffect(() => {
    setCount(null);
    const t = setTimeout(() => api.post("/enquiries/move-owner", { ...body(), preview: true }).then((r) => setCount(r.count)).catch((e) => setError(e.message)), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, courseIds, from, to]);

  const go = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post("/enquiries/move-owner", { ...body(), toUserIds: people });
      const names = r.to.map((t: any) => `${meta?.team.find((u) => u.id === t.userId)?.name ?? ""} ${t.count}`).join(", ");
      Alert.alert("Leads moved", `${r.moved} lead${r.moved === 1 ? "" : "s"} moved: ${names}. Each person has been notified.`);
      nav.goBack();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (!meta) return <Loading />;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16), maxWidth: 640, width: "100%", alignSelf: "center" }}>
      <ErrorBox message={error} />
      <Text style={lbl}>Which of {first}'s leads</Text>
      <Chips value={scope} onChange={setScope} options={[{ value: "open", label: "Open leads" }, { value: "all", label: "All, including enrolled and lost" }]} />
      <CourseMulti courses={meta.courses} value={courseIds} onChange={setCourseIds} label="Only these courses (none ticked = every course)" />
      <Text style={lbl}>Only leads that came in between (optional)</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><DateField label="" value={from} onChange={setFrom} placeholder="From" /></View>
        <View style={{ flex: 1 }}><DateField label="" value={to} onChange={setTo} placeholder="To" /></View>
      </View>
      <Text style={lbl}>Give them to (pick more than one to split equally)</Text>
      {meta.team.filter((u) => u.id !== fromUserId).map((u) => {
        const on = people.includes(u.id);
        return (
          <Pressable key={u.id} onPress={() => setPeople(on ? people.filter((x) => x !== u.id) : [...people, u.id])} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 7 }}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
            <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? colors.navy : colors.textSecondary} />
            <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text }}>{u.name}</Text>
          </Pressable>
        );
      })}
      <Text style={{ color: colors.text, fontSize: 16, marginVertical: space(3) }}>
        {count == null ? "Counting…" : `${count} lead${count === 1 ? "" : "s"}${people.length > 1 && count ? `, about ${Math.ceil(count / people.length)} each` : ""}.`}
      </Text>
      <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: space(3) }}>
        The new owners get the leads, their open follow-ups and a notification. The leads come off {first}'s call lists.
      </Text>
      <Button title="Move leads" icon="swap-horizontal" loading={busy} disabled={!people.length || !count} onPress={go} />
    </ScrollView>
  );
}
