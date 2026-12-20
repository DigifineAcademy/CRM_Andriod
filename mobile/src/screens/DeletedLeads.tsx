import React, { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../lib/api";
import { Alert } from "../lib/dialog";
import { Button, Card, Empty, ErrorBox, Loading } from "../components/ui";
import { when } from "../lib/format";
import { colors, space } from "../theme";

/** Founder only: leads deleted as test or wrong data, newest first, with Bring back. */
export default function DeletedLeadsScreen() {
  const [items, setItems] = useState<any[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setError(null); setItems(await api.get("/enquiries/deleted")); } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const restore = async (id: string) => {
    try { await api.post("/enquiries/restore", { enquiryIds: [id] }); await load(); } catch (e: any) { Alert.alert("Not brought back", e.message); }
  };
  if (!items) return error ? <View style={{ padding: space(4) }}><ErrorBox message={error} /></View> : <Loading />;
  return (
    <ScrollView contentContainerStyle={{ padding: space(4) }}>
      <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
        Deleted leads are left out of every list, report and count. Bring one back if it was deleted by mistake.
      </Text>
      {items.length ? items.map((e) => (
        <Card key={e.id}>
          <Text style={{ fontWeight: "700", fontSize: 16, color: colors.text }}>{e.contact.name}</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
            {e.contact.phone} · {e.course?.name ?? "Course not set"}{e.owner ? ` · ${e.owner.name}` : ""}
          </Text>
          <Text style={{ color: colors.textSecondary, marginTop: 2 }}>Came in {when(e.createdAt)} · deleted {when(e.deletedAt)}</Text>
          <Button compact kind="secondary" icon="arrow-undo-outline" title="Bring back" style={{ marginTop: space(2), alignSelf: "flex-start" }} onPress={() => restore(e.id)} />
        </Card>
      )) : <Empty text="No deleted leads" />}
    </ScrollView>
  );
}
