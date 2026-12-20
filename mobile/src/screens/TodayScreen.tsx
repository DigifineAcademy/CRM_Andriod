import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { api } from "../lib/api";
import { seesOthers, useSession } from "../lib/session";
import { openWhatsApp, startCall } from "../lib/actions";
import { Badge, Button, Card, Chips, Empty, ErrorBox, Loading, SectionTitle, StageBadge, TempBadge } from "../components/ui";
import { SESSION_LABEL, when } from "../lib/format";
import { colors, space } from "../theme";
import { MyCallListCard } from "./CallLists";
import { MyDayCard } from "./MyDay";
import * as Store from "../lib/storage";
import { can } from "../lib/session";

export default function TodayScreen() {
  const nav = useNavigation<any>();
  const { me } = useSession();
  const [scope, setScope] = useState<"me" | "team">("me");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setError(null); setData(await api.get(`/today?scope=${scope}`)); }
    catch (e: any) { setError(e.message); }
  }, [scope]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  // My day opens by itself the first time the app is used each day
  useFocusEffect(useCallback(() => {
    if (!me) return;
    const key = `myDayShown:${me.id}`;
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    Store.getItemAsync(key).then((v) => { if (v !== today) { void Store.setItemAsync(key, today); nav.navigate("MyDay"); } }).catch(() => {});
  }, [me, nav]));

  const open = (id: string) => nav.navigate("Lead", { id });
  const logCall = (id: string) => nav.navigate("LogCall", { id });

  if (!data && !error) return <Loading />;
  const c = data?.counts;
  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <ErrorBox message={error} />
      {seesOthers(me) && <Chips value={scope} onChange={setScope} options={[{ value: "me", label: "My day" }, { value: "team", label: "Team" }]} />}
      {c && (
        <View style={{ flexDirection: "row", gap: 8, marginBottom: space(2) }}>
          <Stat n={c.overdue} label="Overdue" tone={c.overdue ? colors.danger : colors.navy} />
          <Stat n={c.dueToday} label="Due today" />
          <Stat n={c.sessionsToday} label="Visits, demos" />
          <Stat n={c.noNextAction} label="No next step" tone={c.noNextAction ? colors.warning : colors.navy} />
        </View>
      )}
      {scope === "me" ? <MyDayCard /> : null}
      {scope === "me" ? <MyCallListCard /> : null}
      {can(me, "canAssignCalls") || seesOthers(me) ? (
        <Button compact kind="secondary" icon="list-outline" title="Call lists" onPress={() => nav.navigate("CallLists")} style={{ marginBottom: space(3), alignSelf: "flex-start" }} />
      ) : null}
      {c?.pendingApprovals ? (
        <Card onPress={() => nav.navigate("Approvals")} style={{ borderColor: colors.warning }}>
          <Text style={{ color: colors.warning, fontWeight: "700" }}>{c.pendingApprovals} conversion(s) waiting for your approval</Text>
        </Card>
      ) : null}

      <SectionTitle>Visits and demos today</SectionTitle>
      {data?.sessions.length ? data.sessions.map((sn: any) => (
        <Card key={sn.id} onPress={() => open(sn.enquiry.id)}>
          <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text }}>{when(sn.scheduledAt)} · {sn.enquiry.contact.name}</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
            {SESSION_LABEL[sn.type]}{sn.mode === "ONLINE" ? " (online)" : sn.branch ? ` · ${sn.branch.name}` : ""} · {sn.enquiry.course?.name ?? "Course not set"}
            {scope === "team" ? ` · ${sn.enquiry.owner?.name ?? ""}` : ""}
          </Text>
        </Card>
      )) : <Empty text="No visits or demos today" />}

      <SectionTitle>Your queue</SectionTitle>
      {data?.tasks.length ? data.tasks.map((t: any) => (
        <Card key={t.id} onPress={() => open(t.enquiryId)} style={t.overdue ? { borderLeftWidth: 4, borderLeftColor: colors.danger } : undefined}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text }}>{t.enquiry.contact.name}</Text>
              <Text style={{ color: colors.textSecondary, marginTop: 2 }}>{t.enquiry.course?.name ?? "Course not set"}</Text>
            </View>
            <TempBadge t={t.enquiry.temperature} />
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: space(2), flexWrap: "wrap" }}>
            <Badge label={t.title} tone={t.type === "FIRST_CALL" ? "danger" : "navy"} />
            <Text style={{ color: t.overdue ? colors.danger : colors.textSecondary, fontWeight: t.overdue ? "700" : "400" }}>
              {t.overdue ? "Overdue · " : ""}{when(t.dueAt)}
            </Text>
            {scope === "team" ? <Text style={{ color: colors.textSecondary }}>· {t.enquiry.owner?.name}</Text>
              : t.enquiry.ownerId && t.enquiry.ownerId !== me?.id ? <Text style={{ color: colors.warning, fontWeight: "600" }}>· for {t.enquiry.owner?.name ?? "a colleague"}</Text> : null}
          </View>
          {t.assigneeId === me?.id && (
            <View style={{ flexDirection: "row", gap: 8, marginTop: space(3) }}>
              <Button compact title="Call" icon="call" style={{ flex: 1 }} onPress={() => startCall(t.enquiryId, t.enquiry.contact.phone, logCall)} />
              <Button compact title="WhatsApp" icon="logo-whatsapp" kind="whatsapp" style={{ flex: 1 }}
                onPress={async () => { await openWhatsApp(t.enquiryId, t.templateKey, t.templateKey ? t.id : undefined); void load(); }} />
            </View>
          )}
        </Card>
      )) : <Empty text="Nothing due. Nice work." />}

      {data?.noNextAction.length ? (
        <>
          <SectionTitle>No next step set</SectionTitle>
          {data.noNextAction.map((e: any) => (
            <Card key={e.id} onPress={() => open(e.id)} style={{ borderLeftWidth: 4, borderLeftColor: colors.warning }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ fontWeight: "700", color: colors.text }}>{e.contact.name}</Text>
                <StageBadge stage={e.stage} />
              </View>
              <Text style={{ color: colors.textSecondary, marginTop: 2 }}>{e.course?.name ?? "Course not set"} · tap to set a next step</Text>
            </Card>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function Stat({ n, label, tone = colors.navy }: { n: number; label: string; tone?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 10 }}>
      <Text style={{ fontSize: 22, fontWeight: "800", color: tone, fontVariant: ["tabular-nums"] }}>{n}</Text>
      <Text style={{ fontSize: 11, color: colors.textSecondary }}>{label}</Text>
    </View>
  );
}
