import React, { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { api } from "../lib/api";
import { seesOthers, useSession } from "../lib/session";
import { Button, Card, ErrorBox, Loading, SectionTitle, Tile } from "../components/ui";
import { RangePicker, type Range } from "../components/RangePicker";
import { SOURCE_LABEL, rupees } from "../lib/format";
import { colors, space } from "../theme";

/** Reports. Every number opens the leads behind it. */
export default function DashboardScreen() {
  const nav = useNavigation<any>();
  const { me, meta } = useSession();
  const [range, setRange] = useState<Range | null>({ query: "days=30", label: "30 days" });
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!range) return;
    try { setError(null); setD(await api.get(`/dashboard?${range.query}`)); } catch (e: any) { setError(e.message); }
  }, [range]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  /** Open the leads list behind a number. `by=enrolled` filters by enrolment date instead of enquiry date. */
  const open = (title: string, extra = "", by: "created" | "enrolled" = "created") => {
    if (!range) return;
    nav.navigate("FilteredLeads", {
      title, subtitle: `${by === "enrolled" ? "enrolled" : "enquired"} ${range.label.toLowerCase().startsWith("today") ? "today" : `in ${range.label}`}`,
      query: `${range.query}&by=${by}${extra}`,
    });
  };
  const courseId = (name: string) => meta?.courses.find((c) => c.name === name)?.id;

  const top = d?.funnel?.[0]?.count || 1;
  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(10) }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <RangePicker initial="30" onChange={setRange} />
      <ErrorBox message={error} />
      {!d ? <Loading /> : (
        <>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <Tile label="Enquiries" value={String(d.total)} onPress={() => open("Enquiries")} />
            <Tile label="Enrolled" value={String(d.sales.enrolments)} onPress={() => open("Enrolled", "&reached=enrolled", "enrolled")} />
            <Tile label="Revenue" value={rupees(d.sales.revenuePaise)} onPress={() => open("Enrolled", "&reached=enrolled", "enrolled")} />
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Tile label="Speed-to-lead (median)" value={d.speedToLeadMedianMin == null ? "–" : `${d.speedToLeadMedianMin} min`}
              tone={d.speedToLeadMedianMin != null && d.speedToLeadMedianMin > 5 ? colors.danger : colors.navy} />
            <Tile label="Overdue steps now" value={String(d.overdueTasks)} tone={d.overdueTasks ? colors.danger : colors.navy}
              onPress={seesOthers(me) ? () => nav.navigate("Team") : undefined} />
          </View>

          {seesOthers(me) ? (
            <Button kind="secondary" compact icon="people-outline" title="Audience report: who visits and who enrols" style={{ marginTop: space(3) }} onPress={() => nav.navigate("Audience")} />
          ) : null}

          <SectionTitle>Funnel</SectionTitle>
          <Card>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 10 }}>Enquiries received in this period and how far they got. Tap a stage to see the leads.</Text>
            {d.funnel.map((f: any, i: number) => {
              const pct = i && d.funnel[0].count ? Math.round((f.count / d.funnel[0].count) * 100) : null;
              return (
                <Pressable key={f.key} onPress={() => open(f.stage, f.key === "all" ? "" : `&reached=${f.key}`)}
                  style={({ pressed }) => [{ marginBottom: 6, paddingVertical: 4, borderRadius: 8 }, pressed && { backgroundColor: colors.navyTint }]}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Text style={{ color: colors.text }}>{f.stage}</Text>
                    <View style={{ flexDirection: "row", alignItems: "center" }}>
                      <Text style={{ color: colors.text, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{f.count}</Text>
                      {pct != null ? <Text style={{ color: colors.textSecondary, marginLeft: 8, width: 40, textAlign: "right" }}>{pct}%</Text> : <View style={{ width: 48 }} />}
                      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                    </View>
                  </View>
                  <View style={{ height: 8, backgroundColor: colors.navyTint, borderRadius: 4, marginTop: 4 }}>
                    <View style={{ height: 8, width: `${Math.max(2, (f.count / top) * 100)}%`, backgroundColor: f.key === "enrolled" ? colors.success : colors.navy, borderRadius: 4 }} />
                  </View>
                </Pressable>
              );
            })}
            <Text style={{ color: colors.textSecondary, fontSize: 12 }}>% = share of all enquiries in the period. Online students often skip the campus visit and go straight to a demo.</Text>
          </Card>

          <SectionTitle>Sales by counsellor</SectionTitle>
          <Card>
            <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 8 }}>
              Main sale = closed the enrolment. Follow-up = credited for follow-up work on someone else's sale. They are counted separately.
            </Text>
            <View style={{ flexDirection: "row", paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              {["Name", "Leads", "Visit", "Demo", "Main", "Follow-up"].map((h, i) => <Text key={h} style={[th, i === 0 && { flex: 2.2, textAlign: "left" }, i === 5 && { flex: 1.4 }]}>{h}</Text>)}
            </View>
            {d.perCounsellor.length ? d.perCounsellor.map((p: any) => (
              <Pressable key={p.id} onPress={() => open(p.name, `&ownerId=${p.id}`)} style={({ pressed }) => [{ flexDirection: "row", paddingVertical: 8 }, pressed && { backgroundColor: colors.navyTint }]}>
                <Text style={[td, { flex: 2.2, textAlign: "left", color: colors.navy, fontWeight: "600" }]} numberOfLines={1}>{p.name}</Text>
                <Text style={td}>{p.assigned}</Text><Text style={td}>{p.visited}</Text><Text style={td}>{p.demos}</Text>
                <Text style={[td, { fontWeight: "700" }]}>{p.mainSales}</Text>
                <Text style={[td, { flex: 1.4, color: colors.blue, fontWeight: "700" }]}>{p.followUpSales}</Text>
              </Pressable>
            )) : <Text style={{ color: colors.textSecondary, paddingVertical: 8 }}>No activity in this period</Text>}
          </Card>

          {d.followUpCredits.length ? (
            <>
              <SectionTitle>Follow-up sales: whose follow-up</SectionTitle>
              <Card>
                {d.followUpCredits.map((f: any) => (
                  <Pressable key={f.enquiryId} onPress={() => nav.navigate("Lead", { id: f.enquiryId })} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                    <Text style={{ color: colors.text }}><Text style={{ fontWeight: "700" }}>{f.followUpBy}</Text> followed up on <Text style={{ fontWeight: "700" }}>{f.closedBy}</Text>'s sale</Text>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{f.student} · {f.course} · {rupees(f.fee)} · {new Date(f.date).toLocaleDateString("en-IN")}</Text>
                  </Pressable>
                ))}
              </Card>
            </>
          ) : null}

          <SectionTitle>Sources</SectionTitle>
          <Card>{d.bySource.map((x: any) => <Line key={x.name} k={SOURCE_LABEL[x.name] ?? x.name} v={`${x.total} lead${x.total === 1 ? "" : "s"} · ${x.enrolled} enrolled`} onPress={() => open(SOURCE_LABEL[x.name] ?? x.name, `&source=${encodeURIComponent(x.name)}`)} />)}</Card>

          <SectionTitle>Courses</SectionTitle>
          <Card>{d.byCourse.map((x: any) => {
            const cid = courseId(x.name);
            return <Line key={x.name} k={x.name} v={`${x.total} · ${x.enrolled} enrolled`} onPress={cid ? () => open(x.name, `&courseId=${cid}`) : undefined} />;
          })}</Card>

          {d.lostReasons.length ? (
            <>
              <SectionTitle>Lost reasons</SectionTitle>
              <Card>{d.lostReasons.map((x: any) => <Line key={x.name} k={x.name} v={String(x.total)} onPress={() => open(`Lost: ${x.name}`, `&lostReason=${encodeURIComponent(x.name)}`)} />)}</Card>
            </>
          ) : null}
        </>
      )}
    </ScrollView>
  );
}

const th = { flex: 1, textAlign: "right" as const, color: colors.textSecondary, fontSize: 11, fontWeight: "600" as const };
const td = { flex: 1, textAlign: "right" as const, color: colors.text, fontVariant: ["tabular-nums" as const] };

function Line({ k, v, onPress }: { k: string; v: string; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", paddingVertical: 8 }, pressed && { backgroundColor: colors.navyTint }]}>
      <Text style={{ color: colors.text, flex: 1 }}>{k}</Text>
      <Text style={{ color: colors.textSecondary }}>{v}</Text>
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} style={{ marginLeft: 4 }} /> : null}
    </Pressable>
  );
}
