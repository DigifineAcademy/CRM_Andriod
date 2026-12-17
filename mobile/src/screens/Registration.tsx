import React, { useCallback, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Alert } from "../lib/dialog";
import { Button, Card, Chips, DateField, Empty, ErrorBox, Field, Loading, SectionTitle, Select, ymd } from "../components/ui";
import { RangePicker, type Range } from "../components/RangePicker";
import { CourseMulti, ExtraFields, extraBody, extraReady, PersonFields, personBody, personFromLead, useExtraFields, type ExtraValues, type Person } from "./VisitorForms";
import { colors, space } from "../theme";
import { EmiEditor, evenRows, rowsBody, rowsReady, type EmiRow } from "./Emi";

const num = (x: string) => Number(x.replace(/[^\d.]/g, "")) || 0;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const lbl = { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary, marginBottom: 6 };
const PLAN = [{ value: "0", label: "Full payment" }, ...Array.from({ length: 12 }, (_, i) => ({ value: String(i + 1), label: `${i + 1} month${i ? "s" : ""} EMI` }))];
const MODES = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "card", label: "Card" }, { value: "bank_transfer", label: "Bank transfer" }, { value: "cheque", label: "Cheque" }];
export const EMAIL_STATUS: Record<string, string> = {
  sent: "Confirmation email sent", failed: "Confirmation email failed", not_set_up: "Email not set up on the server yet", no_email: "No email address",
};

/** Filled at enrolment: student details, fees and payment plan. Sends the confirmation email. */
export function RegistrationScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { meta, me } = useSession();
  const { enquiry: e } = useRoute<any>().params;
  const [p, setP] = useState<Person>(personFromLead(e));
  const programs = (meta?.courses ?? []).filter((c) => c.group !== "General enquiry");
  const [courseMode, setCourseMode] = useState<string>("one");
  const [courseId, setCourseId] = useState<string | null>(programs.some((c) => c.id === e.courseId) ? e.courseId : null);
  const [comboIds, setComboIds] = useState<string[]>([]);
  const [customCourse, setCustomCourse] = useState("");
  const [note, setNote] = useState("");
  const [noteHidden, setNoteHidden] = useState(false);
  const extraFields = useExtraFields("registration");
  const [extra, setExtra] = useState<ExtraValues>({});
  const [salesRep, setSalesRep] = useState<string | null>(e.ownerId ?? me?.id ?? null);
  const [officer, setOfficer] = useState<string | null>(me?.id ?? null);
  const [date, setDate] = useState<Date | null>(new Date());
  const courseFee = (id: string | null) => { const f = (meta?.courses.find((c) => c.id === id) as any)?.defaultFee; return f ? String(Math.round(f / 100)) : ""; };
  const [fees, setFees] = useState(courseFee(e.courseId));
  const [discount, setDiscount] = useState("");
  const [paid, setPaid] = useState("");
  const [mode, setMode] = useState<string | null>(null);
  const [plan, setPlan] = useState("0");
  const [through, setThrough] = useState<string | null>(null);
  const [partner, setPartner] = useState("");
  const [loan, setLoan] = useState<string | null>("applied");
  const [batchDate, setBatchDate] = useState<Date | null>(null);
  const [batch, setBatch] = useState("");
  const [followup, setFollowup] = useState<string | null>(null);
  const [rows, setRows] = useState<EmiRow[]>([]);
  const [rowsEdited, setRowsEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scroll = React.useRef<any>(null);

  const net = Math.max(0, num(fees) - num(discount));
  const balance = Math.max(0, net - num(paid));
  const months = Number(plan);
  // in-house EMIs: pre-filled evenly, one a month after enrolment, until someone edits them
  React.useEffect(() => {
    if (!rowsEdited) setRows(months && through === "IN_HOUSE" && balance > 0 ? evenRows(balance, months, date ?? new Date()) : []);
  }, [months, through, balance, date, rowsEdited]);
  const courseReady = courseMode === "one" ? !!courseId : courseMode === "combo" ? comboIds.length >= 2 : !!customCourse.trim();
  const ready = courseReady && extraReady(extraFields, extra) && !!salesRep && !!officer && num(fees) > 0 && !!p.email.trim() && !!p.firstName.trim() && !!p.lastName.trim()
    && num(paid) <= net && (!months || (!!through && (through === "IN_HOUSE" ? rowsReady(rows, balance) : !!partner.trim())));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post(`/enquiries/${e.id}/registration`, {
        ...personBody(p),
        courseId: courseMode === "one" ? courseId : null, courseIds: courseMode === "combo" ? comboIds : null, customCourse: courseMode === "custom" ? customCourse.trim() : null,
        note: note.trim() || null, noteInEmail: !noteHidden, extra: extraBody(extraFields, extra),
        salesRepId: salesRep, enrolmentOfficerId: officer, enrolmentDate: date ? ymd(date) : undefined,
        fees: num(fees), discount: num(discount), registrationAmount: num(paid), registrationMode: mode,
        emiMonths: months, emiThrough: months ? through : null, financePartner: through === "FINANCE_PARTNER" ? partner.trim() : null,
        loanStatus: through === "FINANCE_PARTNER" ? loan : null, batchStartDate: batchDate ? ymd(batchDate) : null, batchName: batch.trim() || null,
        followupById: followup, emiSchedule: months && through === "IN_HOUSE" ? rowsBody(rows) : null,
      });
      const mail = r.email.status === "sent" ? `Confirmation email sent to ${r.email.to}.` : `${EMAIL_STATUS[r.email.status] ?? "Email not sent"}. You can send it again from the lead.`;
      Alert.alert(r.pendingApproval ? "Sent for approval" : "Enrolled", `${r.pendingApproval ? "A manager will approve the enrolment. " : ""}${mail}`);
      nav.goBack();
    } catch (err: any) {
      setError(err.message);
      scroll.current?.scrollTo({ y: 0, animated: true }); // the message is at the top of a long form
    } finally { setBusy(false); }
  };

  if (!meta) return <Loading />;
  const staff = meta.team.map((u) => ({ value: u.id, label: u.name }));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) + insets.bottom, maxWidth: 640, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <ErrorBox message={error} />
        <SectionTitle>Student</SectionTitle>
        <PersonFields value={p} onChange={setP} emailLabel="Email address (the confirmation is sent here)" />
        <SectionTitle>Enrolment</SectionTitle>
        <Text style={lbl}>Course enrolled for</Text>
        <Chips value={courseMode} onChange={setCourseMode} options={[{ value: "one", label: "One course" }, { value: "combo", label: "Combo" }, { value: "custom", label: "Custom" }]} />
        {courseMode === "one" ? (
          <Select label="Course" value={courseId} onChange={(v) => { setCourseId(v); if (!fees) setFees(courseFee(v)); }}
            options={programs.map((c) => ({ value: c.id, label: `${c.name} (${c.group})` }))} />
        ) : courseMode === "combo" ? (
          <>
            <CourseMulti courses={programs} value={comboIds} onChange={setComboIds} label="Tick every course in the combo" />
            {comboIds.length === 1 ? <Text style={{ color: colors.warning, marginTop: -8, marginBottom: space(3) }}>Tick at least two courses for a combo</Text> : null}
          </>
        ) : (
          <Field label="Custom course (type it)" value={customCourse} onChangeText={setCustomCourse} placeholder="e.g. Photoshop and Illustrator, 8 weeks" />
        )}
        <Select label="Sales representative (gets the sale)" value={salesRep} onChange={setSalesRep} options={staff} />
        <Select label="Enrolment officer name" value={officer} onChange={setOfficer} options={staff} />
        <DateField label="Date of enrolment" value={date} onChange={setDate} />
        <SectionTitle>Fees</SectionTitle>
        <Field label="Fees (₹)" value={fees} onChangeText={setFees} keyboardType="numeric" />
        <Field label="Discount (₹, optional)" value={discount} onChangeText={setDiscount} keyboardType="numeric" />
        <Field label="Net fees (₹, worked out: Fees − Discount)" value={inr(net)} editable={false} style={{ fontWeight: "700", color: colors.navy }} />
        <Field label="Registration amount paid (₹)" value={paid} onChangeText={setPaid} keyboardType="numeric" />
        <Text style={lbl}>Paid by</Text>
        <Chips value={mode} onChange={setMode} options={MODES} />
        <Field label="Balance (₹, worked out: Net fees − Registration amount paid)" value={inr(balance)} editable={false} style={{ fontWeight: "700", color: colors.navy }} />
        {num(paid) > net ? <Text style={{ color: colors.danger, marginTop: -6, marginBottom: space(3) }}>The registration amount is more than the net fees</Text> : null}
        <Select label="Payment plan (full payment, or up to 12 months EMI)" value={plan} onChange={setPlan} options={PLAN} />
        {months ? (
          <>
            <Text style={lbl}>In-house or finance partner</Text>
            <Chips value={through} onChange={setThrough} options={[{ value: "IN_HOUSE", label: "In-house" }, { value: "FINANCE_PARTNER", label: "Finance partner" }]} />
            {through === "IN_HOUSE" ? (
              <>
                <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>EMI dates and amounts: pre-filled one a month after enrolment; change any of them.</Text>
                <EmiEditor rows={rows} onChange={(r) => { setRows(r); setRowsEdited(true); }} target={balance} start={date ?? new Date()} />
                {rowsEdited ? <Button compact kind="ghost" title="Start again from the plan" onPress={() => setRowsEdited(false)} style={{ alignSelf: "flex-start", marginBottom: space(3) }} /> : null}
              </>
            ) : null}
            {through === "FINANCE_PARTNER" ? (
              <>
                <Field label="Finance partner name" value={partner} onChangeText={setPartner} />
                <Text style={lbl}>Loan status</Text>
                <Chips value={loan} onChange={setLoan} options={[{ value: "applied", label: "Applied" }, { value: "approved", label: "Approved" }, { value: "disbursed", label: "Disbursed" }, { value: "rejected", label: "Rejected" }]} />
              </>
            ) : null}
          </>
        ) : null}
        <SectionTitle>More (optional)</SectionTitle>
        <DateField label="Batch start date" value={batchDate} onChange={setBatchDate} placeholder="Pick the batch start date" />
        <Field label="Batch name" value={batch} onChangeText={setBatch} placeholder="e.g. Weekend batch, Vashi" />
        <Select label="Follow-up credit to" value={followup} onChange={setFollowup} placeholder="Nobody else"
          options={meta.team.filter((u) => u.id !== salesRep).map((u) => ({ value: u.id, label: u.name }))} />
        {extraFields.length ? <><SectionTitle>More details</SectionTitle><ExtraFields fields={extraFields} value={extra} onChange={setExtra} /></> : null}
        <SectionTitle>Note</SectionTitle>
        <Field label="Note (optional): anything discussed or agreed" value={note} onChangeText={setNote} multiline placeholder="e.g. Weekend batch, laptop arranged by the student" />
        {note.trim() ? (
          <Pressable onPress={() => setNoteHidden(!noteHidden)} style={{ flexDirection: "row", alignItems: "center", marginTop: -4, marginBottom: space(3) }} accessibilityRole="checkbox" accessibilityState={{ checked: noteHidden }}>
            <Ionicons name={noteHidden ? "checkbox" : "square-outline"} size={24} color={noteHidden ? colors.navy : colors.textSecondary} />
            <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text, flex: 1 }}>Don't include this note in the student's email</Text>
          </Pressable>
        ) : null}
        {note.trim() ? <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: space(3) }}>{noteHidden ? "Kept on the lead for the team only." : "Shown in the confirmation email, and kept on the lead."}</Text> : null}
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>Saving marks the lead Enrolled and emails the confirmation to the student.</Text>
        <Button title={me?.role === "SALES_INTERN" ? "Submit for approval" : "Save and enrol"} icon="ribbon-outline" loading={busy} disabled={!ready} onPress={save} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ---------------------------------------------------------------------------------------
/** Who our visitors are, and which kinds of visitor enrol. */
export function AudienceScreen() {
  const [range, setRange] = useState<Range | null>(null);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!range) return;
    try { setError(null); setData(await api.get(`/reports/audience?${range.query}`)); } catch (e: any) { setError(e.message); }
  }, [range]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <RangePicker initial="90" onChange={setRange} />
      <ErrorBox message={error} />
      {!data ? <Loading /> : !data.totals.visitors ? <Empty text="No visitor forms in this period" /> : (
        <>
          <Card>
            <Text style={{ fontSize: 16, color: colors.text }}>
              <Text style={{ fontWeight: "800" }}>{data.totals.visitors}</Text> visitors · <Text style={{ fontWeight: "800" }}>{data.totals.enrolled}</Text> enrolled · <Text style={{ fontWeight: "800" }}>{data.totals.rate}%</Text> visit-to-enrolment
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>From visitor forms. Each person counts once, with their latest visit.</Text>
          </Card>
          {data.groups.map((g: any) => {
            const max = Math.max(...g.rows.map((r: any) => r.visitors), 1);
            return (
              <Card key={g.key}>
                <Text style={{ fontWeight: "700", color: colors.text, marginBottom: space(2) }}>{g.label}</Text>
                <View style={{ flexDirection: "row", marginBottom: 4 }}>
                  <Text style={{ flex: 1 }} />
                  <Text style={{ width: 64, textAlign: "right", color: colors.textSecondary, fontSize: 12 }}>Visitors</Text>
                  <Text style={{ width: 64, textAlign: "right", color: colors.textSecondary, fontSize: 12 }}>Enrolled</Text>
                  <Text style={{ width: 48, textAlign: "right", color: colors.textSecondary, fontSize: 12 }}>Rate</Text>
                </View>
                {g.rows.map((r: any) => (
                  <View key={r.value} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ flex: 1, color: r.value === "Not given" ? colors.textSecondary : colors.text }} numberOfLines={1}>{r.value}</Text>
                      <Text style={{ width: 64, textAlign: "right", color: colors.text, fontVariant: ["tabular-nums"] }}>{r.visitors}</Text>
                      <Text style={{ width: 64, textAlign: "right", color: colors.text, fontVariant: ["tabular-nums"] }}>{r.enrolled}</Text>
                      <Text style={{ width: 48, textAlign: "right", color: colors.text, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{r.rate}%</Text>
                    </View>
                    <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.navyTint, marginTop: 4, width: `${(r.visitors / max) * 100}%` }} />
                  </View>
                ))}
              </Card>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}
