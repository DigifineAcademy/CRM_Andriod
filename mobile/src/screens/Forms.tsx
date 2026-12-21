import React, { useState } from "react";
import { KeyboardAvoidingView, ScrollView, Text, View, Platform } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Button, Chips, DateField, DateTimeField, ErrorBox, Field, Select, ymd } from "../components/ui";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SOURCE_LABEL, TASK_LABEL } from "../lib/format";
import { lastDial, requestCallLog } from "../lib/actions";
import { callLogAllowed, callLogAvailable, lastCallTo, type PhoneCall } from "../../modules/call-log";

/** "3 min 12 s", "45 s". */
const callLength = (sec: number) => (sec >= 60 ? `${Math.floor(sec / 60)} min${sec % 60 ? ` ${sec % 60} s` : ""}` : `${sec} s`);
import { colors, space } from "../theme";

/** Shared shell: scrollable form, error box, save button; goes back on success. */
function Form({ children, onSave, saveLabel = "Save", disabled, kind }: {
  children: React.ReactNode; onSave: () => Promise<unknown>; saveLabel?: string; disabled?: boolean; kind?: "primary" | "danger";
}) {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(10) + insets.bottom }} keyboardShouldPersistTaps="handled">
        <ErrorBox message={error} />
        {children}
        <Button title={saveLabel} kind={kind} loading={busy} disabled={disabled} style={{ marginTop: space(2) }}
          onPress={async () => {
            setBusy(true); setError(null);
            try { await onSave(); nav.goBack(); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
          }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const inHours = (h: number) => { const d = new Date(Date.now() + h * 3600_000); d.setMinutes(0, 0, 0); return d; };
const tomorrowAt = (h: number) => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(h, 0, 0, 0); return d; };

const NEXT_TYPES = ["CALLBACK", "FEE_DISCUSSION", "SEND_DETAILS", "OTHER"] as const;

/** Who makes this one call: the lead's owner as usual, or a colleague covering it. The lead itself stays with its owner. */
export function WhoCalls({ value, onChange, label = "Who makes this call" }: { value: string; onChange: (id: string) => void; label?: string }) {
  const { meta } = useSession();
  return (
    <>
      <Select label={label} value={value} onChange={onChange}
        options={[{ value: "", label: "The lead's owner (as usual)" }, ...(meta?.team ?? []).map((u) => ({ value: u.id, label: u.name }))]} />
      {value ? <Text style={{ color: colors.textSecondary, marginTop: -space(2), marginBottom: space(3) }}>Only this call goes to them; the lead stays with its owner.</Text> : null}
    </>
  );
}

// ---------------------------------------------------------------------------------------
export function LogCallScreen() {
  const { id } = useRoute<any>().params;
  const [outcome, setOutcome] = useState<string>("CONNECTED");
  // how long the call lasted: from the Android call log when allowed, otherwise typed (optional)
  const dial = lastDial.get(id);
  const [phoneCall, setPhoneCall] = useState<PhoneCall | null>(null);
  const [allowed, setAllowed] = useState(callLogAllowed());
  const [minutes, setMinutes] = useState("");
  const findCall = React.useCallback(async () => {
    if (!dial || !callLogAvailable() || !callLogAllowed()) return;
    // the phone can take a moment to write the call to its log
    for (let i = 0; i < 3; i++) {
      const c = await lastCallTo(dial.phone, dial.at - 15_000);
      if (c && c.type === "outgoing") {
        setPhoneCall(c);
        if (c.seconds === 0) setOutcome((o) => (o === "CONNECTED" ? "NO_ANSWER" : o));
        return;
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  }, [dial]);
  React.useEffect(() => { void findCall(); }, [findCall]);
  const typedSeconds = minutes.trim() ? Math.round(Number(minutes.replace(",", ".")) * 60) : null;
  const [note, setNote] = useState("");
  const [nextType, setNextType] = useState<string | null>("CALLBACK");
  const [nextAt, setNextAt] = useState<Date | null>(tomorrowAt(11));
  const [nextBy, setNextBy] = useState("");
  const connected = outcome === "CONNECTED";
  return (
    <Form saveLabel="Save call" disabled={connected && !note.trim()}
      onSave={() => api.post(`/enquiries/${id}/calls`, {
        outcome, note: note.trim() || undefined,
        next: connected && nextType && nextAt ? { type: nextType, dueAt: nextAt.toISOString(), assigneeId: nextBy || undefined } : undefined,
        ...(phoneCall ? { durationSeconds: phoneCall.seconds, durationSource: "phone", startedAt: new Date(phoneCall.startedAt).toISOString() }
          : typedSeconds != null && Number.isFinite(typedSeconds) && typedSeconds >= 0 ? { durationSeconds: typedSeconds, durationSource: "typed" } : {}),
      })}>
      {phoneCall ? (
        <View style={{ backgroundColor: colors.successBg, borderRadius: 10, padding: space(3), marginBottom: space(3) }}>
          <Text style={{ color: colors.success, fontWeight: "700" }}>{phoneCall.seconds ? `Call lasted ${callLength(phoneCall.seconds)}` : "The call was not answered (0 s)"}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>From your phone's call log</Text>
        </View>
      ) : Platform.OS === "android" && callLogAvailable() && !allowed ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: space(3), marginBottom: space(3) }}>
          <Text style={{ color: colors.text }}>Allow the call log, and the CRM fills in how long each call lasted.</Text>
          <Button compact kind="secondary" title="Allow" style={{ alignSelf: "flex-start", marginTop: space(2) }}
            onPress={async () => { const ok = await requestCallLog(); setAllowed(ok); if (ok) void findCall(); }} />
        </View>
      ) : null}
      <Text style={lbl}>How did the call go?</Text>
      <Chips value={outcome} onChange={setOutcome} options={[
        { value: "CONNECTED", label: "Spoke to them" }, { value: "NO_ANSWER", label: "No answer" }, { value: "BUSY", label: "Busy" },
        { value: "SWITCHED_OFF", label: "Switched off" }, { value: "WRONG_NUMBER", label: "Wrong number" },
      ]} />
      {!phoneCall && !(Platform.OS === "android" && callLogAvailable() && allowed && dial) ? (
        <Field label="How long was the call? (minutes, optional)" value={minutes} onChangeText={setMinutes} keyboardType="decimal-pad" placeholder="e.g. 4" />
      ) : null}
      <Field label={connected ? "What did they say? (required)" : "Note (optional)"} value={note} onChangeText={setNote} multiline
        placeholder="Interest, course, budget, objections, when they can visit" />
      {connected ? (
        <>
          <Text style={lbl}>Next step</Text>
          <Chips value={nextType} onChange={setNextType} options={NEXT_TYPES.map((t) => ({ value: t, label: TASK_LABEL[t] }))} />
          <DateTimeField label="When" value={nextAt} onChange={setNextAt} />
          <WhoCalls value={nextBy} onChange={setNextBy} />
          <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>To book a visit or demo, save this call and use Book visit / Book demo on the lead.</Text>
        </>
      ) : (
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>A retry call is added for 2 hours from now.</Text>
      )}
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function AddTaskScreen() {
  const { id } = useRoute<any>().params;
  const [type, setType] = useState<string>("CALLBACK");
  const [at, setAt] = useState<Date | null>(inHours(2));
  const [title, setTitle] = useState("");
  const [by, setBy] = useState("");
  return (
    <Form disabled={!at} onSave={() => api.post(`/enquiries/${id}/tasks`, { type, dueAt: at!.toISOString(), title: title.trim() || undefined, assigneeId: by || undefined })}>
      <Text style={lbl}>Type</Text>
      <Chips value={type} onChange={setType} options={NEXT_TYPES.map((t) => ({ value: t, label: TASK_LABEL[t] }))} />
      <DateTimeField label="When" value={at} onChange={setAt} />
      <Field label="Title (optional)" value={title} onChangeText={setTitle} placeholder={TASK_LABEL[type]} />
      <WhoCalls value={by} onChange={setBy} />
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function BookSessionScreen() {
  const { id, kind, branchId: defaultBranch, mode: defaultMode } = useRoute<any>().params;
  const { meta } = useSession();
  const demo = kind === "demo";
  const [type, setType] = useState<string>(demo ? "DEMO_CLASS" : "CAMPUS_VISIT");
  const [mode, setMode] = useState<string>(defaultMode === "ONLINE" ? "ONLINE" : "OFFLINE");
  const [at, setAt] = useState<Date | null>(tomorrowAt(11));
  const [branchId, setBranchId] = useState<string | null>(defaultBranch ?? meta?.branches[0]?.id ?? null);
  const [link, setLink] = useState("");
  const online = mode === "ONLINE" || type === "COUNSELLING_CALL";
  return (
    <Form saveLabel={demo ? "Book demo" : "Book visit"} disabled={!at}
      onSave={() => api.post(`/enquiries/${id}/sessions`, {
        type, mode: type === "COUNSELLING_CALL" ? "ONLINE" : mode, scheduledAt: at!.toISOString(),
        branchId: online ? null : branchId, meetingLink: link.trim() || null,
      })}>
      {!demo && (
        <>
          <Text style={lbl}>Type</Text>
          <Chips value={type} onChange={setType} options={[{ value: "CAMPUS_VISIT", label: "Campus visit" }, { value: "COUNSELLING_CALL", label: "Counselling call" }]} />
        </>
      )}
      {demo && (
        <>
          <Text style={lbl}>Demo mode</Text>
          <Chips value={mode} onChange={setMode} options={[{ value: "OFFLINE", label: "Offline class" }, { value: "ONLINE", label: "Live online" }]} />
        </>
      )}
      <DateTimeField label="When" value={at} onChange={setAt} />
      {!online && meta ? (
        <Select label="Branch" value={branchId} onChange={setBranchId} options={meta.branches.map((b) => ({ value: b.id, label: b.name }))} />
      ) : (
        <Field label="Meeting link (optional)" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" placeholder="https://meet.google.com/..." />
      )}
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>Reminder steps with a WhatsApp message are added for the day before and 2 hours before.</Text>
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function CompleteSessionScreen() {
  const { session } = useRoute<any>().params;
  const [feedback, setFeedback] = useState("");
  const demo = session.type === "DEMO_CLASS";
  return (
    <Form saveLabel={demo ? "Mark demo completed" : "Mark visited"}
      onSave={() => api.patch(`/sessions/${session.id}`, { status: "COMPLETED", feedback: feedback.trim() || undefined })}>
      <Field label="How did it go? (optional)" value={feedback} onChangeText={setFeedback} multiline placeholder="Questions asked, fee discussed, decision timeline" />
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
        {demo ? "A decision call is added for the next working day at 11:00." : "A follow-up call is added for the next working day at 11:00."}
      </Text>
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function ConvertScreen() {
  const { id, courseId: defaultCourse } = useRoute<any>().params;
  const { meta, me } = useSession();
  const [courseId, setCourseId] = useState<string | null>(defaultCourse ?? null);
  const [batchDate, setBatchDate] = useState<Date | null>(null);
  const [batch, setBatch] = useState("");
  const [fee, setFee] = useState("");
  const [discount, setDiscount] = useState("");
  const [reg, setReg] = useState("");
  const [regDate, setRegDate] = useState<Date | null>(new Date());
  const [payment, setPayment] = useState<string>("FULL");
  const [emiType, setEmiType] = useState<string | null>(null);
  const [followupBy, setFollowupBy] = useState<string | null>(null);
  const num = (x: string) => Number(x.replace(/[^\d.]/g, "")) || 0;
  const final = Math.max(0, num(fee) - num(discount));
  const emiCount = payment.startsWith("EMI_") ? Number(payment.slice(4)) : null;
  const perEmi = emiCount ? Math.round((final - num(reg)) / emiCount) : 0;
  return (
    <Form saveLabel={me?.role === "SALES_INTERN" ? "Submit for approval" : "Mark enrolled"} disabled={!courseId || !num(fee) || (!!emiCount && !emiType)}
      onSave={() => api.post(`/enquiries/${id}/conversion`, {
        courseId, batchStartDate: batchDate ? ymd(batchDate) : null, batchOrStart: batch.trim() || undefined,
        feeAgreed: num(fee), discount: num(discount),
        paymentMode: emiCount ? "EMI" : payment, emiCount, emiType: emiCount ? emiType : null,
        registrationAmount: num(reg), registeredAt: regDate ? regDate.toISOString() : undefined, followupById: followupBy,
      })}>
      {meta && <Select label="Course taken" value={courseId} onChange={setCourseId} options={meta.courses.map((c) => ({ value: c.id, label: c.name }))} />}
      <DateField label="Batch start date" value={batchDate} onChange={setBatchDate} placeholder="Pick the batch start date" />
      <Field label="Batch name (optional)" value={batch} onChangeText={setBatch} placeholder="e.g. Weekend batch, Vashi" />
      <Field label="Fee agreed (₹)" value={fee} onChangeText={setFee} keyboardType="numeric" />
      <Field label="Discount (₹)" value={discount} onChangeText={setDiscount} keyboardType="numeric" />
      <Text style={{ fontSize: 16, fontWeight: "700", color: colors.navy, marginBottom: space(3) }}>Final fee: ₹{final.toLocaleString("en-IN")}</Text>
      <Field label="Registration amount paid (₹)" value={reg} onChangeText={setReg} keyboardType="numeric" />
      <DateField label="Registration paid on" value={regDate} onChange={setRegDate} />
      <Select label="Payment mode" value={payment} onChange={(v) => setPayment(v)} options={PAYMENT_OPTIONS} />
      {emiCount ? (
        <>
          <Text style={{ color: colors.textSecondary, marginTop: -4, marginBottom: space(3) }}>
            {emiCount} monthly EMIs of about ₹{Math.max(0, perEmi).toLocaleString("en-IN")} after registration
          </Text>
          <Text style={lbl}>EMI type</Text>
          <Chips value={emiType} onChange={setEmiType} options={[{ value: "IN_HOUSE", label: "In-house" }, { value: "FINANCE_PARTNER", label: "Finance partner" }]} />
        </>
      ) : null}
      {meta && (
        <Select label="Follow-up credit to (optional)" value={followupBy} onChange={setFollowupBy} placeholder="Nobody else"
          options={meta.team.filter((u) => u.id !== me?.id).map((u) => ({ value: u.id, label: u.name }))} />
      )}
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
        You get the main sale. The person chosen above gets a follow-up sale; reports count the two separately.
      </Text>
    </Form>
  );
}

const PAYMENT_OPTIONS = [
  { value: "FULL", label: "Full payment" },
  ...Array.from({ length: 11 }, (_, i) => ({ value: `EMI_${i + 2}`, label: `${i + 2} EMIs` })),
  { value: "NOT_DECIDED", label: "Not decided yet" },
];

// ---------------------------------------------------------------------------------------
export function MarkLostScreen() {
  const { id } = useRoute<any>().params;
  const { meta } = useSession();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  return (
    <Form saveLabel="Mark lost" kind="danger" disabled={!reason}
      onSave={() => api.post(`/enquiries/${id}/stage`, { stage: "LOST", lostReason: reason, lostNote: note.trim() || undefined })}>
      <Text style={lbl}>Reason</Text>
      <Chips value={reason} onChange={setReason} options={(meta?.lostReasons ?? []).map((r) => ({ value: r, label: r }))} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} multiline />
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>Lost leads go to the nurture pool and can be re-opened for a new intake.</Text>
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function AddNoteScreen() {
  const { id } = useRoute<any>().params;
  const [body, setBody] = useState("");
  return (
    <Form disabled={!body.trim()} onSave={() => api.post(`/enquiries/${id}/notes`, { body: body.trim() })}>
      <Field label="Note" value={body} onChangeText={setBody} multiline autoFocus />
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
export function EditLeadScreen() {
  const { enquiry: e } = useRoute<any>().params;
  const { meta } = useSession();
  const [f, setF] = useState({
    name: e.contact.name ?? "", email: e.contact.email ?? "", altPhone: e.contact.altPhone ?? "", city: e.contact.city ?? "",
    qualification: e.contact.qualification ?? "", occupation: e.contact.occupation ?? "", preferredStart: e.preferredStart ?? "",
    courseId: e.courseId as string | null, branchId: e.branchId as string | null, mode: e.mode as string,
  });
  const set = (k: keyof typeof f) => (v: any) => setF((p) => ({ ...p, [k]: v }));
  return (
    <Form onSave={() => api.patch(`/enquiries/${e.id}`, { ...f, email: f.email.trim(), altPhone: f.altPhone.trim() || null })}>
      <Field label="Name" value={f.name} onChangeText={set("name")} />
      <Field label="Email" value={f.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Alternate phone" value={f.altPhone} onChangeText={set("altPhone")} keyboardType="phone-pad" />
      {meta && <Select label="Course" value={f.courseId} onChange={set("courseId")} options={meta.courses.map((c) => ({ value: c.id, label: c.name }))} />}
      {meta && <Select label="Branch" value={f.branchId} onChange={set("branchId")} options={meta.branches.map((b) => ({ value: b.id, label: b.name }))} />}
      <Text style={lbl}>Mode</Text>
      <Chips value={f.mode} onChange={set("mode")} options={[{ value: "OFFLINE", label: "Offline" }, { value: "ONLINE", label: "Online live" }, { value: "HYBRID", label: "Hybrid" }]} />
      <Field label="Wants to start" value={f.preferredStart} onChangeText={set("preferredStart")} placeholder="e.g. January, after exams" />
      <Field label="City" value={f.city} onChangeText={set("city")} />
      <Field label="Qualification" value={f.qualification} onChangeText={set("qualification")} />
      <Field label="Occupation" value={f.occupation} onChangeText={set("occupation")} placeholder="Student, working professional, business owner" />
    </Form>
  );
}

// ---------------------------------------------------------------------------------------
const ADD_SOURCES = ["whatsapp", "phone", "walk_in", "referral", "website", "meta_ads", "google_ads", "chatgpt_ads", "manual"] as const;

export function QuickAddScreen() {
  const nav = useNavigation<any>();
  const { meta } = useSession();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [courseId, setCourseId] = useState<string | null>(null);
  const [branchId, setBranchId] = useState<string | null>(null);
  const [mode, setMode] = useState<string>("OFFLINE");
  const [source, setSource] = useState<string>("whatsapp");
  const [referredBy, setReferredBy] = useState("");
  const [note, setNote] = useState("");
  const [leadDate, setLeadDate] = useState<Date | null>(null); // null = today, even if the app stays open overnight
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reset = () => { setName(""); setPhone(""); setCourseId(null); setNote(""); setReferredBy(""); setLeadDate(null); };
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const r = await api.post("/enquiries", {
        name: name.trim(), phone, courseId, branchId, mode, source, note: note.trim() || null,
        referredByPhone: source === "referral" ? referredBy || null : null,
        leadDate: leadDate ? ymd(leadDate) : null,
      });
      reset();
      if (r.visible === false) {
        // already someone else's lead: the enquiry is logged on it, but it is not this person's to open
        setError(`This number is already a lead${r.ownerName ? ` with ${r.ownerName}` : ""}. This enquiry was added to that lead. Ask the founder, CSO or CFO to reassign it if it should be yours.`);
        return;
      }
      nav.navigate("Lead", { id: r.id, duplicateNotice: r.duplicate });
      if (r.duplicate) setError("This person already had an open enquiry. Opened it and logged this contact.");
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", gap: 8, marginBottom: space(4) }}>
          <Button compact kind="secondary" title="Visitor form" icon="clipboard-outline" style={{ flex: 1 }} onPress={() => nav.navigate("VisitorForm")} />
          <Button compact kind="secondary" title="Hand phone to visitor" icon="phone-portrait-outline" style={{ flex: 1 }} onPress={() => nav.navigate("VisitorForm", { handover: true })} />
        </View>
        <ErrorBox message={error} />
        <Field label="Name" value={name} onChangeText={setName} autoCapitalize="words" />
        <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="10-digit mobile" />
        {meta && <Select label="Course" value={courseId} onChange={setCourseId} options={meta.courses.map((c) => ({ value: c.id, label: c.name }))} />}
        <DateField label="Lead date (the day this lead came in)" value={leadDate ?? new Date()} onChange={setLeadDate} allowFuture={false} />
        <Text style={lbl}>Source</Text>
        <Chips value={source} onChange={setSource} options={ADD_SOURCES.map((s) => ({ value: s, label: SOURCE_LABEL[s] }))} />
        {source === "referral" && <Field label="Referred by (mobile)" value={referredBy} onChangeText={setReferredBy} keyboardType="phone-pad" />}
        <Text style={lbl}>Mode</Text>
        <Chips value={mode} onChange={setMode} options={[{ value: "OFFLINE", label: "Offline" }, { value: "ONLINE", label: "Online live" }]} />
        {meta && mode === "OFFLINE" && <Select label="Branch" value={branchId} onChange={setBranchId} options={meta.branches.map((b) => ({ value: b.id, label: b.name }))} />}
        <Field label="Note (optional)" value={note} onChangeText={setNote} multiline />
        <Button title="Add lead" icon="person-add" loading={busy} disabled={!name.trim() || phone.replace(/\D/g, "").length < 10} onPress={save} />
        <View style={{ height: space(4) }} />
        <Text style={{ color: colors.textSecondary }}>The lead is assigned to you. Duplicates are matched on the mobile number.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const lbl = { fontSize: 13, fontWeight: "600" as const, color: colors.textSecondary, marginBottom: 6 };
