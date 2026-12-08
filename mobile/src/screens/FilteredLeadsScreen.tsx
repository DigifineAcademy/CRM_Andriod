import React, { useCallback, useEffect, useState } from "react";
import { FlatList, RefreshControl, Text } from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import { api } from "../lib/api";
import { LeadCard } from "../components/LeadCard";
import { Empty, ErrorBox, Loading } from "../components/ui";
import { colors, space } from "../theme";

/** Leads behind a number tapped in Reports or Team. Route params: { title, query } (query string). */
export default function FilteredLeadsScreen() {
  const nav = useNavigation<any>();
  const { title, query, subtitle } = useRoute<any>().params;
  const [items, setItems] = useState<any[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => { nav.setOptions({ title }); }, [nav, title]);
  const load = useCallback(async (p = 1) => {
    try {
      setError(null);
      const r = await api.get(`/enquiries?${query}&pageSize=50&page=${p}`);
      setItems((prev) => (p === 1 ? r.items : [...(prev ?? []), ...r.items]));
      setTotal(r.total); setPage(p);
    } catch (e: any) { setError(e.message); }
  }, [query]);
  useEffect(() => { void load(1); }, [load]);

  if (!items) return error ? <ErrorBox message={error} /> : <Loading />;
  return (
    <FlatList
      style={{ backgroundColor: colors.surface }} data={items} keyExtractor={(i) => i.id}
      contentContainerStyle={{ padding: space(4) }}
      ListHeaderComponent={<>
        <ErrorBox message={error} />
        <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>{total} lead{total === 1 ? "" : "s"}{subtitle ? ` · ${subtitle}` : ""}</Text>
      </>}
      ListEmptyComponent={<Empty text="No leads" />}
      onEndReached={() => { if (items.length < total) void load(page + 1); }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(1); setRefreshing(false); }} />}
      renderItem={({ item }) => <LeadCard e={item} onPress={() => nav.navigate("Lead", { id: item.id })} />}
    />
  );
}
