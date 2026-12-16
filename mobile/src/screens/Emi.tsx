import React, { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { Alert } from "../lib/dialog";
import { Button, Card, Chips, DateField, Empty, ErrorBox, Field, Loading, SectionTitle, ymd } from "../components/ui";
import { rupees } from "../lib/format";
import { colors, space } from "../theme";

export const EXIT_REASONS = ["Financial", "Job or time", "Relocated", "Not satisfied", "Health", "Personal or family", "Unreachable", "Joined elsewhere", "Other"];
export const PAY_MODES = [{ value: "cash", label: "Cash" }, { value: "upi", label: "UPI" }, { value: "card", label: "Card" }, { value: "bank_transfer", label: "Bank transfer" }, { value: "cheque", label: "Cheque" }];
export const STATUS_LABEL: Record<string, string> = { ACTIVE: "Active", CANCELLED: "Cancelled & refunded", ABSCONDED: "Absconded" };
const num = (x: string) => Number(x.replace(/[^\d.]/g, "")) || 0;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
export const dateText = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
const lbl = { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary, marginBottom: 6 };
/** A calendar date shown in a date field: noon local time, so it never slips a day. */
const fromYmd = (s: string) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const istYmd = (d: string | Date) => new Date(new Date(d).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);

function addMonths(d: Date, n: number) {
  const t = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(d.getDate(), last));
  return t;
}

export interface EmiRow { id?: string; dueDate: Date | null; amount: string }

/** Balance split evenly in whole rupees, one a month after `start`. */
export function evenRows(balance: number, n: number, start: Date): EmiRow[] {
  if (n < 1) return [];
  const each = Math.floor(balance / n);
  return Array.from({ length: n }, (_, i) => ({ dueDate: addMonths(start, i + 1), amount: String(i === n - 1 ? Math.round(balance - each * (n - 1)) : each) }));
}
export const rowsTotal = (rows: EmiRow[]) => rows.reduce((s, r) => s + num(r.amount), 0);
export const rowsReady = (rows: EmiRow[], target: number) => rows.length > 0 && rows.every((r) => r.dueDate && num(r.amount) > 0) && Math.round(rowsTotal(rows)) === Math.round(target);
export const rowsBody = (rows: EmiRow[]) => rows.map((r) => ({ ...(r.id ? { id: r.id } : {}), dueDate: ymd(r.dueDate!), amount: num(r.amount) }));

/** Edit EMI dates and amounts; shows whether they add up to the target. */
export function EmiEditor({ rows, onChange, target, start }: { rows: EmiRow[]; onChange: (r: EmiRow[]) => void; target: number; start: Date }) {
  const total = rowsTotal(rows);
  const diff = Math.round(target - total);
  const set = (i: number, patch: Partial<EmiRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <View style={{ marginBottom: space(3) }}>
      {rows.map((r, i) => (
        <View key={r.id ?? `new-${i}`} style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <View style={{ flex: 1.4 }}><DateField label={`EMI ${i + 1} due`} value={r.dueDate} onChange={(d) => set(i, { dueDate: d })} /></View>
          <View style={{ flex: 1 }}><Field label="Amount (₹)" value={r.amount} onChangeText={(v) => set(i, { amount: v })} keyboardType="numeric" /></View>
          <Pressable onPress={() => onChange(rows.filter((_, j) => j !== i))} hitSlop={8} style={{ paddingBottom: space(5) }} accessibilityLabel={`Remove EMI ${i + 1}`}>
            <Ionicons name="close-circle-outline" size={24} color={colors.textSecondary} />
          </Pressable>
        </View>
      ))}
      <Text style={{ fontWeight: "700", color: diff === 0 ? colors.success : colors.danger, marginBottom: space(2) }}>
        {diff === 0 ? `EMIs add up to ${inr(target)}` : `EMIs add up to ${inr(total)}: ${diff > 0 ? `${inr(diff)} short` : `${inr(-diff)} too much`} (should be ${inr(target)})`}
      </Text>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        {rows.length < 12 ? <Button compact kind="secondary" title="Add EMI" icon="add" onPress={() => onChange([...rows, { dueDate: addMonths(rows[rows.length - 1]?.dueDate ?? start, rows.length ? 1 : 1), amount: diff > 0 ? String(diff) : "" }])} /> : null}
        <Button compact kind="ghost" title="Split evenly" icon="git-compare-outline" onPress={() => onChange(evenRows(target, Math.max(1, rows.length), start).map((r, i) => ({ ...r, id: rows[i]?.id })))} />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------
function FormShell({ children, onSave, saveLabel, disabled, kind }: { children: React.ReactNode; onSave: () => Promise<unknown>; saveLabel: string; disabled?: boolean; kind?: "primary" | "danger" }) {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(12) + insets.bottom, maxWidth: 640, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <ErrorBox message={error} />
        {children}
        <Button title={saveLabel} kind={kind} loading={busy} disabled={disabled} style={{ marginTop: space(2) }}
          onPress={async () => { setBusy(true); setError(null); try { await onSave(); nav.goBack(); } catch (e: any) { setError(e.message); } finally { setBusy(false); } }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Change the unpaid EMIs of an enrolment (or put a full-payment enrolment on in-house EMIs). */
export function EmiScheduleScreen() {
  const { conversion: c } = useRoute<any>().params;
  const fixed = c.installments.filter((i: any) => i.status === "paid" || i.status === "part_paid");
  const fixedTotal = fixed.reduce((s: number, i: any) => s + i.amount, 0) / 100;
  const target = (c.finalFee - c.registrationAmount) / 100 - fixedTotal;
  const start = c.registeredAt ? new Date(c.registeredAt) : new Date();
  const editable = c.installments.filter((i: any) => i.status === "due");
  const [rows, setRows] = useState<EmiRow[]>(editable.length
    ? editable.map((i: any) => ({ id: i.id, dueDate: fromYmd(istYmd(i.dueDate)), amount: String(i.amount / 100) }))
    : evenRows(target, 3, fixed.length ? new Date(fixed[fixed.length - 1].dueDate) : start));
  const [reason, setReason] = useState("");
  return (
    <FormShell saveLabel="Save EMI schedule" disabled={!rowsReady(rows, target)}
      onSave={() => api.put(`/conversions/${c.id}/schedule`, { items: rowsBody(rows), reason: reason.trim() || undefined })}>
      {fixed.length ? (
        <Card>
          <Text style={{ color: colors.textSecondary }}>Already paid or part paid (not changed here):</Text>
          {fixed.map((i: any) => <Text key={i.id} style={{ color: colors.text }}>{rupees(i.amount)} due {dateText(i.dueDate)} · {rupees(i.paidAmount)} paid</Text>)}
        </Card>
      ) : null}
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>Balance to schedule: {inr(target)}. Changed dates are kept in each EMI's history.</Text>
      <EmiEditor rows={rows} onChange={setRows} target={target} start={start} />
      <Field label="Reason for the change (optional)" value={reason} onChangeText={setReason} placeholder="e.g. Student asked to move the date" />
    </FormShell>
  );
}

/** Record money received against an EMI. */
export function RecordPaymentScreen() {
  const { installment: i, n } = useRoute<any>().params;
  const left = (i.amount - i.paidAmount) / 100;
  const [amount, setAmount] = useState(String(left));
  const [date, setDate] = useState<Date | null>(new Date());
  const [mode, setMode] = useState<string | null>(null);
  return (
    <FormShell saveLabel="Record payment" disabled={!num(amount) || num(amount) > left || !date || !mode}
      onSave={() => api.post(`/installments/${i.id}/payment`, { amount: num(amount), date: ymd(date!), mode })}>
      <Text style={{ fontSize: 16, color: colors.text, marginBottom: space(3) }}>EMI {n}: {rupees(i.amount)} due {dateText(i.dueDate)}{i.paidAmount ? ` · ${rupees(i.paidAmount)} already paid` : ""}</Text>
      <Field label="Amount received (₹)" value={amount} onChangeText={setAmount} keyboardType="numeric" />
      {num(amount) > left ? <Text style={{ color: colors.danger, marginTop: -6, marginBottom: space(3) }}>Only {inr(left)} is left on this EMI</Text> : null}
      {num(amount) > 0 && num(amount) < left ? <Text style={{ color: colors.textSecondary, marginTop: -6, marginBottom: space(3) }}>Part payment: {inr(left - num(amount))} stays due</Text> : null}
      <DateField label="Paid on" value={date} onChange={setDate} />
      <Text style={lbl}>Paid by</Text>
      <Chips value={mode} onChange={setMode} options={PAY_MODES} />
    </FormShell>
  );
}

/** Cancelled & refunded, absconded, or back to active. */
export function EnrolmentStatusScreen() {
  const { conversion: c, collected } = useRoute<any>().params;
  const [status, setStatus] = useState<string>(c.status === "ACTIVE" ? "CANCELLED" : "ACTIVE");
  const [date, setDate] = useState<Date | null>(new Date());
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [refund, setRefund] = useState("");
  const [refundDate, setRefundDate] = useState<Date | null>(new Date());
  const kept = collected / 100 - (status === "CANCELLED" ? num(refund) : 0);
  const lost = Math.max(0, c.finalFee / 100 - kept);
  const options = [
    ...(c.status !== "ACTIVE" ? [{ value: "ACTIVE", label: "Back to active" }] : []),
    ...(c.status !== "CANCELLED" ? [{ value: "CANCELLED", label: "Cancelled & refunded" }] : []),
    ...(c.status !== "ABSCONDED" ? [{ value: "ABSCONDED", label: "Absconded" }] : []),
  ];
  const ready = status === "ACTIVE" || (!!reason && !!date && (status !== "CANCELLED" || !num(refund) || !!refundDate) && num(refund) <= collected / 100);
  return (
    <FormShell saveLabel={status === "ACTIVE" ? "Make active again" : "Save"} kind={status === "ACTIVE" ? "primary" : "danger"} disabled={!ready}
      onSave={() => api.post(`/conversions/${c.id}/status`, status === "ACTIVE" ? { status } : {
        status, date: ymd(date!), reason, note: note.trim() || null,
        refundAmount: status === "CANCELLED" ? num(refund) : null, refundDate: status === "CANCELLED" && num(refund) ? ymd(refundDate!) : null,
      })}>
      <Text style={{ color: colors.textSecondary, marginBottom: space(2) }}>Now: {STATUS_LABEL[c.status]}</Text>
      <Chips value={status} onChange={setStatus} options={options} />
      {status === "ACTIVE" ? (
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>The stopped EMIs start again.</Text>
      ) : (
        <>
          <DateField label={status === "CANCELLED" ? "Date of cancellation" : "Date they stopped coming"} value={date} onChange={setDate} />
          <Text style={lbl}>Reason</Text>
          <Chips value={reason} onChange={setReason} options={EXIT_REASONS.map((r) => ({ value: r, label: r }))} />
          <Field label="Note (optional)" value={note} onChangeText={setNote} multiline />
          {status === "CANCELLED" ? (
            <>
              <Field label="Refund amount (₹)" value={refund} onChangeText={setRefund} keyboardType="numeric" />
              {num(refund) > collected / 100 ? <Text style={{ color: colors.danger, marginTop: -6, marginBottom: space(3) }}>More than the {inr(collected / 100)} collected</Text> : null}
              {num(refund) ? <DateField label="Refund date" value={refundDate} onChange={setRefundDate} /> : null}
            </>
          ) : null}
          <Card>
            <Text style={{ color: colors.text }}>Collected: {inr(collected / 100)}{status === "CANCELLED" && num(refund) ? ` · refunded ${inr(num(refund))}` : ""}</Text>
            <Text style={{ color: colors.danger, fontWeight: "700", marginTop: 4 }}>Revenue lost: {inr(lost)}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 4 }}>EMIs not yet paid are stopped.</Text>
          </Card>
        </>
      )}
    </FormShell>
  );
}

// ---------------------------------------------------------------------------------------
/** Overdue EMIs, due this week, and collected this month, for the leads I can see. */
export function CollectionsScreen() {
  const nav = useNavigation<any>();
  const [tab, setTab] = useState<string>("overdue");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setError(null); setData(await api.get("/collections")); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!data) return error ? <View style={{ padding: space(4) }}><ErrorBox message={error} /></View> : <Loading />;
  const list = tab === "overdue" ? data.overdue : tab === "week" ? data.dueThisWeek : data.collectedThisMonth;
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <ErrorBox message={error} />
      <View style={{ flexDirection: "row", gap: 8, marginBottom: space(3) }}>
        {[
          { k: "overdue", label: "Overdue", v: data.totals.overdue, tone: colors.danger, count: data.overdue.length },
          { k: "week", label: "Due in 7 days", v: data.totals.dueThisWeek, tone: colors.navy, count: data.dueThisWeek.length },
          { k: "month", label: "Collected this month", v: data.totals.collectedThisMonth, tone: colors.success, count: data.collectedThisMonth.length },
        ].map((t) => (
          <Pressable key={t.k} onPress={() => setTab(t.k)} style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 10, padding: space(3), borderWidth: 2, borderColor: tab === t.k ? t.tone : colors.border }}>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{t.label}</Text>
            <Text style={{ color: t.tone, fontSize: 17, fontWeight: "800" }}>{rupees(t.v)}</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{t.count} EMI{t.count === 1 ? "" : "s"}</Text>
          </Pressable>
        ))}
      </View>
      {list.length ? list.map((i: any) => (
        <Card key={`${tab}-${i.id}`} onPress={() => nav.navigate("Lead", { id: i.enquiryId })}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={{ fontWeight: "700", color: colors.text, flex: 1 }}>{i.student}</Text>
            <Text style={{ fontWeight: "700", color: tab === "overdue" ? colors.danger : tab === "month" ? colors.success : colors.text }}>{rupees(tab === "month" ? i.paidAmount : i.left)}</Text>
          </View>
          <Text style={{ color: colors.textSecondary }}>{i.course} · {i.counsellor}</Text>
          <Text style={{ color: tab === "overdue" ? colors.danger : colors.textSecondary, fontSize: 13 }}>
            {tab === "month" ? `Paid ${dateText(i.paidAt)}${i.paidMode ? ` by ${i.paidMode.replace("_", " ")}` : ""}` : `Due ${dateText(i.dueDate)}${i.daysLate ? ` · ${i.daysLate} day${i.daysLate === 1 ? "" : "s"} late` : ""}${i.paidAmount ? ` · ${rupees(i.paidAmount)} paid` : ""}`}
          </Text>
        </Card>
      )) : <Empty text={tab === "overdue" ? "Nothing overdue" : tab === "week" ? "Nothing due in the next 7 days" : "Nothing collected yet this month"} />}
    </ScrollView>
  );
}
