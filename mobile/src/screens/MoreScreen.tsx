import React, { useCallback, useState } from "react";
import { Image, ScrollView, Text, View } from "react-native";
import { Alert } from "../lib/dialog";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { api } from "../lib/api";
import { can, isFounder, isManager, useSession } from "../lib/session";
import { resetAlerts, setupNotifications, registerBackgroundCheck, syncReminders } from "../lib/notify";
import { remindersTurnedOff, turnRemindersBackOn } from "../lib/crash";
import { Button, Card, Empty, ErrorBox, SectionTitle, Select } from "../components/ui";
import { rupees } from "../lib/format";
import { colors, space } from "../theme";

const ACCESS_LABEL: Record<string, string> = { ALL: "Everything", ORGANIZATION: "Whole organization", TEAM: "Their team", SELF: "Own leads" };
const ROLE_LABEL: Record<string, string> = {
  SUPER_ADMIN: "Super admin", ADMIN: "Admin", SALES_MANAGER: "Sales manager", SALES_LEAD: "Sales lead",
  SALES_EXECUTIVE: "Sales executive", SALES_INTERN: "Sales intern",
};

export default function MoreScreen() {
  const nav = useNavigation<any>();
  const { me, orgs, orgId, switchOrg, logout, refreshMe } = useSession();
  const [remindersOff, setRemindersOff] = useState(false);
  useFocusEffect(useCallback(() => { remindersTurnedOff().then(setRemindersOff); refreshMe().catch(() => {}); }, [refreshMe]));
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(12) }}>
      <Image source={require("../../assets/logo-full.png")} style={{ width: 200, height: 64, alignSelf: "center", marginBottom: space(4) }} resizeMode="contain" />
      <Card>
        <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text }}>{me?.name}</Text>
        <Text style={{ color: colors.textSecondary }}>{me?.email} · {ROLE_LABEL[me?.role ?? ""]}</Text>
        <Text style={{ color: colors.textSecondary }}>Data access: {ACCESS_LABEL[me?.accessLevel ?? ""]}</Text>
      </Card>
      {orgs.length > 1 && (
        <Select label="Organization" value={orgId} options={orgs.map((o) => ({ value: o.id, label: o.name }))}
          onChange={(id) => switchOrg(id).catch((e) => Alert.alert("Could not switch", e.message))} />
      )}
      {isManager(me) && <Button kind="secondary" title="Enrolments to approve" icon="checkmark-done" onPress={() => nav.navigate("Approvals")} style={{ marginBottom: space(3) }} />}
      {isFounder(me) && <Button kind="secondary" title="Form fields (visitor and registration)" icon="create-outline" onPress={() => nav.navigate("FormFields")} style={{ marginBottom: space(3) }} />}
      {isFounder(me) && <Button kind="secondary" title="Deleted leads" icon="trash-outline" onPress={() => nav.navigate("DeletedLeads")} style={{ marginBottom: space(3) }} />}
      {isFounder(me) && <Button kind="secondary" title="Users and access" icon="key-outline" onPress={() => nav.navigate("Users")} style={{ marginBottom: space(3) }} />}
      {can(me, "canViewHistory") && <Button kind="secondary" title="User history" icon="time-outline" onPress={() => nav.navigate("History")} style={{ marginBottom: space(3) }} />}
      {(isFounder(me) || can(me, "canImport")) && <Button kind="secondary" title={isFounder(me) ? "Import and export leads" : "Import leads"} icon="swap-vertical-outline" onPress={() => nav.navigate("ImportExport")} style={{ marginBottom: space(3) }} />}
      <Button kind="secondary" title="EMI collections" icon="wallet-outline" onPress={() => nav.navigate("Collections")} style={{ marginBottom: space(3) }} />
      <Button kind="secondary" title="Visitor form link and QR" icon="qr-code-outline" onPress={() => nav.navigate("VisitorLinks")} style={{ marginBottom: space(3) }} />
      <Button kind="secondary" title="Notifications" icon="notifications-outline" onPress={() => nav.navigate("Notifications")} style={{ marginBottom: space(3) }} />
      {remindersOff ? (
        <Card style={{ borderColor: colors.warning }}>
          <Text style={{ color: colors.warning, fontWeight: "700" }}>Phone reminders are off</Text>
          <Text style={{ color: colors.textSecondary, marginVertical: 6 }}>They were switched off after a problem while starting. Everything else works.</Text>
          <Button compact title="Turn reminders on" onPress={async () => {
            await turnRemindersBackOn();
            try { await setupNotifications(); await registerBackgroundCheck(); await syncReminders(); setRemindersOff(false); Alert.alert("Reminders on", "You will get alarms for calls, follow-ups, visits and demos."); }
            catch (e: any) { Alert.alert("Could not turn on reminders", e?.message ?? "Unknown error"); }
          }} />
        </Card>
      ) : null}
      <Card>
        <Text style={{ color: colors.textSecondary }}>Server</Text>
        <Text style={{ color: colors.text }}>{api.baseUrl}</Text>
        <Text style={{ color: colors.textSecondary, marginTop: 8 }}>App version</Text>
        <Text style={{ color: colors.text }}>{Constants.expoConfig?.version}</Text>
      </Card>
      <Button kind="danger" title="Sign out" onPress={() => Alert.alert("Sign out?", "", [{ text: "Cancel" }, { text: "Sign out", style: "destructive", onPress: () => { void resetAlerts().catch(() => {}); void logout(); } }])} />
    </ScrollView>
  );
}

export function ApprovalsScreen() {
  const nav = useNavigation<any>();
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setItems(await api.get("/conversions/pending")); } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4) }}>
      <ErrorBox message={error} />
      <SectionTitle>Waiting for approval</SectionTitle>
      {items?.length ? items.map((c) => (
        <Card key={c.id} onPress={() => nav.navigate("Lead", { id: c.enquiry.id })}>
          <Text style={{ fontWeight: "700", color: colors.text }}>{c.enquiry.contact.name}</Text>
          <Text style={{ color: colors.textSecondary }}>By {c.enquiry.owner?.name} · {rupees(c.finalFee)}</Text>
          <View style={{ flexDirection: "row", marginTop: space(2) }}>
            <Button compact title="Approve" icon="checkmark" onPress={async () => {
              try { await api.post(`/conversions/${c.id}/approve`); await load(); } catch (e: any) { Alert.alert("Not approved", e.message); }
            }} />
          </View>
        </Card>
      )) : <Empty text="Nothing waiting" />}
    </ScrollView>
  );
}
