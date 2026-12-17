import React, { useEffect, useState } from "react";
import { BackHandler, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Share, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Alert } from "../lib/dialog";
import { Button, Card, Chips, DateField, ErrorBox, Field, Loading, SectionTitle, Select, ymd } from "../components/ui";
import { colors, space } from "../theme";

export const QUALIFICATIONS = ["10th", "12th", "Diploma", "Bachelor's (pursuing)", "Bachelor's", "Master's", "Other"];

export interface Person {
  firstName: string; lastName: string; email: string; phone: string; altPhone: string;
  place: string; qualification: string | null; college: string; dateOfBirth: Date | null;
}
export const emptyPerson: Person = { firstName: "", lastName: "", email: "", phone: "", altPhone: "", place: "", qualification: null, college: "", dateOfBirth: null };

/** Pre-fills a form from what the CRM already knows about the lead. */
export function personFromLead(e: any): Person {
  const c = e?.contact ?? {};
  const [first, ...rest] = String(c.name ?? "").trim().split(/\s+/);
  return {
    firstName: first ?? "", lastName: rest.join(" "), email: c.email ?? "", phone: (c.phone ?? "").replace(/^\+91/, ""), altPhone: (c.altPhone ?? "").replace(/^\+91/, ""),
    place: c.city ?? "", qualification: QUALIFICATIONS.includes(c.qualification) ? c.qualification : null, college: c.college ?? "",
    dateOfBirth: c.dateOfBirth ? new Date(`${String(c.dateOfBirth).slice(0, 10)}T12:00:00`) : null,
  };
}
export const personBody = (p: Person) => ({
  firstName: p.firstName.trim(), lastName: p.lastName.trim(), email: p.email.trim() || null, phone: p.phone.trim(),
  altPhone: p.altPhone.trim() || null, place: p.place.trim() || null, qualification: p.qualification, college: p.college.trim() || null,
  dateOfBirth: p.dateOfBirth ? ymd(p.dateOfBirth) : null,
});
const personReady = (p: Person) => !!p.firstName.trim() && !!p.lastName.trim() && p.phone.replace(/\D/g, "").length >= 10;

export function PersonFields({ value: p, onChange, emailLabel = "Email address" }: { value: Person; onChange: (p: Person) => void; emailLabel?: string }) {
  const set = (k: keyof Person) => (v: any) => onChange({ ...p, [k]: v });
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Field label="First name" value={p.firstName} onChangeText={set("firstName")} autoCapitalize="words" autoComplete="given-name" /></View>
        <View style={{ flex: 1 }}><Field label="Last name" value={p.lastName} onChangeText={set("lastName")} autoCapitalize="words" autoComplete="family-name" /></View>
      </View>
      <Field label={emailLabel} value={p.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Field label="Phone number" value={p.phone} onChangeText={set("phone")} keyboardType="phone-pad" autoComplete="tel" />
      <Field label="Alternate phone number (optional)" value={p.altPhone} onChangeText={set("altPhone")} keyboardType="phone-pad" />
      <Field label="Place (area or city)" value={p.place} onChangeText={set("place")} autoCapitalize="words" />
      <Select label="Education qualification" value={p.qualification} onChange={set("qualification")} options={QUALIFICATIONS.map((q) => ({ value: q, label: q }))} />
      <Field label="College" value={p.college} onChangeText={set("college")} autoCapitalize="words" />
      <DateField label="Date of birth" value={p.dateOfBirth} onChange={set("dateOfBirth")} placeholder="Pick the date of birth" />
    </>
  );
}

/** Tick one or more courses. */
export function CourseMulti({ courses, value, onChange, label = "Course enquired for" }: { courses: { id: string; name: string; group?: string }[]; value: string[]; onChange: (v: string[]) => void; label?: string }) {
  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>{label}</Text>
      {courses.map((c, i) => {
        const on = value.includes(c.id);
        const heading = c.group && c.group !== courses[i - 1]?.group ? c.group : null;
        return (
          <React.Fragment key={c.id}>
          {heading ? <Text style={{ fontSize: 12, fontWeight: "700", color: colors.navy, marginTop: i ? space(2) : 0, marginBottom: 2, textTransform: "uppercase" }}>{heading}</Text> : null}
          <Pressable onPress={() => onChange(on ? value.filter((x) => x !== c.id) : [...value, c.id])} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 7 }}
            accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
            <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? colors.navy : colors.textSecondary} />
            <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text, flex: 1 }}>{c.name}</Text>
          </Pressable>
          </React.Fragment>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------------------
/** A field the founder added in More → Form fields. */
export interface ExtraField { id: string; label: string; type: string; options?: string[] | null; required: boolean }
export type ExtraValues = Record<string, string | boolean | null>;

/** Loads the founder's own fields for a form. */
export function useExtraFields(form: "visitor" | "registration", preset?: ExtraField[]) {
  const [fields, setFields] = useState<ExtraField[]>(preset ?? []);
  useEffect(() => { if (!preset) api.get(`/form-fields?form=${form}`).then(setFields).catch(() => {}); }, [form, preset]);
  return fields;
}
export const extraReady = (fields: ExtraField[], v: ExtraValues) =>
  fields.every((f) => !f.required || (v[f.id] !== undefined && v[f.id] !== null && v[f.id] !== ""));
export const extraBody = (fields: ExtraField[], v: ExtraValues) =>
  Object.fromEntries(fields.filter((f) => v[f.id] !== undefined && v[f.id] !== "").map((f) => [f.id, v[f.id]]));

/** The founder's own fields, shown at the end of a form. */
export function ExtraFields({ fields, value, onChange }: { fields: ExtraField[]; value: ExtraValues; onChange: (v: ExtraValues) => void }) {
  if (!fields.length) return null;
  const set = (id: string) => (x: any) => onChange({ ...value, [id]: x });
  return (
    <>
      {fields.map((f) => {
        const label = `${f.label}${f.required ? "" : " (optional)"}`;
        if (f.type === "choice") return <Select key={f.id} label={label} value={(value[f.id] as string) ?? null} onChange={set(f.id)} options={(f.options ?? []).map((o) => ({ value: o, label: o }))} />;
        if (f.type === "yes_no") return (
          <View key={f.id}>
            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>{label}</Text>
            <Chips value={value[f.id] === true ? "yes" : value[f.id] === false ? "no" : null} onChange={(x) => set(f.id)(x === "yes")} options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} />
          </View>
        );
        if (f.type === "date") return (
          <DateField key={f.id} label={label} value={value[f.id] ? new Date(`${value[f.id]}T12:00:00`) : null} onChange={(d) => set(f.id)(ymd(d))} />
        );
        return <Field key={f.id} label={label} value={(value[f.id] as string) ?? ""} onChangeText={set(f.id)}
          multiline={f.type === "long_text"} keyboardType={f.type === "number" ? "numeric" : "default"} />;
      })}
    </>
  );
}

// ---------------------------------------------------------------------------------------
/** Staff fill the visitor form, or hand the phone to the visitor (locked to this form). */
export function VisitorFormScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { meta, me } = useSession();
  const params = useRoute<any>().params ?? {};
  const handover: boolean = !!params.handover;
  const [p, setP] = useState<Person>(params.enquiry ? personFromLead(params.enquiry) : emptyPerson);
  const [courseIds, setCourseIds] = useState<string[]>(params.enquiry?.courseId ? [params.enquiry.courseId] : []);
  const [salesRep, setSalesRep] = useState<string | null>(params.enquiry?.ownerId ?? me?.id ?? null);
  const [counsellor, setCounsellor] = useState<string | null>(me?.id ?? null);
  // opened from a booked visit: that visit's day
  const [visitDate, setVisitDate] = useState<Date | null>(params.visitDate ? new Date(params.visitDate) : new Date());
  const [channel, setChannel] = useState<string>(params.channel ?? "CENTRE");
  const [branchId, setBranchId] = useState<string | null>(params.enquiry?.branchId ?? meta?.branches[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const extraFields = useExtraFields("visitor");
  const [extra, setExtra] = useState<ExtraValues>({});

  // in hand-over mode the visitor cannot leave this screen with the back button or a swipe
  useFocusEffect(React.useCallback(() => {
    if (!handover) return;
    nav.setOptions({ gestureEnabled: false, headerShown: false });
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [handover, nav]));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      await api.post("/visitor-forms", {
        ...personBody(p), courseIds, salesRepId: salesRep, counsellorId: counsellor, visitDate: visitDate ? ymd(visitDate) : undefined,
        channel, branchId: channel === "CENTRE" ? branchId : null, filledBy: handover ? "VISITOR_PHONE" : "STAFF",
        extra: extraBody(extraFields, extra),
      });
      if (handover) setDone(true);
      else { Alert.alert("Visitor form saved", "The lead is marked Visited."); nav.goBack(); }
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (done) return <HandBack onDone={() => nav.goBack()} />;
  if (!meta) return <Loading />;
  const staff = meta.team.map((u) => ({ value: u.id, label: u.name }));
  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(4), paddingTop: handover ? space(4) + insets.top : space(4), paddingBottom: space(12) + insets.bottom, maxWidth: 640, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        {handover ? (
          <View style={{ alignItems: "center", marginBottom: space(4) }}>
            <Image source={require("../../assets/logo-full.png")} style={{ width: 220, height: 70 }} resizeMode="contain" />
            <Text style={{ fontSize: 20, fontWeight: "800", color: colors.navy, marginTop: space(3) }}>Welcome to Digifine Academy</Text>
            <Text style={{ color: colors.textSecondary, marginTop: 4, textAlign: "center" }}>Please fill in your details. It takes a minute.</Text>
          </View>
        ) : null}
        <ErrorBox message={error} />
        <PersonFields value={p} onChange={setP} />
        <CourseMulti courses={meta.courses} value={courseIds} onChange={setCourseIds} />
        <Select label="Sales representative" value={salesRep} onChange={setSalesRep} options={staff} />
        <Select label="Counsellor name" value={counsellor} onChange={setCounsellor} options={staff} />
        <DateField label="Date of visit" value={visitDate} onChange={setVisitDate} />
        <ExtraFields fields={extraFields} value={extra} onChange={setExtra} />
        {!handover ? (
          <>
            <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>How they came</Text>
            <Chips value={channel} onChange={setChannel} options={[{ value: "CENTRE", label: "Visited the centre" }, { value: "GOOGLE_MEET", label: "Google Meet" }]} />
            {channel === "CENTRE" && meta.branches.length > 1 ? (
              <Select label="Branch" value={branchId} onChange={setBranchId} options={meta.branches.map((b) => ({ value: b.id, label: b.name }))} />
            ) : null}
          </>
        ) : null}
        <Button title={handover ? "Submit" : "Save visitor form"} loading={busy} disabled={!personReady(p) || !extraReady(extraFields, extra)} onPress={save} style={{ marginTop: space(2) }} />
        {handover ? (
          <Pressable onLongPress={() => setDone(true)} delayLongPress={1200} style={{ padding: space(6), alignItems: "center" }}>
            <Text style={{ color: colors.border, fontSize: 12 }}>Staff: press and hold here to take the phone back</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** After the visitor is done: only the staff member's password unlocks the CRM again. */
function HandBack({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const unlock = async () => {
    setBusy(true); setError(null);
    try { await api.post("/auth/check-password", { password }); onDone(); }
    catch (e: any) { setError(e.message); setPassword(""); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(6), paddingTop: space(16) + insets.top, maxWidth: 480, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
      <Ionicons name="checkmark-circle" size={64} color={colors.success} style={{ alignSelf: "center" }} />
      <Text style={{ fontSize: 22, fontWeight: "800", color: colors.navy, textAlign: "center", marginTop: space(3) }}>Thank you!</Text>
      <Text style={{ color: colors.textSecondary, textAlign: "center", marginTop: space(2), marginBottom: space(10) }}>Please hand the phone back to our team.</Text>
      <ErrorBox message={error} />
      <Field label="Staff password to continue" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" onSubmitEditing={unlock} />
      <Button title="Back to the CRM" loading={busy} disabled={!password} onPress={unlock} />
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------
/** Links and QR codes visitors open on their own phone. */
export function VisitorLinksScreen() {
  const { meta } = useSession();
  const [kind, setKind] = useState<string>("mine");
  const [channel, setChannel] = useState<string>("CENTRE");
  const [branchId, setBranchId] = useState<string | null>(meta?.branches[0]?.id ?? null);
  const [link, setLink] = useState<{ url: string; qrUrl: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setLink(null), [kind, channel, branchId]);
  const make = async () => {
    setBusy(true); setError(null);
    try { setLink(await api.post("/visitor-links", { kind, channel, branchId: channel === "CENTRE" ? branchId : null })); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <ErrorBox message={error} />
      <Card>
        <Chips value={kind} onChange={setKind} options={[{ value: "mine", label: "My link (30 days)" }, { value: "reception", label: "Reception QR (1 year)" }]} />
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
          {kind === "mine" ? "Send it on WhatsApp before a Google Meet, or show the QR code. Forms come to you as counsellor." : "Print it for the front desk. Visitors pick their counsellor, or leave it for the team."}
        </Text>
        <Chips value={channel} onChange={setChannel} options={[{ value: "CENTRE", label: "Centre visit" }, { value: "GOOGLE_MEET", label: "Google Meet" }]} />
        {channel === "CENTRE" && meta && meta.branches.length > 1 ? (
          <Select label="Branch" value={branchId} onChange={setBranchId} options={meta.branches.map((b) => ({ value: b.id, label: b.name }))} />
        ) : null}
        <Button title="Make link and QR code" icon="qr-code-outline" loading={busy} onPress={make} />
      </Card>
      {link ? (
        <Card>
          <Image source={{ uri: link.qrUrl }} style={{ width: 260, height: 260, alignSelf: "center" }} accessibilityLabel="QR code for the visitor form" />
          <Text selectable style={{ color: colors.textSecondary, fontSize: 12, marginVertical: space(3) }}>{link.url}</Text>
          <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>Works until {new Date(link.expiresAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.</Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            <Button compact title="Share link" icon="share-social-outline" onPress={() => Share.share({ message: `Please fill this short form for Digifine Academy: ${link.url}` }).catch(() => {})} />
            <Button compact kind="secondary" title="Open QR code to print" icon="print-outline" onPress={() => Linking.openURL(link.qrUrl)} />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------------------
/** The form a visitor opens through a link or QR code (web, no sign-in). */
export function PublicVisitorForm({ token }: { token: string }) {
  const [form, setForm] = useState<any>(null);
  const [p, setP] = useState<Person>(emptyPerson);
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [counsellor, setCounsellor] = useState<string | null>(null);
  const [salesRep, setSalesRep] = useState<string | null>(null);
  const [extra, setExtra] = useState<ExtraValues>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const base = globalThis.location?.origin ?? "";
  const q = `t=${encodeURIComponent(token)}`;
  useEffect(() => {
    fetch(`${base}/public/visitor-form?${q}`).then(async (r) => {
      const b = await r.json();
      if (!r.ok) throw new Error(b?.message ?? "This link does not work");
      setForm(b);
    }).catch((e) => setError(e.message));
  }, [base, q]);
  const submit = async () => {
    setBusy(true); setError(null);
    try {
      const r = await fetch(`${base}/public/visitor-form?${q}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...personBody(p), courseIds, counsellorId: counsellor, salesRepId: salesRep, extra: extraBody(form.fields ?? [], extra) }),
      });
      const b = await r.json().catch(() => null);
      if (!r.ok) throw new Error(b?.message ?? "Could not send the form");
      setDone(true);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const wrap = (children: React.ReactNode) => (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(5), maxWidth: 560, width: "100%", alignSelf: "center", paddingBottom: space(16) }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: "center", marginBottom: space(5) }}>
        <Image source={require("../../assets/logo-full.png")} style={{ width: 220, height: 70 }} resizeMode="contain" accessibilityLabel="Digifine Academy" />
      </View>
      {children}
    </ScrollView>
  );
  if (done) return wrap(
    <View style={{ alignItems: "center" }}>
      <Ionicons name="checkmark-circle" size={64} color={colors.success} />
      <Text style={{ fontSize: 22, fontWeight: "800", color: colors.navy, marginTop: space(3) }}>Thank you, {p.firstName.trim()}!</Text>
      <Text style={{ color: colors.textSecondary, marginTop: space(2), textAlign: "center" }}>We have your details. Our counsellor will take it from here.</Text>
    </View>,
  );
  if (!form) return wrap(error ? <ErrorBox message={error} /> : <Loading />);
  return wrap(
    <>
      <Text style={{ fontSize: 20, fontWeight: "800", color: colors.navy }}>Visitor form</Text>
      <Text style={{ color: colors.textSecondary, marginTop: 4, marginBottom: space(4) }}>
        {form.channel === "GOOGLE_MEET" ? "For your Google Meet with Digifine Academy." : `Welcome to Digifine Academy${form.branch ? `, ${form.branch.name}` : ""}.`} It takes a minute.
      </Text>
      <ErrorBox message={error} />
      <PersonFields value={p} onChange={setP} />
      <CourseMulti courses={form.courses} value={courseIds} onChange={setCourseIds} />
      <Select label="Sales representative (optional)" value={salesRep} onChange={setSalesRep} placeholder="Not sure"
        options={form.staff.map((s: any) => ({ value: s.id, label: s.name }))} />
      {form.staffId ? (
        <Field label="Counsellor name" value={form.staff.find((s: any) => s.id === form.staffId)?.name ?? ""} editable={false} />
      ) : (
        <Select label="Counsellor name (optional)" value={counsellor} onChange={setCounsellor} placeholder="Not sure"
          options={form.staff.map((s: any) => ({ value: s.id, label: s.name }))} />
      )}
      <Field label="Date of visit" value={new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} editable={false} />
      <ExtraFields fields={form.fields ?? []} value={extra} onChange={setExtra} />
      <Button title="Submit" loading={busy} disabled={!personReady(p) || !extraReady(form.fields ?? [], extra)} onPress={submit} />
      <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: space(4) }}>Your details are used only by Digifine Academy to help you choose a course.</Text>
    </>,
  );
}
