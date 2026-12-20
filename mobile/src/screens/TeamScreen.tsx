import React, { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { Alert } from "../lib/dialog";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { can, useSession } from "../lib/session";
import { Badge, Button, Card, Chips, Empty, ErrorBox, Loading, SectionTitle, TempBadge, Tile, TimeField, ymd } from "../components/ui";
import { RangePicker, type Range } from "../components/RangePicker";
import { rupees, when, SESSION_LABEL } from "../lib/format";
import { colors, space } from "../theme";

const ROLE: Record<string, string> = {
  SUPER_ADMIN: "Founder", ADMIN: "Admin", SALES_MANAGER: "Manager", SALES_LEAD: "Team lead", SALES_EXECUTIVE: "Counsellor", SALES_INTERN: "Intern",
};

function status(m: { activeNow: boolean; workingNow: boolean; lastActiveAt: string | null }) {
  if (m.activeNow) return { label: "Active now", tone: "success" as const };
  if (!m.workingNow) return { label: "Off hours", tone: "neutral" as const };
  if (!m.lastActiveAt) return { label: "Not opened today", tone: "danger" as const };
  const mins = Math.round((Date.now() - new Date(m.lastActiveAt).getTime()) / 60000);
  return { label: mins >= 60 * 24 ? "Inactive today" : `Inactive ${mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`}`, tone: "danger" as const };
}

/** Download the inactivity report: the phone's browser opens a 10-minute link and saves the CSV to Downloads. */
export async function downloadInactivity(query: string, label: string) {
  try {
    const params = Object.fromEntries(new URLSearchParams(query).entries());
    const r = await api.post<{ url: string }>("/reports/inactivity/link", { ...params, format: "csv" });
    await Linking.openURL(r.url);
  } catch (e: any) {
    Alert.alert(`Inactivity report (${label})`, e?.message ?? "Could not download the report");
  }
}

export default function TeamScreen() {
  const nav = useNavigation<any>();
  const { me } = useSession();
  const [range, setRange] = useState<Range | null>({ query: "days=1", label: "Today" });
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState<string>("name");

  const load = useCallback(async () => {
    if (!range) return;
    try { setError(null); setData(await api.get(`/team?${range.query}`)); } catch (e: any) { setError(e.message); }
  }, [range]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => { const t = setInterval(() => void load(), 60_000); return () => clearInterval(t); }, [load]);

  const mine = (data?.members ?? []).filter((m: any) => m.me);
  const members = [...mine, ...[...(data?.members ?? [])].filter((m: any) => !m.me).sort((a: any, b: any) =>
    sort === "inactive" ? Number(a.activeNow) - Number(b.activeNow) || b.stats.inactiveMinutes - a.stats.inactiveMinutes
      : sort === "calls" ? b.stats.calls - a.stats.calls
        : sort === "overdue" ? b.stats.overdue - a.stats.overdue : a.name.localeCompare(b.name))];

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <RangePicker initial="1" onChange={setRange} />
      <ErrorBox message={error} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ color: colors.textSecondary }}>Sort</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <Chips value={sort} onChange={setSort} options={[{ value: "name", label: "Name" }, { value: "inactive", label: "Inactive first" }, { value: "calls", label: "Most calls" }, { value: "overdue", label: "Most overdue" }]} />
        </ScrollView>
      </View>
      {range && can(me, "canInactivityReport") && <Button kind="secondary" compact icon="download-outline" title="Download inactivity report" style={{ marginBottom: space(3) }} onPress={() => downloadInactivity(range.query, range.label)} />}
      {!data ? <Loading /> : members.length ? members.map((m: any) => {
        const st = status(m);
        const x = m.stats;
        return (
          <Card key={m.id} onPress={() => nav.navigate("Member", { id: m.id, name: m.name })}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text }}>{m.name}{m.me ? " (you)" : ""}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{ROLE[m.role] ?? m.role} · {m.hoursToday}</Text>
              </View>
              <Badge label={st.label} tone={st.tone} />
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: space(3), rowGap: 8 }}>
              <Metric label="Calls" value={`${x.calls}`} sub={`${x.connectedCalls} connected`} />
              <Metric label="WhatsApp" value={`${x.whatsappSent}`} sub={x.whatsappPct == null ? "no new leads" : `${x.whatsappPct}% of new leads`} />
              <Metric label="Follow-ups" value={`${x.followUpsScheduled}`} sub={`${x.openFollowUps} open now`} />
              <Metric label="Visits booked" value={`${x.visitsScheduled}`} sub={`${x.visitsDone} done · ${x.upcomingVisits} upcoming`} />
              <Metric label="Demos booked" value={`${x.demosScheduled}`} sub={`${x.demosDone} done · ${x.upcomingDemos} upcoming`} />
              <Metric label="Overdue now" value={`${x.overdue}`} tone={x.overdue ? colors.danger : colors.navy} />
            </View>
            {(x.mainSales || x.followUpSales || x.inactiveMinutes) ? (
              <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 8 }}>
                Sales: {x.mainSales} main · {x.followUpSales} follow-up{x.revenuePaise ? ` · ${rupees(x.revenuePaise)}` : ""}
                {x.inactiveMinutes ? ` · inactive ${x.inactiveMinutes} min in working hours` : ""}
              </Text>
            ) : null}
          </Card>
        );
      }) : <Empty text="No team members to show" />}
    </ScrollView>
  );
}

function Metric({ label, value, sub, tone = colors.navy }: { label: string; value: string; sub?: string; tone?: string }) {
  return (
    <View style={{ width: "33.3%", paddingRight: 6 }}>
      <Text style={{ fontSize: 18, fontWeight: "800", color: tone, fontVariant: ["tabular-nums"] }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.text }}>{label}</Text>
      {sub ? <Text style={{ fontSize: 11, color: colors.textSecondary }}>{sub}</Text> : null}
    </View>
  );
}

// ------------------------------------------------------------------------------------------
export function MemberScreen() {
  const nav = useNavigation<any>();
  const { id, name } = useRoute<any>().params;
  const { me } = useSession();
  const [range, setRange] = useState<Range | null>({ query: "days=1", label: "Today" });
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<string>("today");
  const [hours, setHours] = useState<{ start: string; end: string } | null>(null);

  useEffect(() => { nav.setOptions({ title: name }); }, [nav, name]);
  const load = useCallback(async () => {
    if (!range) return;
    try {
      setError(null);
      const r = await api.get(`/team/${id}?${range.query}`);
      setD(r);
      setHours(r.hoursToday.off ? { start: r.user.workStart, end: r.user.workEnd } : { start: r.hoursToday.start, end: r.hoursToday.end });
    } catch (e: any) { setError(e.message); }
  }, [id, range]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const saveHours = async (body: any, msg: string) => {
    try { await api.request("PUT", `/team/${id}/hours`, body); Alert.alert("Saved", msg); await load(); }
    catch (e: any) { Alert.alert("Not saved", e.message); }
  };

  if (!d) return error ? <ErrorBox message={error} /> : <Loading />;
  const now = Date.now(), eod = new Date(); eod.setHours(23, 59, 59, 999);
  const groups = {
    overdue: d.tasks.filter((t: any) => new Date(t.dueAt).getTime() < now),
    today: d.tasks.filter((t: any) => { const x = new Date(t.dueAt).getTime(); return x >= now && x <= eod.getTime(); }),
    upcoming: d.tasks.filter((t: any) => new Date(t.dueAt).getTime() > eod.getTime()),
  } as Record<string, any[]>;
  const x = d.stats;
  const today = ymd(new Date());
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <ErrorBox message={error} />
      {me?.id !== id && can(me, "canAssignLeads") ? (
        <Button compact kind="secondary" icon="swap-horizontal-outline" title={`Move ${name.split(/[\s(]/)[0]}'s leads to others`} style={{ marginBottom: space(3), alignSelf: "flex-start" }}
          onPress={() => nav.navigate("MoveLeads", { fromUserId: id, name })} />
      ) : null}
      <RangePicker initial="1" onChange={setRange} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Tile label="Calls (connected)" value={`${x.calls} (${x.connectedCalls})`} />
        <Tile label="WhatsApp sent" value={`${x.whatsappSent}`} sub={x.whatsappPct == null ? undefined : `${x.whatsappPct}% of new leads`} />
        <Tile label="Follow-ups set" value={`${x.followUpsScheduled}`} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Tile label="Visits booked / done" value={`${x.visitsScheduled} / ${x.visitsDone}`} />
        <Tile label="Demos booked / done" value={`${x.demosScheduled} / ${x.demosDone}`} />
        <Tile label="Sales main / follow-up" value={`${x.mainSales} / ${x.followUpSales}`} />
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        <Tile label="Overdue now" value={`${x.overdue}`} tone={x.overdue ? colors.danger : colors.navy} />
        <Tile label="Inactive in working hours" value={`${x.inactiveMinutes} min`} sub={`${x.inactiveSpells} time(s)`} tone={x.inactiveMinutes ? colors.danger : colors.navy} />
        <Tile label="Last used the app" value={d.user.lastActiveAt ? when(d.user.lastActiveAt) : "Never"} />
      </View>
      <Button kind="secondary" compact title="See their leads" icon="people-outline" style={{ marginTop: space(3) }}
        onPress={() => nav.navigate("FilteredLeads", { title: `${name}: leads`, query: `ownerId=${id}&open=1`, subtitle: "open leads" })} />

      <SectionTitle>Working hours</SectionTitle>
      <Card>
        <Text style={{ color: colors.text, marginBottom: 8 }}>
          Today: {d.hoursToday.off ? "day off" : `${d.hoursToday.start}–${d.hoursToday.end}${d.hoursToday.custom ? " (set for today)" : " (default)"}`}
        </Text>
        <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 8 }}>
          You get a notification if they don't use the CRM for 30 minutes inside these hours.
        </Text>
        {d.canEditHours && hours ? (
          <>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TimeField label="Start" value={hours.start} onChange={(v) => setHours({ ...hours, start: v })} />
              <TimeField label="End" value={hours.end} onChange={(v) => setHours({ ...hours, end: v })} />
            </View>
            <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
              <Button compact title="Set for today" onPress={() => saveHours({ date: today, ...hours }, "Hours set for today.")} />
              <Button compact kind="secondary" title="Make default" onPress={() => saveHours({ ...hours }, "Default hours saved.")} />
              <Button compact kind="danger" title="Day off today" onPress={() => saveHours({ date: today, start: hours.start, end: hours.end, off: true }, "Marked as a day off.")} />
            </View>
          </>
        ) : null}
      </Card>

      <SectionTitle>Their open steps</SectionTitle>
      <Chips value={tab} onChange={setTab} options={[
        { value: "overdue", label: `Overdue (${groups.overdue.length})` }, { value: "today", label: `Today (${groups.today.length})` },
        { value: "upcoming", label: `Upcoming (${groups.upcoming.length})` },
      ]} />
      {groups[tab].length ? groups[tab].map((t: any) => (
        <Card key={t.id} onPress={() => nav.navigate("Lead", { id: t.enquiry.id })} style={tab === "overdue" ? { borderLeftWidth: 4, borderLeftColor: colors.danger } : undefined}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{t.enquiry.contact.name}</Text>
            <TempBadge t={t.enquiry.temperature} />
          </View>
          <Text style={{ color: colors.textSecondary }}>{t.title} · {when(t.dueAt)} · {t.enquiry.course?.name ?? "Course not set"}</Text>
        </Card>
      )) : <Empty text="Nothing here" />}

      <SectionTitle>Upcoming visits and demos</SectionTitle>
      {d.sessions.length ? d.sessions.map((sn: any) => (
        <Card key={sn.id} onPress={() => nav.navigate("Lead", { id: sn.enquiry.id })}>
          <Text style={{ fontWeight: "700", color: colors.text }}>{when(sn.scheduledAt)} · {sn.enquiry.contact.name}</Text>
          <Text style={{ color: colors.textSecondary }}>{SESSION_LABEL[sn.type]}{sn.mode === "ONLINE" ? " (online)" : sn.branch ? ` · ${sn.branch.name}` : ""}</Text>
        </Card>
      )) : <Empty text="None booked" />}

      {range && me?.id !== id && can(me, "canInactivityReport") ? (
        <Button kind="secondary" compact icon="download-outline" title="Download their inactivity report" style={{ marginTop: space(3) }}
          onPress={() => downloadInactivity(`${range.query}&userId=${id}`, range.label)} />
      ) : null}
    </ScrollView>
  );
}

// ------------------------------------------------------------------------------------------
export function NotificationsScreen() {
  const { orgId, orgs, switchOrg } = useSession();
  const nav = useNavigation<any>();
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); const r = await api.get("/notifications?limit=100"); setItems(r.items); } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const openItem = async (n: any) => {
    if (!n.readAt) api.post("/notifications/read", { ids: [n.id] }).catch(() => {});
    if (n.organizationId && n.organizationId !== orgId && orgs.some((o) => o.id === n.organizationId)) await switchOrg(n.organizationId).catch(() => {});
    if (n.type === "my_day") nav.navigate("MyDay");
    else if (n.type === "call_list") nav.navigate("CallQueue");
    else if (n.enquiryId) nav.navigate("Lead", { id: n.enquiryId });
    else if (n.type === "emi_due" || n.type === "emi_overdue") nav.navigate("Collections");
    else if (n.subjectUserId) nav.navigate("Member", { id: n.subjectUserId, name: n.title.split(" inactive")[0] });
    else void load();
  };
  if (!items) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}>
      <ErrorBox message={error} />
      {items.some((n) => !n.readAt) && <Button compact kind="ghost" title="Mark all as read" onPress={async () => { await api.post("/notifications/read", {}); await load(); }} />}
      {items.length ? items.map((n) => (
        <Card key={n.id} onPress={() => openItem(n)} style={!n.readAt ? { borderLeftWidth: 4, borderLeftColor: colors.navy } : undefined}>
          <Text style={{ fontWeight: n.readAt ? "500" : "700", color: colors.text }}>{n.title}</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 2 }}>{n.body}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>{when(n.createdAt)}</Text>
        </Card>
      )) : <Empty text="No notifications yet" />}
    </ScrollView>
  );
}

export function BellButton({ unread, onPress }: { unread: number; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={12} style={{ marginRight: 16 }} accessibilityLabel="Notifications">
      <Ionicons name="notifications-outline" size={24} color={colors.navy} />
      {unread > 0 && (
        <View style={{ position: "absolute", top: -4, right: -8, backgroundColor: colors.danger, borderRadius: 9, minWidth: 18, height: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 }}>
          <Text style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}>{unread > 99 ? "99+" : unread}</Text>
        </View>
      )}
    </Pressable>
  );
}
