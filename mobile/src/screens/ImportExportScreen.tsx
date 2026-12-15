import React, { useRef, useState } from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { api } from "../lib/api";
import { Alert } from "../lib/dialog";
import { isFounder, useSession } from "../lib/session";
import { Badge, Button, Card, Chips, ErrorBox, Select, SectionTitle } from "../components/ui";
import { RangePicker, type Range } from "../components/RangePicker";
import { colors, space } from "../theme";

const WEB = Platform.OS === "web";

/** Open a 10-minute download link (export or template) in the browser / phone browser. */
async function download(kind: "export" | "template", params: Record<string, string>) {
  try {
    const r = await api.post<{ url: string }>("/data/link", { kind, params });
    if (WEB) globalThis.open?.(r.url, "_blank"); else await Linking.openURL(r.url);
  } catch (e: any) {
    Alert.alert("Download", e?.message ?? "Could not start the download");
  }
}

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });
}

export default function ImportExportScreen() {
  const { meta, me } = useSession();
  // ---- export
  const [range, setRange] = useState<Range>({ query: "days=3650", label: "All time" });
  const [allTime, setAllTime] = useState<string>("all");
  const [format, setFormat] = useState<string>("xlsx");
  const [stage, setStage] = useState<string>("any");
  // ---- import
  const inputRef = useRef<any>(null);
  const [file, setFile] = useState<{ name: string; b64: string } | null>(null);
  const [duplicates, setDuplicates] = useState<string>("skip");
  const [owner, setOwner] = useState<string>("me");
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportParams = () => {
    const p: Record<string, string> = { format };
    if (allTime === "range") new URLSearchParams(range.query).forEach((v, k) => { p[k] = v; });
    if (stage !== "any") p.stage = stage;
    return p;
  };

  const run = async (mode: "preview" | "commit") => {
    if (!file) return;
    setBusy(true); setError(null); if (mode === "preview") setResult(null);
    try {
      const r = await api.post("/data/import", { fileName: file.name, contentBase64: file.b64, mode, duplicates, defaultOwner: owner });
      if (mode === "preview") setPreview(r); else { setResult(r); setPreview(null); }
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const pick = () => inputRef.current?.click();
  const onFile = async (e: any) => {
    const f: File | undefined = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (f.size > 18 * 1024 * 1024) return setError("File is larger than 18 MB. Split it into smaller files.");
    setPreview(null); setResult(null); setError(null);
    setFile({ name: f.name, b64: await readFileBase64(f) });
  };

  return (
    <ScrollView style={{ backgroundColor: colors.surface }} contentContainerStyle={{ padding: space(4), paddingBottom: space(16) }}>
      <ErrorBox message={error} />

      {isFounder(me) ? <>
      <SectionTitle>Export leads</SectionTitle>
      <Card>
        <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
          Excel includes sheets for Leads, Notes, Follow-ups, Visits and demos, and Enrolments. CSV has the Leads sheet only. You get every lead you are allowed to see.
        </Text>
        <Chips value={format} onChange={setFormat} options={[{ value: "xlsx", label: "Excel (.xlsx)" }, { value: "csv", label: "CSV" }]} />
        <Chips value={allTime} onChange={setAllTime} options={[{ value: "all", label: "All leads" }, { value: "range", label: "Received in a period" }]} />
        {allTime === "range" && <RangePicker initial="30" onChange={setRange} />}
        <Select label="Stage" value={stage} onChange={setStage} options={[
          { value: "any", label: "Any stage" }, { value: "NEW", label: "New" }, { value: "CONTACTED", label: "Contacted" },
          { value: "VISIT_SCHEDULED", label: "Visit scheduled" }, { value: "VISITED", label: "Visited" }, { value: "DEMO_SCHEDULED", label: "Demo scheduled" },
          { value: "DEMO_COMPLETED", label: "Demo completed" }, { value: "ENROLLED", label: "Enrolled" }, { value: "LOST", label: "Lost" },
        ]} />
        <Button title="Download export" icon="download-outline" onPress={() => download("export", exportParams())} />
      </Card>
      </> : null}

      <SectionTitle>Import leads</SectionTitle>
      {!WEB ? (
        <Card>
          <Text style={{ color: colors.text }}>Bulk import is done in the web version of the CRM on a computer.</Text>
          <Text style={{ color: colors.textSecondary, marginTop: 6 }}>Open {api.baseUrl}/app in a browser, sign in, then More → Import and export.</Text>
          <Button kind="secondary" compact title="Download the import template" icon="document-outline" style={{ marginTop: space(3) }} onPress={() => download("template", { format: "xlsx" })} />
        </Card>
      ) : (
        <Card>
          <Text style={{ color: colors.text, marginBottom: 6 }}>
            Upload your existing leads from Excel (.xlsx) or CSV: names, phone numbers, course, stage, owner, notes, next follow-up, enrolment fee.
          </Text>
          <Text style={{ color: colors.textSecondary, marginBottom: space(3) }}>
            Column names like "Student Name", "Mobile Number", "Remarks" or "Counsellor" are recognised. Up to 5,000 rows per file. You see a preview before anything is saved.
          </Text>
          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap", marginBottom: space(3) }}>
            <Button kind="secondary" compact title="Template (Excel)" icon="document-outline" onPress={() => download("template", { format: "xlsx" })} />
            <Button kind="secondary" compact title="Template (CSV)" icon="document-outline" onPress={() => download("template", { format: "csv" })} />
          </View>
          {React.createElement("input", { ref: inputRef, type: "file", accept: ".xlsx,.csv,.txt", style: { display: "none" }, onChange: onFile })}
          <Button title={file ? `Change file (${file.name})` : "Choose file"} icon="cloud-upload-outline" kind={file ? "secondary" : "primary"} onPress={pick} />
          {file && (
            <View style={{ marginTop: space(3) }}>
              <Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 }}>If a phone number is already in the CRM</Text>
              <Chips value={duplicates} onChange={(v) => { setDuplicates(v); setPreview(null); }} options={[
                { value: "skip", label: "Skip it" }, { value: "update", label: "Update the existing lead (add notes and follow-up)" },
              ]} />
              <Select label="Owner for rows with no (or an unknown) owner" value={owner} onChange={(v) => { setOwner(v); setPreview(null); }} options={[
                { value: "me", label: `Me (${me?.name ?? ""})` }, { value: "auto", label: "Share out automatically (least busy counsellor)" },
                ...(meta?.team ?? []).filter((u) => u.id !== me?.id).map((u) => ({ value: u.id, label: u.name })),
              ]} />
              <Button title="Check the file (preview)" icon="eye-outline" loading={busy && !preview} onPress={() => run("preview")} />
            </View>
          )}
        </Card>
      )}

      {preview && (
        <Card style={{ borderColor: colors.navy }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.navy, marginBottom: 8 }}>Preview of {file?.name}: nothing saved yet</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
            <Badge label={`${preview.total} rows`} tone="navy" />
            <Badge label={`${preview.newLeads} new leads`} tone="success" />
            <Badge label={`${preview.duplicates} already in CRM (${duplicates === "skip" ? "skipped" : "updated"})`} tone="info" />
            <Badge label={`${preview.invalid} with errors (skipped)`} tone={preview.invalid ? "danger" : "neutral"} />
            <Badge label={`${preview.withFollowUp} with next follow-up`} tone="neutral" />
            <Badge label={`${preview.enrolled} enrolled`} tone="neutral" />
          </View>
          {preview.unknownHeaders?.length ? <Text style={{ color: colors.warning, marginBottom: 6 }}>Columns not used: {preview.unknownHeaders.join(", ")}</Text> : null}
          {preview.sample?.length ? (
            <>
              <Text style={{ fontWeight: "600", color: colors.text, marginTop: 4 }}>First rows</Text>
              {preview.sample.map((x: any) => (
                <Text key={x.row} style={{ color: colors.textSecondary }}>Row {x.row}: {x.name} · {x.phone} · {x.course || "no course"} · {x.stage}{x.owner ? ` · ${x.owner}` : ""}{x.duplicate ? " · already in CRM" : ""}</Text>
              ))}
            </>
          ) : null}
          {preview.problems?.length ? (
            <>
              <Text style={{ fontWeight: "600", color: colors.text, marginTop: 8 }}>Rows to check ({preview.problems.length}{preview.problems.length >= 300 ? "+" : ""})</Text>
              {preview.problems.slice(0, 100).map((x: any) => (
                <Text key={x.row} style={{ color: x.errors.length ? colors.danger : colors.warning, fontSize: 13 }}>
                  Row {x.row}{x.name ? ` (${x.name})` : ""}: {[...x.errors, ...x.warnings].join("; ")}
                </Text>
              ))}
            </>
          ) : null}
          <Button style={{ marginTop: space(3) }} title={`Import ${preview.valid} rows`} icon="checkmark-done" loading={busy} disabled={!preview.valid}
            onPress={() => Alert.alert("Import now?", `${preview.newLeads} new leads will be added${preview.duplicates ? ` and ${preview.duplicates} existing leads ${duplicates === "skip" ? "skipped" : "updated"}` : ""}.`, [
              { text: "Cancel", style: "cancel" }, { text: "Import", onPress: () => run("commit") },
            ])} />
        </Card>
      )}

      {result && (
        <Card style={{ borderColor: colors.success }}>
          <Text style={{ fontSize: 16, fontWeight: "700", color: colors.success }}>Import finished</Text>
          <Text style={{ color: colors.text, marginTop: 6 }}>{result.created} new leads added · {result.updated} updated · {result.skipped} skipped · {result.invalid} row{result.invalid === 1 ? "" : "s"} with errors not imported</Text>
          {result.failed?.length ? result.failed.map((f: any) => <Text key={f.row} style={{ color: colors.danger }}>Row {f.row}: {f.error}</Text>) : null}
          <Text style={{ color: colors.textSecondary, marginTop: 6 }}>Imported leads appear in Leads and Reports. Their next follow-ups are on the owners' Today screens.</Text>
        </Card>
      )}
    </ScrollView>
  );
}
