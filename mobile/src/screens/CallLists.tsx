import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { can, useSession } from "../lib/session";
import { Alert } from "../lib/dialog";
import { openWhatsApp, startCall } from "../lib/actions";
import { Badge, Button, Card, Chips, DateField, Empty, ErrorBox, Field, Loading, SectionTitle, Select, StageBadge, TempBadge, ymd } from "../components/ui";
import { RangePicker, type Range } from "../components/RangePicker";
import { SOURCE_LABEL } from "../lib/format";
import { CourseMulti } from "./VisitorForms";
import { colors, space } from "../theme";

const ORDERS = [{ value: "oldest", label: "Oldest leads first" }, { value: "newest", label: "Newest first" }, { value: "hottest", label: "Hottest first" }];
const fromYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const dayText = (s: string) => fromYmd(s).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const short = (s: string) => fromYmd(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
/** Talk time as "1 h 05 m" or "12 m". */
const talk = (sec?: number) => { if (!sec) return "–"; const m = Math.round(sec / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} m` : `${m} m`; };
const lbl = { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary, marginBottom: 6 };

function Bar({ done, total, tone = colors.success }: { done: number; total: number; tone?: string }) {
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.navyTint, marginTop: 6, overflow: "hidden" }}>
      <View style={{ height: 8, width: `${total ? (done / total) * 100 : 0}%`, backgroundColor: tone }} />
    </View>
  );
}

/** One square per lead date: green = all called, amber = some pending, grey = none called yet. */
function DateBar({ days }: { days: { date: string; total: number; called: number }[] }) {
  if (!days.length) return null;
  return (
    <View style={{ marginTop: space(2) }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 3 }}>
        {days.map((d) => (
          <View key={d.date} accessibilityLabel={`${short(d.date)}: ${d.called} of ${d.total} called`}
            style={{ width: 16, height: 16, borderRadius: 3, backgroundColor: d.called === d.total ? colors.success : d.called ? colors.warning : colors.border }} />
        ))}
      </View>
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>
        Lead dates {short(days[0].date)} to {short(days[days.length - 1].date)}: green all called, amber some left, grey none called.
        {(() => { const open = days.filter((d) => d.called < d.total); return open.length ? ` Not covered: ${open.slice(0, 6).map((d) => short(d.date)).join(", ")}${open.length > 6 ? ` and ${open.length - 6} more` : ""}.` : " Every date covered."; })()}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------------------
/** "My call list" on the Today screen. */
export function MyCallListCard() {
  const nav = useNavigation<any>();
  const [d, setD] = useState<any>(null);
  useFocusEffect(useCallback(() => { api.get("/call-lists/mine").then(setD).catch(() => {}); }, []));
  if (!d || (!d.queue.length && !d.assignedToday)) return null;
  return (
    <Card onPress={() => nav.navigate("CallQueue")} style={{ borderColor: colors.navy, borderWidth: 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Ionicons name="call-outline" size={22} color={colors.navy} />
        <Text style={{ fontWeight: "800", fontSize: 17, color: colors.navy, marginLeft: 8, flex: 1 }}>My call list</Text>
        <Text style={{ fontWeight: "800", fontSize: 17, color: colors.text }}>{d.queue.length} to call</Text>
      </View>
      <Text style={{ color: colors.textSecondary, marginTop: 4 }}>
        {d.calledToday} called today{d.carriedOver ? ` · ${d.carriedOver} carried over from earlier days` : ""}
      </Text>
      <Bar done={d.calledToday} total={d.calledToday + d.queue.length} />
    </Card>
  );
}

/** Leads to call, in the order chosen by whoever made the list. A logged call takes a lead off. */
export function CallQueueScreen() {
  const nav = useNavigation<any>();
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setError(null); setD(await api.get("/call-lists/mine")); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!d) return error ? <View style={{ padding: space(4) }}><ErrorBox message={error} /></View> : <Loading />;
  const logCall = (id: string) => nav.navigate("LogCall", { id });
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <ErrorBox message={error} />
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>{d.queue.length} to call · {d.calledToday} called today. A lead leaves this list when you log a call.</Text>
      {d.queue.length ? d.queue.map((e: any, i: number) => (
        <Card key={e.itemId} onPress={() => nav.navigate("Lead", { id: e.id })}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ color: colors.textSecondary, width: 28 }}>{i + 1}.</Text>
            <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{e.contact.name}</Text>
            {e.listDate < d.today ? <Badge label="Carried over" tone="warning" /> : null}
          </View>
          <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
            {e.course?.name ?? "Course not set"} · {SOURCE_LABEL[e.source] ?? e.source}
          </Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
            Came in {new Date(e.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true })}
          </Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6, alignItems: "center" }}>
            <StageBadge stage={e.stage} /><TempBadge t={e.temperature} />
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: space(3) }}>
            <Button compact title="Call" icon="call" style={{ flex: 1 }} onPress={() => startCall(e.id, e.contact.phone, logCall)} />
            <Button compact kind="secondary" title="Log call" icon="create-outline" style={{ flex: 1 }} onPress={() => logCall(e.id)} />
            <Button compact kind="secondary" title="WhatsApp" icon="logo-whatsapp" style={{ flex: 1 }} onPress={() => openWhatsApp(e.id, "intro")} />
          </View>
        </Card>
      )) : <Empty text="Nothing left to call. Well done." />}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------
/** Lists for a calling day, with progress. */
export function CallListsScreen() {
  const nav = useNavigation<any>();
  const { me } = useSession();
  const [date, setDate] = useState<Date | null>(new Date());
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setD(await api.get(`/call-lists?date=${ymd(date ?? new Date())}`)); } catch (e: any) { setError(e.message); }
  }, [date]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      {can(me, "canAssignCalls") ? <Button title="New call list" icon="add" onPress={() => nav.navigate("NewCallList", { date: ymd(date ?? new Date()) })} style={{ marginBottom: space(3) }} /> : null}
      <DateField label="Calling day" value={date} onChange={setDate} />
      <ErrorBox message={error} />
      {!d ? <Loading /> : d.lists.length ? d.lists.map((l: any) => (
        <Card key={l.id} onPress={() => nav.navigate("CallList", { id: l.id })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{l.assignee}</Text>
            <Text style={{ fontWeight: "700", color: colors.text }}>{l.called}/{l.total} called</Text>
          </View>
          <Text style={{ color: colors.textSecondary }}>{l.connected} connected · {l.pending} pending{l.moved ? ` · ${l.moved} moved` : ""} · by {l.assignedBy}</Text>
          <Bar done={l.called} total={l.total} />
        </Card>
      )) : <Empty text="No call lists for this day" />}
    </ScrollView>
  );
}

interface BlockForm { courseIds: string[]; branchId: string; sources: string[]; from: Date | null; to: Date | null }
const emptyBlock = (): BlockForm => {
  const to = new Date(); const from = new Date(); from.setDate(from.getDate() - 30);
  return { courseIds: [], branchId: "any", sources: [], from, to };
};

/** Make a list from blocks: each block has its own courses, branch, sources and lead dates. */
export function NewCallListScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { meta, me } = useSession();
  const params = useRoute<any>().params ?? {};
  const [assignee, setAssignee] = useState<string | null>(null);
  const [date, setDate] = useState<Date | null>(params.date ? fromYmd(params.date) : new Date());
  const [order, setOrder] = useState("oldest");
  const [note, setNote] = useState("");
  const [blocks, setBlocks] = useState<BlockForm[]>([emptyBlock()]);
  const [preview, setPreview] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setPreview(null), [assignee, date, blocks]);

  const body = () => ({
    assigneeId: assignee, date: ymd(date ?? new Date()), order, note: note.trim() || null,
    blocks: blocks.map((b) => ({ courseIds: b.courseIds, branchId: b.branchId === "any" ? null : b.branchId, sources: b.sources, from: ymd(b.from!), to: ymd(b.to!) })),
  });
  const ready = !!assignee && !!date && blocks.every((b) => b.from && b.to && b.from <= b.to);
  const check = async () => {
    setBusy(true); setError(null);
    try { setPreview(await api.post("/call-lists/preview", body())); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const create = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post("/call-lists", body());
      Alert.alert("Call list made", `${r.count} lead${r.count === 1 ? "" : "s"} to call.`);
      nav.replace("CallList", { id: r.id });
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const setBlock = (i: number, patch: Partial<BlockForm>) => setBlocks((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  if (!meta) return <Loading />;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(14) + insets.bottom, maxWidth: 680, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <ErrorBox message={error} />
        <Select label="Who calls" value={assignee} onChange={setAssignee} options={meta.team.map((u) => ({ value: u.id, label: u.id === me?.id ? `${u.name} (me)` : u.name }))} />
        <DateField label="Calling day" value={date} onChange={setDate} />
        <Text style={lbl}>Calling order</Text>
        <Chips value={order} onChange={setOrder} options={ORDERS} />
        {blocks.map((b, i) => (
          <Card key={i}>
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: space(2) }}>
              <Text style={{ fontWeight: "800", color: colors.navy, flex: 1 }}>Block {i + 1}{preview ? ` · ${preview.blocks[i]?.count ?? 0} leads` : ""}</Text>
              {blocks.length > 1 ? <Pressable onPress={() => setBlocks((bs) => bs.filter((_, j) => j !== i))} hitSlop={8}><Ionicons name="trash-outline" size={20} color={colors.textSecondary} /></Pressable> : null}
            </View>
            <CourseMulti courses={meta.courses} value={b.courseIds} onChange={(courseIds) => setBlock(i, { courseIds })} label="Courses (none ticked = all courses)" />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}><DateField label="Leads from" value={b.from} onChange={(from) => setBlock(i, { from })} /></View>
              <View style={{ flex: 1 }}><DateField label="to" value={b.to} onChange={(to) => setBlock(i, { to })} /></View>
            </View>
            {meta.branches.length > 1 ? (
              <Select label="Branch" value={b.branchId} onChange={(branchId) => setBlock(i, { branchId })}
                options={[{ value: "any", label: "Any branch" }, ...meta.branches.map((x) => ({ value: x.id, label: x.name }))]} />
            ) : null}
            <Text style={lbl}>Sources (none = all)</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: space(2) }}>
              {meta.sources.map((src) => {
                const on = b.sources.includes(src);
                return (
                  <Pressable key={src} onPress={() => setBlock(i, { sources: on ? b.sources.filter((x) => x !== src) : [...b.sources, src] })}
                    style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: on ? colors.navy : colors.border, backgroundColor: on ? colors.navy : colors.bg }}>
                    <Text style={{ color: on ? "#fff" : colors.navy, fontSize: 13 }}>{SOURCE_LABEL[src] ?? src}</Text>
                  </Pressable>
                );
              })}
            </View>
            {preview?.blocks[i]?.sample?.length ? <Text style={{ color: colors.textSecondary, fontSize: 13 }}>For example: {preview.blocks[i].sample.join(", ")}</Text> : null}
          </Card>
        ))}
        {blocks.length < 10 ? <Button compact kind="secondary" title="Add another block" icon="add" onPress={() => setBlocks((bs) => [...bs, emptyBlock()])} style={{ alignSelf: "flex-start", marginBottom: space(3) }} /> : null}
        <Field label="Note for the caller (optional)" value={note} onChangeText={setNote} />
        {preview ? (
          <Card style={{ borderColor: preview.tooMany || preview.alreadyListedCount ? colors.warning : colors.success }}>
            <Text style={{ fontWeight: "800", fontSize: 16, color: colors.text }}>{preview.total} open lead{preview.total === 1 ? "" : "s"}</Text>
            {preview.tooMany ? <Text style={{ color: colors.danger }}>One list can hold {preview.max}. Narrow the dates or split it between people.</Text> : null}
            {preview.alreadyListedCount ? (
              <Text style={{ color: colors.warning, marginTop: 4 }}>
                {preview.alreadyListedCount} already on a list for this day: {preview.alreadyListed.slice(0, 5).map((x: any) => `${x.lead} (${x.assignee})`).join(", ")}{preview.alreadyListedCount > 5 ? "…" : ""}. You can still go ahead.
              </Text>
            ) : null}
          </Card>
        ) : null}
        {!preview ? (
          <Button title="Check how many leads" icon="search" loading={busy} disabled={!ready} onPress={check} />
        ) : (
          <Button title={`Give ${preview.total} leads to call`} icon="checkmark" loading={busy} disabled={!preview.total || preview.tooMany} onPress={create} />
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** One list: progress per block, the lead-date bar, and the leads. */
export function CallListScreen() {
  const nav = useNavigation<any>();
  const { me } = useSession();
  const { id } = useRoute<any>().params;
  const [d, setD] = useState<any>(null);
  const [show, setShow] = useState<string>("pending");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setError(null); setD(await api.get(`/call-lists/${id}`)); } catch (e: any) { setError(e.message); } }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!d) return error ? <View style={{ padding: space(4) }}><ErrorBox message={error} /></View> : <Loading />;
  const items = d.items.filter((i: any) => i.status === show);
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <Card>
        <Text style={{ fontWeight: "800", fontSize: 18, color: colors.text }}>{d.assignee}</Text>
        <Text style={{ color: colors.textSecondary }}>{dayText(d.date)} · made by {d.assignedBy} · {ORDERS.find((o) => o.value === d.order)?.label}</Text>
        {d.note ? <Text style={{ color: colors.text, marginTop: 4 }}>{d.note}</Text> : null}
        <View style={{ flexDirection: "row", marginTop: space(3) }}>
          {[["Total", d.total], ["Called", d.called], ["Connected", d.connected], ["Pending", d.pending]].map(([k, v]) => (
            <View key={k as string} style={{ flex: 1 }}>
              <Text style={{ fontSize: 20, fontWeight: "800", color: k === "Pending" && v ? colors.warning : colors.navy }}>{v as number}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{k}</Text>
            </View>
          ))}
        </View>
        <Bar done={d.called} total={d.total} />
        {d.moved ? <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 4 }}>{d.moved} moved to other people</Text> : null}
      </Card>
      {d.blocks.map((b: any, i: number) => (
        <Card key={b.id}>
          <Text style={{ fontWeight: "700", color: colors.text }}>Block {i + 1}: {b.courses.length ? b.courses.join(", ") : "All courses"}</Text>
          <Text style={{ color: colors.textSecondary }}>
            Leads {short(b.from)} to {short(b.to)}{b.branch ? ` · ${b.branch}` : ""}{b.sources.length ? ` · ${b.sources.map((x: string) => SOURCE_LABEL[x] ?? x).join(", ")}` : ""}
          </Text>
          <Text style={{ color: colors.text, marginTop: 4 }}>{b.called}/{b.total} called · {b.connected} connected · {b.pending} pending</Text>
          <DateBar days={b.byDate} />
        </Card>
      ))}
      {can(me, "canAssignCalls") && d.pending ? (
        <View style={{ flexDirection: "row", gap: 8, marginBottom: space(3) }}>
          <Button compact title="Move pending to others" icon="people-outline" style={{ flex: 1 }} onPress={() => nav.navigate("ReassignCalls", { list: d })} />
          <Button compact kind="ghost" title="Cancel list" onPress={() => Alert.alert("Cancel this list?", "The leads stay with their owners.", [{ text: "Keep" }, { text: "Cancel list", style: "destructive", onPress: async () => { try { await api.request("DELETE", `/call-lists/${id}`); nav.goBack(); } catch (e: any) { Alert.alert("Not cancelled", e.message); } } }])} />
        </View>
      ) : null}
      <Chips value={show} onChange={setShow} options={[{ value: "pending", label: `Pending (${d.pending})` }, { value: "called", label: `Called (${d.called})` }, { value: "moved", label: `Moved (${d.moved})` }]} />
      {items.length ? items.map((i: any) => (
        <Card key={i.id} onPress={() => nav.navigate("Lead", { id: i.enquiryId })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{i.lead?.contact.name ?? "Lead"}</Text>
            {i.status === "called" ? <Badge label={i.connected ? "Connected" : (i.outcome ?? "Called").replace("_", " ").toLowerCase()} tone={i.connected ? "success" : "neutral"} /> : null}
          </View>
          <Text style={{ color: colors.textSecondary }}>{i.lead?.course?.name ?? ""} · came in {short(i.leadDate)}</Text>
        </Card>
      )) : <Empty text="None" />}
    </ScrollView>
  );
}

/** Move pending leads (all, one block, or a range of lead dates) to one person or split equally. */
export function ReassignCallsScreen() {
  const nav = useNavigation<any>();
  const { meta } = useSession();
  const { list } = useRoute<any>().params;
  const [people, setPeople] = useState<string[]>([]);
  const [blockId, setBlockId] = useState<string>("all");
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [date, setDate] = useState<Date | null>(new Date());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = list.items.filter((i: any) => i.status === "pending" && (blockId === "all" || i.blockId === blockId)
    && (!from || i.leadDate >= ymd(from)) && (!to || i.leadDate <= ymd(to))).length;
  const go = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post(`/call-lists/${list.id}/reassign`, { toUserIds: people, blockId: blockId === "all" ? null : blockId, from: from ? ymd(from) : null, to: to ? ymd(to) : null, date: ymd(date ?? new Date()) });
      Alert.alert("Moved", `${r.moved} lead${r.moved === 1 ? "" : "s"} moved: ${r.lists.map((l: any) => `${meta?.team.find((u) => u.id === l.assigneeId)?.name ?? ""} ${l.count}`).join(", ")}.`);
      nav.goBack();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  if (!meta) return <Loading />;
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16), maxWidth: 640, width: "100%", alignSelf: "center" }}>
      <ErrorBox message={error} />
      {list.blocks.length > 1 ? (
        <Chips value={blockId} onChange={setBlockId} options={[{ value: "all", label: "All blocks" }, ...list.blocks.map((b: any, i: number) => ({ value: b.id, label: `Block ${i + 1}` }))]} />
      ) : null}
      <Text style={lbl}>Only leads that came in between (optional)</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><DateField label="" value={from} onChange={setFrom} placeholder="From" /></View>
        <View style={{ flex: 1 }}><DateField label="" value={to} onChange={setTo} placeholder="To" /></View>
      </View>
      <DateField label="Calling day for them" value={date} onChange={setDate} />
      <Text style={lbl}>Give to (pick more than one to split equally)</Text>
      {meta.team.filter((u) => u.id !== list.assigneeId).map((u) => {
        const on = people.includes(u.id);
        return (
          <Pressable key={u.id} onPress={() => setPeople(on ? people.filter((x) => x !== u.id) : [...people, u.id])} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 7 }}>
            <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? colors.navy : colors.textSecondary} />
            <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text }}>{u.name}</Text>
          </Pressable>
        );
      })}
      <Text style={{ color: colors.text, marginVertical: space(3) }}>
        {pending} pending lead{pending === 1 ? "" : "s"}{people.length > 1 ? `, about ${Math.ceil(pending / people.length)} each` : ""}.
      </Text>
      <Button title="Move pending leads" loading={busy} disabled={!people.length || !pending} onPress={go} />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------
/** Lists assigned, called, connected and pending per counsellor and per day. */
export function CallsReportScreen() {
  const [range, setRange] = useState<Range | null>(null);
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!range) return;
    try { setError(null); setD(await api.get(`/reports/calls?${range.query}`)); } catch (e: any) { setError(e.message); }
  }, [range]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const th = { flex: 1, textAlign: "right" as const, color: colors.textSecondary, fontSize: 11, fontWeight: "600" as const, paddingLeft: 6 };
  const td = { flex: 1, textAlign: "right" as const, color: colors.text, fontVariant: ["tabular-nums" as const] };
  const Table = ({ rows, first }: { rows: any[]; first: (r: any) => string }) => (
    <Card>
      <View style={{ flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        {["", "Assigned", "Called", "Connected", "Pending", "All calls", "Talk time"].map((h, i) => <Text key={h || "n"} style={[th, i === 0 && { flex: 2, textAlign: "left" }]}>{h}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={[td, { flex: 2, textAlign: "left" }]} numberOfLines={1}>{first(r)}</Text>
          <Text style={td}>{r.assigned}</Text><Text style={td}>{r.called}</Text><Text style={td}>{r.connected}</Text>
          <Text style={[td, { color: r.pending ? colors.warning : colors.text }]}>{r.pending}</Text><Text style={td}>{r.allCalls}</Text><Text style={td}>{talk(r.talkSeconds)}</Text>
        </View>
      ))}
    </Card>
  );
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <RangePicker initial="7" onChange={setRange} />
      <ErrorBox message={error} />
      {!d ? <Loading /> : !d.byPerson.length ? <Empty text="No call lists or calls in this period" /> : (
        <>
          <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: space(2) }}>Assigned, called, connected and pending are from call lists. All calls = every call logged, on a list or not. Talk time = total length of calls whose length is known (Android call log, or typed).</Text>
          <SectionTitle>By counsellor</SectionTitle>
          <Table rows={d.byPerson} first={(r) => r.person} />
          <SectionTitle>By day</SectionTitle>
          <Table rows={d.byDay} first={(r) => `${short(r.date)} · ${r.person.split(" ")[0]}`} />
        </>
      )}
    </ScrollView>
  );
}
