import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "../lib/dialog";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { can, isFounder, isLeadOrAbove, isManager, useSession } from "../lib/session";
import { openWhatsApp, startCall } from "../lib/actions";
import { Badge, Button, Card, Chips, Empty, ErrorBox, Loading, SectionTitle, Select, StageBadge, TempBadge } from "../components/ui";
import { DETAIL_LABEL, SESSION_LABEL, SOURCE_LABEL, SUBSTATUS_LABEL, rupees, when } from "../lib/format";
import { colors, space } from "../theme";
import { EMAIL_STATUS } from "./Registration";
import { dateText, STATUS_LABEL } from "./Emi";

const DETAIL_ITEMS = ["BROCHURE", "ADDRESS", "FEE_STRUCTURE", "PLACEMENT_REPORT", "PORTFOLIO"] as const;

export default function LeadDetailScreen() {
  const nav = useNavigation<any>();
  const { id } = useRoute<any>().params;
  const { me, meta } = useSession();
  const insets = useSafeAreaInsets();
  const [e, setE] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"notes" | "activity">("notes");
  const [showTemplates, setShowTemplates] = useState(false);
  const [group, setGroup] = useState<string | null>(null); // the open heading in the WhatsApp menu
  const { height } = useWindowDimensions();

  const load = useCallback(async () => {
    try { setError(null); setE(await api.get(`/enquiries/${id}`)); } catch (err: any) { setError(err.message); }
  }, [id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const run = async (fn: () => Promise<unknown>) => {
    try { await fn(); await load(); } catch (err: any) { Alert.alert("Not saved", err.message); }
  };

  if (!e) return error ? <View style={{ padding: space(4) }}><ErrorBox message={error} /></View> : <Loading />;
  const open = !["ENROLLED", "LOST"].includes(e.stage);
  const shared = new Set(e.detailsShared.map((d: any) => d.item));
  const mine = e.ownerId === me?.id;
  const logCall = () => nav.navigate("LogCall", { id });
  const send = (key: string | null) => { setShowTemplates(false); void run(() => openWhatsApp(id, key)); };
  const name = (uid?: string | null) => (uid && e.userNames[uid]) || "System";

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: 120 }}>
        {/* header */}
        <Card>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 22, fontWeight: "800", color: colors.text }}>{e.contact.name}</Text>
              <Text style={{ fontSize: 16, color: colors.textSecondary, marginTop: 2 }}>{e.contact.phone}{e.contact.email ? ` · ${e.contact.email}` : ""}</Text>
            </View>
            <Pressable onPress={() => nav.navigate("EditLead", { enquiry: e })} hitSlop={12}><Ionicons name="create-outline" size={22} color={colors.navy} /></Pressable>
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: space(3), flexWrap: "wrap", alignItems: "center" }}>
            <StageBadge stage={e.stage} />
            <TempBadge t={e.temperature} />
            {e.visits?.length && e.stage !== "VISITED" ? <Badge label={`Visited${e.visits.length > 1 ? ` ×${e.visits.length}` : ""}`} tone="success" /> : null}
            {e.subStatus ? <Badge label={SUBSTATUS_LABEL[e.subStatus]} tone="warning" /> : null}
            <Text style={{ color: colors.textSecondary }}>Score {e.score}</Text>
          </View>
          {e.scoreReason ? <Text style={{ color: colors.textSecondary, marginTop: 6, fontSize: 13 }}>{e.scoreReason}</Text> : null}
          <View style={{ marginTop: space(3), gap: 2 }}>
            <Row k="Course" v={e.course?.name ?? "Not set"} />
            <Row k="Mode" v={e.mode === "ONLINE" ? "Online live" : e.mode === "HYBRID" ? "Hybrid" : "Offline"} />
            {e.branch ? <Row k="Branch" v={e.branch.name} /> : null}
            {/* <Row k="Source" v={`${SOURCE_LABEL[e.source] ?? e.source}${e.campaign ? ` · ${e.campaign}` : ""}`} /> */}
            {/* <Row k="Owner" v={e.owner?.name ?? "Unassigned"} /> */}
            <Row k="Source" v={`${SOURCE_LABEL[e.source] ?? e.source}${e.campaign ? ` · ${e.campaign}` : ""}`} />
            <Row k="Lead date" v={new Date(e.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric" })} />
            <Row k="Keyword" v={e.keyword || "Not available"} />
            <Row k="Landing Page" v={e.landingPage || "Not available"} />
            <Row k="Owner" v={e.owner?.name ?? "Unassigned"} />
            {e.contact.dateOfBirth ? <Row k="Age" v={ageText(e.contact.dateOfBirth)} /> : null}
            {e.contact.qualification ? <Row k="Education" v={e.contact.qualification} /> : null}
            {e.contact.college ? <Row k="College" v={e.contact.college} /> : null}
            {e.contact.city ? <Row k="Place" v={e.contact.city} /> : null}
            {e.contact.altPhone ? <Row k="Alternate phone" v={e.contact.altPhone} /> : null}
            {e.preferredStart ? <Row k="Wants to start" v={e.preferredStart} /> : null}
          </View>
          {can(me, "canAssignLeads") && meta && (
            <View style={{ marginTop: space(3) }}>
              <Select label={e.ownerId ? "Reassign to" : "Assign to"} value={e.ownerId} placeholder="Choose counsellor"
                options={meta.team.map((u) => ({ value: u.id, label: u.name }))}
                onChange={(ownerId) => run(() => api.post(`/enquiries/${id}/assign`, { ownerId }))} />
            </View>
          )}
        </Card>

        {/* next steps */}
        <SectionTitle right={open ? <Button compact kind="secondary" title="Add" icon="add" onPress={() => nav.navigate("AddTask", { id })} /> : null}>Next steps</SectionTitle>
        {e.tasks.length ? e.tasks.map((t: any) => (
          <Card key={t.id} style={new Date(t.dueAt) < new Date() ? { borderLeftWidth: 4, borderLeftColor: colors.danger } : undefined}>
            <Text style={{ fontWeight: "700", color: colors.text }}>{t.title}</Text>
            <Text style={{ color: new Date(t.dueAt) < new Date() ? colors.danger : colors.textSecondary, marginTop: 2 }}>
              {when(t.dueAt)}{t.assignee && t.assignee.id !== e.ownerId ? ` · ${t.assignee.id === me?.id ? "you are" : `${t.assignee.name} is`} making this call` : ""}
            </Text>
            <View style={{ flexDirection: "row", gap: 8, marginTop: space(2) }}>
              {t.templateKey ? <Button compact kind="whatsapp" icon="logo-whatsapp" title="Send" onPress={() => run(() => openWhatsApp(id, t.templateKey, t.id))} /> : null}
              <Button compact kind="secondary" title="Done" icon="checkmark" onPress={() => run(() => api.patch(`/tasks/${t.id}`, { status: "DONE" }))} />
              <Button compact kind="ghost" title="Cancel" onPress={() => run(() => api.patch(`/tasks/${t.id}`, { status: "CANCELLED" }))} />
            </View>
            {meta && (t.assigneeId === me?.id || e.ownerId === me?.id || isLeadOrAbove(me)) ? (
              <View style={{ marginTop: space(2) }}>
                {/* hand just this call to a colleague; the lead stays with its owner */}
                <Select label="Give this call to" value={t.assigneeId} placeholder="Choose a colleague"
                  options={meta.team.map((u) => ({ value: u.id, label: u.id === e.ownerId ? `${u.name} (lead owner)` : u.name }))}
                  onChange={(assigneeId) => run(() => api.patch(`/tasks/${t.id}`, { assigneeId }))} />
              </View>
            ) : null}
          </Card>
        )) : <Card style={{ borderColor: open ? colors.warning : colors.border }}><Text style={{ color: open ? colors.warning : colors.textSecondary }}>{open ? "No next step. Add one so this lead is not forgotten." : "No open steps"}</Text></Card>}

        {/* details shared */}
        <SectionTitle>Details shared</SectionTitle>
        <Card>
          <Text style={{ color: colors.textSecondary, marginBottom: 8, fontSize: 13 }}>Brochure and address are needed before a visit can be booked.</Text>
          {DETAIL_ITEMS.map((item) => {
            const on = shared.has(item);
            return (
              <Pressable key={item} onPress={() => run(() => api.post(`/enquiries/${id}/details-shared`, { item, shared: !on }))} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8 }}>
                <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? colors.success : colors.textSecondary} />
                <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text }}>{DETAIL_LABEL[item]}</Text>
              </Pressable>
            );
          })}
        </Card>

        {/* visitor forms */}
        <SectionTitle right={<Button compact kind="secondary" title="Visitor form" icon="clipboard-outline" onPress={() => nav.navigate("VisitorForm", { enquiry: e })} />}>Visits</SectionTitle>
        {e.visits?.length ? e.visits.map((v: any) => (
          <Card key={v.id}>
            <Text style={{ fontWeight: "700", color: colors.text }}>
              {new Date(`${String(v.visitDate).slice(0, 10)}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} · {v.channel === "GOOGLE_MEET" ? "Google Meet" : "Centre visit"}
            </Text>
            <Text style={{ color: colors.textSecondary }}>
              {[v.counsellorId ? `Counsellor ${name(v.counsellorId)}` : null, v.salesRepId ? `Sales ${name(v.salesRepId)}` : null, v.filledBy === "STAFF" ? null : "filled by the visitor"].filter(Boolean).join(" · ")}
            </Text>
            {(v.extra ?? []).map((x: any) => <Row key={x.fieldId} k={x.label} v={answer(x.value)} />)}
          </Card>
        )) : <Empty text="No visitor form yet" />}

        {/* visits & demos */}
        <SectionTitle>Visits and demos booked</SectionTitle>
        {open || e.stage === "LOST" ? (
          <View style={{ flexDirection: "row", gap: 8, marginBottom: space(3) }}>
            <Button compact kind="secondary" title="Book visit" icon="business-outline" style={{ flex: 1 }} onPress={() => nav.navigate("BookSession", { id, kind: "visit", branchId: e.branchId })} />
            <Button compact kind="secondary" title="Book demo" icon="school-outline" style={{ flex: 1 }} onPress={() => nav.navigate("BookSession", { id, kind: "demo", branchId: e.branchId, mode: e.mode })} />
          </View>
        ) : null}
        {e.sessions.length ? e.sessions.map((sn: any) => (
          <Card key={sn.id}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ fontWeight: "700", color: colors.text }}>{SESSION_LABEL[sn.type]}{sn.mode === "ONLINE" ? " (online)" : ""}</Text>
              <Badge label={SESSION_STATUS[sn.status]?.(sn.type) ?? sn.status} tone={sn.status === "COMPLETED" ? "success" : sn.status === "NO_SHOW" ? "danger" : sn.status === "SCHEDULED" ? "warning" : "neutral"} />
            </View>
            <Text style={{ color: colors.textSecondary, marginTop: 2 }}>{when(sn.scheduledAt)}{sn.branch ? ` · ${sn.branch.name}` : ""}</Text>
            {sn.feedback ? <Text style={{ marginTop: 6, color: colors.text }}>{sn.feedback}</Text> : null}
            {sn.status === "SCHEDULED" && (
              <>
                <Text style={{ color: colors.textSecondary, marginTop: space(2), fontSize: 13 }}>
                  {new Date(sn.scheduledAt) > new Date()
                    ? "Not happened yet. After the time, mark whether they came."
                    : sn.type === "DEMO_CLASS" ? "Did they attend the demo?" : "Did they come for the visit?"}
                </Text>
                <View style={{ flexDirection: "row", gap: 8, marginTop: space(2), flexWrap: "wrap" }}>
                  <Button compact kind="secondary" title={sn.type === "DEMO_CLASS" ? "Mark attended" : "Mark as visited"}
                    onPress={() => sn.type === "DEMO_CLASS" ? nav.navigate("CompleteSession", { session: sn })
                      : nav.navigate("VisitorForm", { enquiry: e, visitDate: sn.scheduledAt, channel: sn.mode === "ONLINE" || sn.type === "COUNSELLING_CALL" ? "GOOGLE_MEET" : "CENTRE" })} />
                  <Button compact kind="danger" title="No-show" onPress={() => confirmThen("Mark as no-show?", () => run(() => api.patch(`/sessions/${sn.id}`, { status: "NO_SHOW" })))} />
                  <Button compact kind="ghost" title="Cancel" onPress={() => confirmThen("Cancel this booking?", () => run(() => api.patch(`/sessions/${sn.id}`, { status: "CANCELLED" })))} />
                </View>
              </>
            )}
          </Card>
        )) : <Empty text="No visits or demos yet" />}

        {/* conversion */}
        <SectionTitle>Enrolment</SectionTitle>
        {e.conversion ? (
          <Card>
            {(() => {
              const c = e.conversion, m = e.conversionMoney;
              const left = c.status !== "ACTIVE";
              return (
                <>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <Text style={{ fontWeight: "700", color: !c.approvedAt ? colors.warning : left ? colors.danger : colors.success }}>
                      {!c.approvedAt ? "Waiting for manager approval" : STATUS_LABEL[c.status] === "Active" ? "Enrolled · Active" : STATUS_LABEL[c.status]}
                    </Text>
                    {c.approvedAt && can(me, "canMarkCancellations") ? (
                      <Button compact kind="ghost" title={left ? "Change status" : "Cancelled or absconded?"} onPress={() => nav.navigate("EnrolmentStatus", { conversion: c, collected: m?.collected ?? 0 })} />
                    ) : null}
                  </View>
                  {left ? (
                    <Text style={{ color: colors.textSecondary, marginBottom: 4 }}>
                      {c.statusReason}{c.statusDate ? ` · ${dateText(c.statusDate)}` : ""}{c.statusById ? ` · by ${name(c.statusById)}` : ""}{c.statusNote ? `\n${c.statusNote}` : ""}
                    </Text>
                  ) : null}
                  {c.courseLabel ? <Row k="Course" v={c.courseLabel} /> : null}
                  <Row k="Net fees" v={rupees(c.finalFee)} />
                  <Row k="Registration paid" v={rupees(c.registrationAmount)} />
                  {m ? <Row k="Collected so far" v={rupees(m.collected)} /> : null}
                  {m && !left ? <Row k="Still to pay" v={rupees(m.outstanding)} /> : null}
                  {m && m.refunded ? <Row k="Refunded" v={`${rupees(m.refunded)}${c.refundDate ? ` on ${dateText(c.refundDate)}` : ""}`} /> : null}
                  {m && left ? <Row k="Revenue lost" v={rupees(m.lost)} /> : null}
                  <Row k="Payment" v={paymentText(c)} />
                  {c.registeredAt ? <Row k="Enrolled on" v={dateText(c.registeredAt)} /> : null}
                  {c.batchStartDate ? <Row k="Batch starts" v={dateText(c.batchStartDate)} /> : null}
                  {c.batchOrStart ? <Row k="Batch" v={c.batchOrStart} /> : null}
                  {c.financePartner ? <Row k="Finance partner" v={`${c.financePartner}${c.loanStatus ? ` · loan ${c.loanStatus}` : ""}`} /> : null}
                  {c.emiType === "FINANCE_PARTNER" && can(me, "canRecordEmi") && !left ? (
                    <Chips value={c.loanStatus} onChange={(loanStatus) => run(() => api.patch(`/conversions/${c.id}/loan`, { loanStatus }))}
                      options={[{ value: "applied", label: "Applied" }, { value: "approved", label: "Approved" }, { value: "disbursed", label: "Disbursed" }, { value: "rejected", label: "Rejected" }]} />
                  ) : null}
                  <Row k="Sales rep" v={name(c.closedById)} />
                  {(c.extra ?? []).map((x: any) => <Row key={x.fieldId} k={x.label} v={answer(x.value)} />)}
                  {c.registrationNote ? <Row k={c.noteInEmail ? "Note (in email)" : "Note (team only)"} v={c.registrationNote} /> : null}
                  {c.enrolmentOfficerId ? <Row k="Enrolment officer" v={name(c.enrolmentOfficerId)} /> : null}
                  {c.followupById ? <Row k="Follow-up sale" v={name(c.followupById)} /> : null}
                  {c.installments.length ? <Text style={{ fontWeight: "700", color: colors.text, marginTop: space(3), marginBottom: 4 }}>EMIs</Text> : null}
                  {c.installments.map((i: any, n: number) => {
                    const st = emiState(i);
                    return (
                      <View key={i.id} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Text style={{ flex: 1, color: colors.text }}>EMI {n + 1}: {rupees(i.amount)} · {dateText(i.dueDate)}</Text>
                          <Badge label={EMI_STATE[st]} tone={st === "paid" ? "success" : st === "overdue" ? "danger" : st === "cancelled" ? "neutral" : st === "part_paid" ? "warning" : "info"} />
                        </View>
                        {i.paidAmount ? <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{rupees(i.paidAmount)} paid{i.paidAt ? ` on ${dateText(i.paidAt)}` : ""}{i.paidMode ? ` by ${i.paidMode.replace("_", " ")}` : ""}</Text> : null}
                        {i.changes?.filter((x: any) => x.fromDate).map((x: any) => (
                          <Text key={x.id} style={{ color: colors.textSecondary, fontSize: 12 }}>Moved from {dateText(x.fromDate)}{x.fromAmount !== x.toAmount ? ` (was ${rupees(x.fromAmount)})` : ""}{x.reason ? `: ${x.reason}` : ""}</Text>
                        ))}
                        {can(me, "canRecordEmi") && (st === "due" || st === "overdue" || st === "part_paid") ? (
                          <Button compact kind="secondary" title="Record payment" icon="cash-outline" style={{ alignSelf: "flex-start", marginTop: 4 }}
                            onPress={() => nav.navigate("RecordPayment", { installment: i, n: n + 1 })} />
                        ) : null}
                      </View>
                    );
                  })}
                  {can(me, "canRecordEmi") && c.approvedAt && !left && c.emiType !== "FINANCE_PARTNER" && c.finalFee > c.registrationAmount ? (
                    <Button compact kind="secondary" title={c.installments.length ? "Change EMI dates or amounts" : "Set up in-house EMIs"} icon="calendar-outline" style={{ marginTop: space(2) }}
                      onPress={() => nav.navigate("EmiSchedule", { conversion: c })} />
                  ) : null}
                </>
              );
            })()}
            {e.conversion.confirmationEmailStatus ? (
              <View style={{ flexDirection: "row", alignItems: "center", marginTop: space(2), gap: 8, flexWrap: "wrap" }}>
                <Text style={{ color: e.conversion.confirmationEmailStatus === "sent" ? colors.success : colors.warning, flex: 1 }}>
                  {EMAIL_STATUS[e.conversion.confirmationEmailStatus] ?? e.conversion.confirmationEmailStatus}{e.conversion.confirmationEmailTo ? ` (${e.conversion.confirmationEmailTo})` : ""}
                </Text>
                <Button compact kind="secondary" title={e.conversion.confirmationEmailStatus === "sent" ? "Send again" : "Send email"} icon="mail-outline"
                  onPress={() => run(async () => {
                    const r = await api.post(`/conversions/${e.conversion.id}/resend-email`);
                    Alert.alert("Confirmation email", r.status === "sent" ? `Sent to ${r.to}.` : EMAIL_STATUS[r.status] ?? "Not sent");
                  })} />
              </View>
            ) : null}
            {!e.conversion.approvedAt && isManager(me) && (
              <Button style={{ marginTop: space(3) }} title="Approve enrolment" onPress={() => run(() => api.post(`/conversions/${e.conversion.id}/approve`))} />
            )}
          </Card>
        ) : open ? (
          <Button title="Registration form (enrol)" icon="ribbon-outline" onPress={() => nav.navigate("Registration", { enquiry: e })} />
        ) : null}

        {/* stage & lost */}
        {open ? (
          <View style={{ flexDirection: "row", gap: 8, marginTop: space(3) }}>
            <Button compact kind="secondary" title="On hold" style={{ flex: 1 }} onPress={() => run(() => api.post(`/enquiries/${id}/stage`, { subStatus: e.subStatus === "ON_HOLD" ? null : "ON_HOLD" }))} />
            <Button compact kind="danger" title="Mark lost" style={{ flex: 1 }} onPress={() => nav.navigate("MarkLost", { id })} />
          </View>
        ) : e.stage === "LOST" ? (
          <Card style={{ marginTop: space(3) }}>
            <Text style={{ color: colors.danger, fontWeight: "700" }}>Lost: {e.lostReason}</Text>
            {e.lostNote ? <Text style={{ marginTop: 4 }}>{e.lostNote}</Text> : null}
            <Button style={{ marginTop: space(3) }} kind="secondary" title="Re-open" onPress={() => run(() => api.post(`/enquiries/${id}/stage`, { stage: "CONTACTED" }))} />
          </Card>
        ) : null}

        {/* founder only: remove a test or wrong lead (it can be brought back from More → Deleted leads) */}
        {isFounder(me) ? (
          <Button compact kind="ghost" icon="trash-outline" title="Delete this lead" style={{ marginTop: space(4), alignSelf: "flex-start" }}
            onPress={() => Alert.alert("Delete this lead?", `${e.contact.name} will be removed from every list, report and count. You can bring it back from More → Deleted leads.`, [
              { text: "Keep", style: "cancel" },
              { text: "Delete", style: "destructive", onPress: async () => {
                try { await api.post("/enquiries/delete", { enquiryIds: [id] }); nav.goBack(); } catch (err: any) { Alert.alert("Not deleted", err.message); }
              } },
            ])} />
        ) : null}

        {e.otherEnquiries.length ? (
          <>
            <SectionTitle>Other enquiries by this person</SectionTitle>
            {e.otherEnquiries.map((o: any) => (
              <Card key={o.id} onPress={() => nav.push("Lead", { id: o.id })}>
                <Text style={{ fontWeight: "600", color: colors.text }}>{o.course?.name ?? "Course not set"}</Text>
                <Text style={{ color: colors.textSecondary }}>{new Date(o.createdAt).toLocaleDateString("en-IN")} · {o.owner?.name ?? ""}</Text>
                <View style={{ marginTop: 6 }}><StageBadge stage={o.stage} /></View>
              </Card>
            ))}
          </>
        ) : null}

        {/* notes & activity */}
        <View style={{ flexDirection: "row", gap: 8, marginTop: space(5), marginBottom: space(2) }}>
          <Button compact kind={tab === "notes" ? "primary" : "secondary"} title={`Notes (${e.notes.length})`} onPress={() => setTab("notes")} />
          <Button compact kind={tab === "activity" ? "primary" : "secondary"} title="Activity" onPress={() => setTab("activity")} />
          <View style={{ flex: 1 }} />
          <Button compact kind="ghost" title="Add note" icon="add" onPress={() => nav.navigate("AddNote", { id })} />
        </View>
        {tab === "notes" ? (e.notes.length ? e.notes.map((n: any) => (
          <Card key={n.id}>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 4 }}>
              {n.callNumber ? `Call ${n.callNumber} · ` : ""}{name(n.authorId)} · {when(n.createdAt)}
            </Text>
            <Text style={{ fontSize: 15, color: colors.text }}>{n.body}</Text>
          </Card>
        )) : <Empty text="No notes yet" />) : e.activities.map((a: any) => (
          <View key={a.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ color: colors.text }}>{a.summary}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{name(a.userId)} · {when(a.createdAt)}</Text>
          </View>
        ))}
      </ScrollView>

      {/* sticky actions */}
      {/* anyone who can open the lead can work it (owner, team, or someone with it on their call list) */}
      {true && (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, padding: space(3), paddingBottom: space(3) + insets.bottom }}>
          {showTemplates && meta ? (
            <ScrollView style={{ marginBottom: space(2), maxHeight: height * 0.55 }}>
              {group ? (
                <>
                  <Pressable accessibilityRole="button" onPress={() => setGroup(null)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10 }}>
                    <Ionicons name="chevron-back" size={18} color={colors.navy} />
                    <Text style={{ fontSize: 16, fontWeight: "700", color: colors.navy }}>{group}</Text>
                  </Pressable>
                  {meta.templateMenu.find((g) => g.items && g.name === group)?.items?.map((t) => <MenuRow key={t.key} label={t.name} onPress={() => send(t.key)} />)}
                </>
              ) : (
                <>
                  {meta.templateMenu.map((m) => <MenuRow key={m.key ?? m.name} label={m.name} more={!!m.items} onPress={() => (m.items ? setGroup(m.name) : send(m.key!))} />)}
                  <MenuRow label="Blank message" muted onPress={() => send(null)} />
                </>
              )}
            </ScrollView>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Button title="Call" icon="call" style={{ flex: 1 }} onPress={() => startCall(id, e.contact.phone, () => logCall())} />
            <Button title="WhatsApp" icon="logo-whatsapp" kind="whatsapp" style={{ flex: 1 }} onPress={() => { setGroup(null); setShowTemplates((v) => !v); }} />
            <Button title="Log" icon="create-outline" kind="secondary" onPress={logCall} />
          </View>
        </View>
      )}
    </View>
  );
}

const SESSION_STATUS: Record<string, (type: string) => string> = {
  SCHEDULED: () => "Scheduled",
  COMPLETED: (t) => (t === "DEMO_CLASS" ? "Attended" : "Visited"),
  NO_SHOW: () => "No-show", CANCELLED: () => "Cancelled", RESCHEDULED: () => "Rescheduled",
};

function confirmThen(title: string, fn: () => void) {
  Alert.alert(title, "", [{ text: "No" }, { text: "Yes", onPress: fn }]);
}

const EMI_STATE: Record<string, string> = { due: "Due", overdue: "Overdue", part_paid: "Part paid", paid: "Paid", cancelled: "Stopped" };
function emiState(i: any) {
  if (i.status === "paid" || i.status === "cancelled") return i.status;
  const ist = (d: string | Date) => new Date(new Date(d).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  if (ist(i.dueDate) < ist(new Date())) return "overdue";
  return i.status === "part_paid" ? "part_paid" : "due";
}

/** An answer to one of the founder's own fields. */
const answer = (v: unknown) => (v === true ? "Yes" : v === false ? "No" : typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)
  ? new Date(`${v}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : String(v));

function ageText(dob: string) {
  const d = new Date(`${String(dob).slice(0, 10)}T12:00:00`);
  const years = Math.floor((Date.now() - d.getTime()) / (365.25 * 86_400_000));
  return `${years} (born ${d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })})`;
}

function paymentText(c: any) {
  if (c.paymentMode === "FULL") return "Full payment";
  if (c.paymentMode === "NOT_DECIDED") return "Not decided yet";
  const n = c.emiCount ?? Number(String(c.paymentMode).replace("EMI_", ""));
  return `${n} month${n === 1 ? "" : "s"} EMI${c.emiType ? ` · ${c.emiType === "IN_HOUSE" ? "in-house" : "finance partner"}` : ""}`;
}

/** One line of the WhatsApp menu; `more` = opens a list of messages. */
function MenuRow({ label, onPress, more, muted }: { label: string; onPress: () => void; more?: boolean; muted?: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 10 }}>
      <Text style={{ flex: 1, fontSize: 16, color: muted ? colors.textSecondary : colors.text }}>{label}</Text>
      {more ? <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} /> : null}
    </Pressable>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: "row", paddingVertical: 3 }}>
      <Text style={{ width: 120, color: colors.textSecondary }}>{k}</Text>
      <Text style={{ flex: 1, color: colors.text }}>{v}</Text>
    </View>
  );
}
