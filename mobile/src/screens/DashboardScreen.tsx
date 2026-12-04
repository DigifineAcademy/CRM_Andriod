import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { api } from "../lib/api";
import { Card, Chips, ErrorBox, Loading, SectionTitle } from "../components/ui";
import { SOURCE_LABEL, rupees } from "../lib/format";
import { colors, space } from "../theme";

export default function DashboardScreen() {
  const [days, setDays] = useState<string>("30");
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    try { setError(null); setD(await api.get(`/dashboard?days=${days}`)); } catch (e: any) { setError(e.message); }
  }, [days]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!d && !error) return <Loading />;
  const top = d?.funnel[0]?.count || 1;
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <ErrorBox message={error} />
      <Chips value={days} onChange={setDays} options={[{ value: "7", label: "7 days" }, { value: "30", label: "30 days" }, { value: "90", label: "90 days" }]} />
      {d && (
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Tile label="Enquiries" value={String(d.total)} />
            <Tile label="Enrolled" value={String(d.funnel.at(-1).count)} />
            <Tile label="Revenue" value={rupees(d.revenuePaise)} />
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Tile label="Speed-to-lead (median)" value={d.speedToLeadMedianMin == null ? "–" : `${d.speedToLeadMedianMin} min`}
              tone={d.speedToLeadMedianMin != null && d.speedToLeadMedianMin > 5 ? colors.danger : colors.navy} />
            <Tile label="Overdue steps" value={String(d.overdueTasks)} tone={d.overdueTasks ? colors.danger : colors.navy} />
          </View>

          <SectionTitle>Funnel</SectionTitle>
          <Card>
            {d.funnel.map((f: any, i: number) => {
              const prev = i ? d.funnel[i - 1].count : null;
              return (
                <View key={f.stage} style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ color: colors.text }}>{f.stage}</Text>
                    <Text style={{ color: colors.text, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                      {f.count}{prev ? <Text style={{ color: colors.textSecondary, fontWeight: "400" }}>  {Math.round((f.count / prev) * 100)}%</Text> : null}
                    </Text>
                  </View>
                  <View style={{ height: 8, backgroundColor: colors.navyTint, borderRadius: 4, marginTop: 4 }}>
                    <View style={{ height: 8, width: `${Math.max(2, (f.count / top) * 100)}%`, backgroundColor: f.stage === "Enrolled" ? colors.success : colors.navy, borderRadius: 4 }} />
                  </View>
                </View>
              );
            })}
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>% = share of the stage above. Counts every enquiry that reached the stage, even if it skipped one.</Text>
          </Card>

          <SectionTitle>Counsellors</SectionTitle>
          <Card>
            <View style={{ flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {["Name", "Leads", "Visit", "Demo", "Enrol"].map((h, i) => <Text key={h} style={[th, i === 0 && { flex: 2, textAlign: "left" }]}>{h}</Text>)}
            </View>
            {d.perCounsellor.map((p: any) => (
              <View key={p.name} style={{ flexDirection: "row", paddingVertical: 6 }}>
                <Text style={[td, { flex: 2, textAlign: "left" }]} numberOfLines={1}>{p.name}</Text>
                <Text style={td}>{p.assigned}</Text><Text style={td}>{p.visited}</Text><Text style={td}>{p.demos}</Text>
                <Text style={[td, { fontWeight: "700" }]}>{p.enrolled}</Text>
              </View>
            ))}
          </Card>

          <SectionTitle>Sources</SectionTitle>
          <Card>
            {d.bySource.map((x: any) => <Line key={x.name} k={SOURCE_LABEL[x.name] ?? x.name} v={`${x.total} leads · ${x.enrolled} enrolled`} />)}
          </Card>

          <SectionTitle>Courses</SectionTitle>
          <Card>{d.byCourse.map((x: any) => <Line key={x.name} k={x.name} v={`${x.total} · ${x.enrolled} enrolled`} />)}</Card>

          {d.lostReasons.length ? (
            <>
              <SectionTitle>Lost reasons</SectionTitle>
              <Card>{d.lostReasons.map((x: any) => <Line key={x.name} k={x.name} v={String(x.total)} />)}</Card>
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const th = { flex: 1, textAlign: "right" as const, color: colors.textSecondary, fontSize: 12, fontWeight: "600" as const };
const td = { flex: 1, textAlign: "right" as const, color: colors.text, fontVariant: ["tabular-nums" as const] };

function Tile({ label, value, tone = colors.navy }: { label: string; value: string; tone?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12 }}>
      <Text style={{ fontSize: 20, fontWeight: "800", color: tone, fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{label}</Text>
    </View>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 5 }}>
      <Text style={{ color: colors.text, flex: 1 }}>{k}</Text>
      <Text style={{ color: colors.textSecondary }}>{v}</Text>
    </View>
  );
}
