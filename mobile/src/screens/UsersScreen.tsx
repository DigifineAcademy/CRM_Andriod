import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Alert } from "../lib/dialog";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Badge, Button, Card, ErrorBox, Field, Loading, Select } from "../components/ui";
import { colors, space } from "../theme";

export const ROLE_OPTIONS = [
  { value: "SUPER_ADMIN", label: "Founder / super admin" }, { value: "ADMIN", label: "Admin (CSO, CFO)" },
  { value: "SALES_MANAGER", label: "Sales manager" }, { value: "SALES_LEAD", label: "Sales team lead" },
  { value: "SALES_EXECUTIVE", label: "Sales executive (counsellor)" }, { value: "SALES_INTERN", label: "Sales intern" },
];
export const ACCESS_OPTIONS = [
  { value: "ALL", label: "Everything (super admin access)" },
  { value: "ORGANIZATION", label: "Whole organization" },
  { value: "TEAM", label: "Their team (standard)" },
  { value: "SELF", label: "Only their own leads" },
];
const ACCESS_HELP: Record<string, string> = {
  ALL: "Sees every lead, report and person in every organization, including the founder's and the CSO's data.",
  ORGANIZATION: "Sees everyone's leads and reports in the organizations they belong to.",
  TEAM: "Sees their own work and everyone who reports to them, at any level. Cannot see people above them.",
  SELF: "Sees only leads assigned to them. No team screen.",
};
const DEFAULT_ACCESS: Record<string, string> = { SUPER_ADMIN: "ALL", ADMIN: "ALL", SALES_MANAGER: "TEAM", SALES_LEAD: "TEAM", SALES_EXECUTIVE: "SELF", SALES_INTERN: "SELF" };
/** Switches the founder turns on per person. Export is not here: it stays with the founder. */
export const PERMISSION_OPTIONS = [
  { key: "canAssignLeads", label: "Assign and reassign leads", help: "Sees new, unassigned leads and gives leads to counsellors, one at a time or many at once. For the CSO and CFO." },
  { key: "canAssignCalls", label: "Assign calls", help: "Make daily call lists for others (the lead's owner does not change)." },
  { key: "canMarkCancellations", label: "Mark cancellations and absconding", help: "Change an enrolment to Cancelled & refunded or Absconded." },
  { key: "canRecordEmi", label: "Record EMI payments", help: "Mark in-house EMIs paid and reschedule them." },
  { key: "canImport", label: "Import leads", help: "Upload Excel or CSV files of leads." },
  { key: "canInactivityReport", label: "Download inactivity report", help: "Download the report of time without using the app." },
  { key: "canViewHistory", label: "View user history", help: "See what people did in the app: sign-ins, leads opened, calls, changes." },
] as const;
const defaultPermissions = (role: string) => Object.fromEntries(PERMISSION_OPTIONS.map((p) => [p.key,
  (p.key === "canAssignCalls" && ["SUPER_ADMIN", "ADMIN", "SALES_MANAGER", "SALES_LEAD"].includes(role)) || (p.key === "canAssignLeads" && ["SUPER_ADMIN", "ADMIN"].includes(role))]));
const label = (opts: { value: string; label: string }[], v: string) => opts.find((o) => o.value === v)?.label ?? v;

export default function UsersScreen() {
  const nav = useNavigation<any>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setData(await api.get("/admin/users")); } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!data) return error ? <ErrorBox message={error} /> : <Loading />;
  const names = new Map<string, string>(data.users.map((u: any) => [u.id, u.name]));
  const orgName = new Map<string, string>(data.organizations.map((o: any) => [o.id, String(o.name).replace(/^Digifine\s+/i, "")]));
  const orgNames = (ids: string[] = []) => ids.map((id) => orgName.get(id) ?? "?").join(" · ");
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <ErrorBox message={error} />
      <Button title="Add a person" icon="person-add" onPress={() => nav.navigate("EditUser", { data })} style={{ marginBottom: space(3) }} />
      {data.users.map((u: any) => (
        <Card key={u.id} onPress={() => nav.navigate("EditUser", { data, userId: u.id })} style={!u.active ? { opacity: 0.55 } : undefined}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text, flex: 1 }}>{u.name}</Text>
            {!u.active ? <Badge label="Inactive" tone="neutral" /> : <Badge label={label(ACCESS_OPTIONS, u.accessLevel).split(" (")[0]} tone={u.accessLevel === "ALL" ? "danger" : "navy"} />}
          </View>
          <Text style={{ color: colors.textSecondary }}>{label(ROLE_OPTIONS, u.role)} · {u.email}</Text>
          <Text style={{ color: u.accessLevel === "ALL" ? colors.danger : colors.text, fontSize: 13, marginTop: 2 }}>
            {u.accessLevel === "ALL" ? "Sees every organization" : `Organizations: ${orgNames(u.organizationIds) || "none"}`}
          </Text>
          {u.active && !u.emailVerified ? <Text style={{ color: colors.warning, fontSize: 13 }}>Email not confirmed yet (no sign-in code entered)</Text> : null}
          {u.managerId ? <Text style={{ color: colors.textSecondary, fontSize: 13 }}>Reports to {names.get(u.managerId) ?? "—"}</Text> : null}
        </Card>
      ))}
    </ScrollView>
  );
}

export function EditUserScreen() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { me, orgId } = useSession();
  const { data, userId } = useRoute<any>().params;
  const existing = userId ? data.users.find((u: any) => u.id === userId) : null;
  const [f, setF] = useState({
    name: existing?.name ?? "", email: existing?.email ?? "", phone: existing?.phone ?? "",
    role: existing?.role ?? "SALES_EXECUTIVE", accessLevel: existing?.accessLevel ?? "SELF",
    managerId: (existing?.managerId ?? null) as string | null, // a new person starts in the organization open now only; tick others on purpose
    organizationIds: (existing?.organizationIds ?? (orgId ? [orgId] : [])) as string[],
    active: existing?.active ?? true, password: "",
    permissions: (existing?.permissions ?? defaultPermissions("SALES_EXECUTIVE")) as Record<string, boolean>,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (v: any) => setF((p) => ({ ...p, [k]: v }));
  const self = existing?.id === me?.id;

  React.useEffect(() => { nav.setOptions({ title: existing ? existing.name : "Add a person" }); }, [nav, existing]);

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body: any = { ...f, phone: f.phone.trim() || null, password: f.password.trim() || undefined };
      if (existing) await api.patch(`/admin/users/${existing.id}`, body);
      else await api.post("/admin/users", body);
      nav.goBack();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) + insets.bottom }} keyboardShouldPersistTaps="handled">
      <ErrorBox message={error} />
      <Field label="Name" value={f.name} onChangeText={set("name")} />
      <Field label="Email (sign-in codes are sent here)" value={f.email} onChangeText={set("email")} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Phone" value={f.phone} onChangeText={set("phone")} keyboardType="phone-pad" />
      <Select label="Role (what they can do)" value={f.role} options={ROLE_OPTIONS}
        onChange={(role) => setF((p) => ({ ...p, role, accessLevel: existing ? p.accessLevel : DEFAULT_ACCESS[role], permissions: existing ? p.permissions : defaultPermissions(role) }))} />
      <Select label="Access (what data they can see)" value={f.accessLevel} options={ACCESS_OPTIONS} onChange={set("accessLevel")} />
      <Text style={{ color: colors.textSecondary, marginTop: -6, marginBottom: space(3) }}>{ACCESS_HELP[f.accessLevel]}</Text>
      <Select label="Reports to" value={f.managerId ?? "none"} placeholder="Nobody"
        options={[{ value: "none", label: "Nobody (top of the hierarchy)" }, ...data.users.filter((u: any) => u.id !== existing?.id && u.active).map((u: any) => ({ value: u.id, label: `${u.name} · ${label(ROLE_OPTIONS, u.role)}` }))]}
        onChange={(v) => set("managerId")(v === "none" ? null : v)} />
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>Organizations</Text>
      {f.accessLevel === "ALL" ? (
        <Text style={{ color: colors.danger, marginBottom: space(2) }}>
          With “Everything” access they see every organization, whatever is ticked here. To keep them to only the ticked organizations, choose “Organization” access above.
        </Text>
      ) : null}
      {data.organizations.map((o: any) => {
        const on = f.organizationIds.includes(o.id);
        return (
          <Pressable key={o.id} onPress={() => set("organizationIds")(on ? f.organizationIds.filter((x) => x !== o.id) : [...f.organizationIds, o.id])}
            style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8 }}>
            <Ionicons name={on ? "checkbox" : "square-outline"} size={24} color={on ? colors.navy : colors.textSecondary} />
            <Text style={{ marginLeft: 10, fontSize: 16, color: colors.text }}>{o.name}</Text>
          </Pressable>
        );
      })}
      {existing && !self ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: space(3) }}>
          <Text style={{ fontSize: 16, color: colors.text }}>Account active</Text>
          <Switch value={f.active} onValueChange={(v) => {
            if (!v) Alert.alert("Deactivate?", "They can no longer sign in. Their open steps move to their manager.", [{ text: "Cancel" }, { text: "Deactivate", style: "destructive", onPress: () => set("active")(false) }]);
            else set("active")(true);
          }} trackColor={{ true: colors.navy, false: colors.border }} />
        </View>
      ) : null}
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginTop: space(3), marginBottom: 6 }}>Permissions</Text>
      {f.role === "SUPER_ADMIN" ? (
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>The founder has every permission.</Text>
      ) : (
        <>
          {PERMISSION_OPTIONS.map((p) => (
            <View key={p.key} style={{ flexDirection: "row", alignItems: "center", paddingVertical: 8 }}>
              <View style={{ flex: 1, paddingRight: space(3) }}>
                <Text style={{ fontSize: 16, color: colors.text }}>{p.label}</Text>
                <Text style={{ fontSize: 13, color: colors.textSecondary }}>{p.help}</Text>
              </View>
              <Switch value={!!f.permissions[p.key]} onValueChange={(v) => setF((x) => ({ ...x, permissions: { ...x.permissions, [p.key]: v } }))}
                trackColor={{ true: colors.navy, false: colors.border }} accessibilityLabel={p.label} />
            </View>
          ))}
          <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: space(3) }}>Exporting data stays with the founder only.</Text>
        </>
      )}
      <Field label={existing ? "New password (leave empty to keep)" : "Password (at least 8 characters)"} value={f.password} onChangeText={set("password")} secureTextEntry autoCapitalize="none" />
      <Button title={existing ? "Save" : "Add person"} loading={busy} onPress={save}
        disabled={!f.name.trim() || !f.email.trim() || !f.organizationIds.length || (!existing && f.password.length < 8)} />
    </ScrollView>
  );
}
