import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { seesOthers, useSession } from "../lib/session";
import { startCall } from "../lib/actions";
import { Button, Card, Chips, Empty, ErrorBox, Loading, SectionTitle } from "../components/ui";
import { colors, space } from "../theme";

const time = (d: string) => new Date(d).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
const ago = (d: string) => { const n = Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000); return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; };
const greeting = () => { const h = Number(new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", hour12: false })); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

/** "My day" on the Today screen. */
export function MyDayCard() {
  const nav = useNavigation<any>();
  const [d, setD] = useState<any>(null);
  useFocusEffect(useCallback(() => { api.get("/my-day").then(setD).catch(() => {}); }, []));
  if (!d) return null;
  const c = d.counts;
  return (
    <Card onPress={() => nav.navigate("MyDay")} style={{ backgroundColor: colors.navy, borderColor: colors.navy }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Ionicons name="sunny-outline" size={22} color="#fff" />
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 17, marginLeft: 8, flex: 1 }}>My day</Text>
        <Ionicons name="chevron-forward" size={18} color="#fff" />
      </View>
      <Text style={{ color: "#fff", marginTop: 6 }}>
        {[c.callList ? `${c.callList} to call` : "", c.followUpsToday ? `${c.followUpsToday} follow-ups` : "", c.demosToday ? `${c.demosToday} demos` : "", c.visitsToday ? `${c.visitsToday} visits` : "", c.emisDueToday ? `${c.emisDueToday} EMIs due` : ""].filter(Boolean).join(" · ") || "Nothing booked yet today"}
      </Text>
      {c.missing ? <Text style={{ color: "#FFD9A0", fontWeight: "700", marginTop: 4 }}>{c.missing} thing{c.missing === 1 ? "" : "s"} you're missing</Text> : <Text style={{ color: "#C8F0DA", marginTop: 4 }}>Nothing slipping. Well done.</Text>}
    </Card>
  );
}

/** The briefing: counts, what is slipping, and an order to call in. Managers can open anyone in their team. */
export default function MyDayScreen() {
  const nav = useNavigation<any>();
  const { me } = useSession();
  const params = useRoute<any>().params ?? {};
  const [view, setView] = useState<string>(params.userId ? "person" : "me");
  const [d, setD] = useState<any>(null);
  const [team, setTeam] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setError(null);
      if (view === "team") setTeam(await api.get("/my-day/team"));
      else setD(await api.get(`/my-day${view === "person" && params.userId ? `?userId=${params.userId}` : ""}`));
    } catch (e: any) { setError(e.message); }
  }, [view, params.userId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const logCall = (id: string) => nav.navigate("LogCall", { id });

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      {seesOthers(me) && !params.userId ? <Chips value={view} onChange={setView} options={[{ value: "me", label: "My day" }, { value: "team", label: "My team" }]} /> : null}
      <ErrorBox message={error} />
      {view === "team" ? (
        !team ? <Loading /> : team.people.length ? team.people.map((p: any) => (
          <Card key={p.userId} onPress={() => nav.push("MyDay", { userId: p.userId })}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{p.name}</Text>
              <Text style={{ fontWeight: "800", color: p.missing ? colors.warning : colors.success }}>{p.missing ? `${p.missing} missing` : "On track"}</Text>
            </View>
            <Text style={{ color: colors.textSecondary }}>{p.callList} to call · {p.followUpsToday} follow-ups · {p.demosToday} demos · {p.visitsToday} visits</Text>
            {p.missing ? (
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                {[p.byKind.overdue && `${p.byKind.overdue} overdue calls`, p.byKind.demos && `${p.byKind.demos} demos not confirmed`, p.byKind.hot && `${p.byKind.hot} hot not called`, p.byKind.noshows && `${p.byKind.noshows} no-shows`, p.byKind.nonext && `${p.byKind.nonext} no next step`].filter(Boolean).join(" · ")}
              </Text>
            ) : null}
          </Card>
        )) : <Empty text="Nobody in your team yet" />
      ) : !d ? <Loading /> : (
        <>
          <Text style={{ fontSize: 22, fontWeight: "800", color: colors.navy }}>{d.userId === me?.id ? `${greeting()}, ${me?.name.split(/[\s(]/)[0]}` : `${d.person}'s day`}</Text>
          <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: space(2) }}>
            {[["To call", d.counts.callList, () => d.userId === me?.id && nav.navigate("CallQueue")], ["Follow-ups", d.counts.followUpsToday], ["Demos", d.counts.demosToday], ["Visits", d.counts.visitsToday], ["EMIs due", d.counts.emisDueToday, () => nav.navigate("Collections")]].map(([k, v, go]: any) => (
              <Pressable key={k} onPress={go ? () => go() : undefined} style={{ flexBasis: "30%", flexGrow: 1, backgroundColor: colors.bg, borderRadius: 10, padding: space(3), borderWidth: 1, borderColor: colors.border }}>
                <Text style={{ fontSize: 22, fontWeight: "800", color: colors.navy }}>{v}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{k}</Text>
              </Pressable>
            ))}
          </View>

          {d.today.length ? (
            <>
              <SectionTitle>Booked today</SectionTitle>
              {d.today.map((x: any) => (
                <Card key={`${x.id}${x.at}`} onPress={() => nav.navigate("Lead", { id: x.id })}>
                  <Text style={{ fontWeight: "700", color: colors.text }}>{time(x.at)} · {x.detail}: {x.name}</Text>
                  <Text style={{ color: colors.textSecondary }}>{x.course ?? "Course not set"}</Text>
                </Card>
              ))}
            </>
          ) : null}

          <SectionTitle>{d.counts.missing ? `You're missing (${d.counts.missing})` : "You're missing"}</SectionTitle>
          {d.counts.missing ? d.missing.filter((m: any) => m.count).map((m: any) => (
            <Card key={m.key} style={{ borderLeftWidth: 4, borderLeftColor: m.key === "overdue" || m.key === "hot" ? colors.danger : colors.warning }}>
              <Pressable onPress={() => setOpen(open === m.key ? null : m.key)} style={{ flexDirection: "row", alignItems: "center" }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "700", color: colors.text }}>{m.count} {m.label.toLowerCase()}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{m.hint}</Text>
                </View>
                <Ionicons name={open === m.key ? "chevron-up" : "chevron-down"} size={18} color={colors.textSecondary} />
              </Pressable>
              {open === m.key ? m.items.map((x: any) => (
                <Pressable key={x.id} onPress={() => nav.navigate("Lead", { id: x.id })} style={{ paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 6 }}>
                  <Text style={{ color: colors.text, fontWeight: "600" }}>{x.name}</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                    {x.course ?? "Course not set"} · {m.key === "overdue" ? `${x.detail}, due ${day(x.at)} ${time(x.at)}` : m.key === "demos" ? `Demo ${day(x.at)} ${time(x.at)}` : m.key === "noshows" ? `${x.detail} on ${day(x.at)}` : m.key === "hot" ? (x.at ? `Last spoke ${ago(x.at)}` : "Never reached") : `Came in ${ago(x.at)}`}
                  </Text>
                </Pressable>
              )) : null}
              {open === m.key && m.count > m.items.length ? <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>Showing {m.items.length} of {m.count}.</Text> : null}
            </Card>
          )) : <Empty text="Nothing slipping. Well done." />}

          <SectionTitle>Suggested calling order</SectionTitle>
          {d.callingOrder.length ? (
            <Card>
              <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 4 }}>Promised calls first, then demos to confirm, today's calls by time, hot leads, no-shows, your call list and leads without a next step.</Text>
              {d.callingOrder.map((x: any) => (
                <View key={x.id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
                  <Text style={{ width: 28, color: colors.textSecondary }}>{x.rank}.</Text>
                  <Pressable style={{ flex: 1 }} onPress={() => nav.navigate("Lead", { id: x.id })}>
                    <Text style={{ color: colors.text, fontWeight: "600" }}>{x.name}</Text>
                    <Text style={{ color: x.why === "Overdue call" || x.why.startsWith("Hot") ? colors.danger : colors.textSecondary, fontSize: 13 }}>{x.why}{x.course ? ` · ${x.course}` : ""}</Text>
                  </Pressable>
                  {d.userId === me?.id ? <Button compact title="Call" icon="call" onPress={() => startCall(x.id, x.phone, logCall)} /> : null}
                </View>
              ))}
            </Card>
          ) : <Empty text="No calls to suggest right now" />}
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: space(3) }}>My day is worked out from your leads and follow-ups. It is free and updates every time you open it.</Text>
        </>
      )}
    </ScrollView>
  );
}
