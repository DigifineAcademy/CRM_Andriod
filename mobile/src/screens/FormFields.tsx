import React, { useCallback, useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { Alert } from "../lib/dialog";
import { Badge, Button, Card, Chips, Empty, ErrorBox, Field, Loading } from "../components/ui";
import { colors, space } from "../theme";

export const TYPE_LABEL: Record<string, string> = {
  text: "Short text", long_text: "Long text", number: "Number", date: "Date", choice: "Dropdown", yes_no: "Yes / No",
};
const FORM_LABEL: Record<string, string> = { visitor: "Visitor form", registration: "Registration form" };

/** The founder adds, orders, hides and edits extra fields on the visitor and registration forms. */
export default function FormFieldsScreen() {
  const nav = useNavigation<any>();
  const [form, setForm] = useState<string>("visitor");
  const [fields, setFields] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setFields(await api.get(`/admin/form-fields?form=${form}`)); } catch (e: any) { setError(e.message); }
  }, [form]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const act = async (fn: () => Promise<unknown>) => { try { await fn(); await load(); } catch (e: any) { Alert.alert("Not saved", e.message); } };
  const active = (fields ?? []).filter((f) => f.active);
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16), maxWidth: 680, width: "100%", alignSelf: "center" }}>
      <Chips value={form} onChange={(v) => { setForm(v); setFields(null); }} options={[{ value: "visitor", label: "Visitor form" }, { value: "registration", label: "Registration form" }]} />
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
        Your own fields appear at the end of the {FORM_LABEL[form].toLowerCase()}{form === "visitor" ? ", in every version (staff, hand-over, link and QR code)" : ""}. The standard fields always stay.
      </Text>
      <Button title="Add a field" icon="add" onPress={() => nav.navigate("EditFormField", { form })} style={{ marginBottom: space(3) }} />
      <ErrorBox message={error} />
      {!fields ? <Loading /> : fields.length ? fields.map((f) => {
        const i = active.indexOf(f);
        return (
          <Card key={f.id} onPress={() => nav.navigate("EditFormField", { form, field: f })} style={!f.active ? { opacity: 0.55 } : undefined}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "700", color: colors.text, fontSize: 16 }}>{f.label}</Text>
                <Text style={{ color: colors.textSecondary }}>
                  {TYPE_LABEL[f.type] ?? f.type}{f.type === "choice" ? `: ${(f.options ?? []).join(", ")}` : ""}{f.required ? " · required" : " · optional"}
                </Text>
              </View>
              {f.active ? (
                <View style={{ flexDirection: "row" }}>
                  <Pressable disabled={i <= 0} onPress={() => act(() => api.post(`/admin/form-fields/${f.id}/move`, { direction: "up" }))} hitSlop={8} style={{ padding: 6 }} accessibilityLabel={`Move ${f.label} up`}>
                    <Ionicons name="arrow-up" size={20} color={i <= 0 ? colors.border : colors.navy} />
                  </Pressable>
                  <Pressable disabled={i === active.length - 1} onPress={() => act(() => api.post(`/admin/form-fields/${f.id}/move`, { direction: "down" }))} hitSlop={8} style={{ padding: 6 }} accessibilityLabel={`Move ${f.label} down`}>
                    <Ionicons name="arrow-down" size={20} color={i === active.length - 1 ? colors.border : colors.navy} />
                  </Pressable>
                </View>
              ) : <Badge label="Hidden" tone="neutral" />}
            </View>
          </Card>
        );
      }) : <Empty text="No extra fields yet. Add one above." />}
    </ScrollView>
  );
}

/** Add or change one field. */
export function EditFormFieldScreen() {
  const nav = useNavigation<any>();
  const { form, field } = useRoute<any>().params;
  const [label, setLabel] = useState<string>(field?.label ?? "");
  const [type, setType] = useState<string>(field?.type ?? "text");
  const [options, setOptions] = useState<string>((field?.options ?? []).join("\n"));
  const [required, setRequired] = useState<boolean>(field?.required ?? false);
  const [active, setActive] = useState<boolean>(field?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  React.useEffect(() => { nav.setOptions({ title: field ? "Change field" : `Add a field: ${FORM_LABEL[form]}` }); }, [nav, field, form]);
  const opts = options.split(/\n|,/).map((o) => o.trim()).filter(Boolean);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = { label: label.trim(), type, required, options: type === "choice" ? opts : null };
      if (field) await api.patch(`/admin/form-fields/${field.id}`, { ...body, active });
      else await api.post("/admin/form-fields", { ...body, form });
      nav.goBack();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16), maxWidth: 640, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
      <ErrorBox message={error} />
      <Field label="Label (what the form asks)" value={label} onChangeText={setLabel} placeholder="e.g. How did you hear about us?" />
      <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>Type of answer</Text>
      <Chips value={type} onChange={setType} options={Object.entries(TYPE_LABEL).map(([value, l]) => ({ value, label: l }))} />
      {type === "choice" ? (
        <Field label="Choices (one per line)" value={options} onChangeText={setOptions} multiline placeholder={"Instagram\nGoogle\nA friend"} />
      ) : null}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: space(2) }}>
        <Text style={{ fontSize: 16, color: colors.text }}>Required</Text>
        <Switch value={required} onValueChange={setRequired} trackColor={{ true: colors.navy, false: colors.border }} accessibilityLabel="Required" />
      </View>
      {field ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: space(2) }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 16, color: colors.text }}>Show on the form</Text>
            <Text style={{ fontSize: 13, color: colors.textSecondary }}>Hiding keeps every answer already given.</Text>
          </View>
          <Switch value={active} onValueChange={setActive} trackColor={{ true: colors.navy, false: colors.border }} accessibilityLabel="Show on the form" />
        </View>
      ) : null}
      <Button title={field ? "Save" : "Add field"} loading={busy} disabled={!label.trim() || (type === "choice" && opts.length < 2)} onPress={save} style={{ marginTop: space(3) }} />
      {type === "choice" && opts.length < 2 ? <Text style={{ color: colors.textSecondary, marginTop: space(2) }}>Give a dropdown at least two choices.</Text> : null}
    </ScrollView>
  );
}
