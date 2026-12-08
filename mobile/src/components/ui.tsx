import React, { useState } from "react";
import {
  ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type TextInputProps, type ViewStyle, type StyleProp,
} from "react-native";
import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, space } from "../theme";
import { STAGE_LABEL } from "../lib/format";

export function Button({ title, onPress, kind = "primary", icon, disabled, loading, style, compact }: {
  title: string; onPress?: () => void; kind?: "primary" | "secondary" | "danger" | "whatsapp" | "ghost";
  icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; compact?: boolean;
}) {
  const filled = kind === "primary" || kind === "whatsapp";
  const bg = kind === "primary" ? colors.navy : kind === "whatsapp" ? colors.whatsapp : colors.bg;
  const fg = filled ? "#fff" : kind === "danger" ? colors.danger : colors.navy;
  const border = kind === "danger" ? colors.danger : kind === "ghost" ? "transparent" : filled ? bg : colors.navy;
  return (
    <Pressable
      accessibilityRole="button" disabled={disabled || loading} onPress={onPress}
      style={({ pressed }) => [
        s.btn, compact && s.btnCompact, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 }, style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {icon && <Ionicons name={icon} size={compact ? 16 : 18} color={fg} style={{ marginRight: 6 }} />}
          <Text style={[s.btnText, { color: fg }, compact && { fontSize: 14 }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return <Pressable onPress={onPress} style={({ pressed }) => [s.card, pressed && { backgroundColor: colors.navyTint }, style]}>{children}</Pressable>;
  }
  return <View style={[s.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.section}>{children}</Text>
      {right}
    </View>
  );
}

export function Badge({ label, tone = "neutral" }: { label: string; tone?: "neutral" | "success" | "warning" | "danger" | "info" | "navy" }) {
  const map = {
    neutral: [colors.surface, colors.textSecondary], success: [colors.successBg, colors.success], warning: [colors.warningBg, colors.warning],
    danger: [colors.dangerBg, colors.danger], info: [colors.coldBg, colors.blue], navy: [colors.navyTint, colors.navy],
  } as const;
  const [bg, fg] = map[tone];
  return <View style={[s.badge, { backgroundColor: bg }]}><Text style={[s.badgeText, { color: fg }]}>{label}</Text></View>;
}

export const TempBadge = ({ t }: { t: string }) =>
  <Badge label={t === "HOT" ? "Hot" : t === "WARM" ? "Warm" : "Cold"} tone={t === "HOT" ? "danger" : t === "WARM" ? "warning" : "info"} />;

export const StageBadge = ({ stage }: { stage: string }) =>
  <Badge label={STAGE_LABEL[stage] ?? stage} tone={stage === "ENROLLED" ? "success" : stage === "LOST" ? "danger" : "navy"} />;

export function Field({ label, error, ...props }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.textSecondary} {...props} style={[s.input, props.multiline && { minHeight: 88, textAlignVertical: "top" }, props.style]} />
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

/** Dropdown: opens a full list in a sheet. */
export function Select<T extends string>({ label, value, options, onChange, placeholder = "Select" }: {
  label: string; value: T | null | undefined; options: { value: T; label: string }[]; onChange: (v: T) => void; placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={s.label}>{label}</Text>
      <Pressable onPress={() => setOpen(true)} style={[s.input, s.selectRow]}>
        <Text style={{ color: current ? colors.text : colors.textSecondary, fontSize: 16, flex: 1 }}>{current?.label ?? placeholder}</Text>
        <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)} statusBarTranslucent navigationBarTranslucent>
        <Pressable style={s.backdrop} onPress={() => setOpen(false)} />
        {/* keep the last option clear of the phone's home / back buttons */}
        <View style={[s.sheet, { paddingBottom: insets.bottom + space(6) }]}>
          <Text style={[s.section, { marginBottom: space(2) }]}>{label}</Text>
          <ScrollView contentContainerStyle={{ paddingBottom: space(2) }}>
            {options.map((o) => (
              <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} style={({ pressed }) => [s.option, (pressed || o.value === value) && { backgroundColor: colors.navyTint }]}>
                <Text style={{ fontSize: 16, color: colors.text }}>{o.label}</Text>
                {o.value === value && <Ionicons name="checkmark" size={18} color={colors.navy} />}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** Chips for a short single choice. */
export function Chips<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, on && { backgroundColor: colors.navy, borderColor: colors.navy }]}>
            <Text style={{ color: on ? "#fff" : colors.navy, fontWeight: "600" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Android date then time dialogs. */
export function pickDateTime(initial: Date): Promise<Date | null> {
  return new Promise((resolve) => {
    DateTimePickerAndroid.open({
      value: initial, mode: "date", minimumDate: new Date(),
      onChange: (ev, date) => {
        if (ev.type !== "set" || !date) return resolve(null);
        DateTimePickerAndroid.open({
          value: initial, mode: "time", is24Hour: false,
          onChange: (ev2, time) => {
            if (ev2.type !== "set" || !time) return resolve(null);
            const d = new Date(date); d.setHours(time.getHours(), time.getMinutes(), 0, 0);
            resolve(d);
          },
        });
      },
    });
  });
}

export function DateTimeField({ label, value, onChange }: { label: string; value: Date | null; onChange: (d: Date) => void }) {
  return (
    <View style={{ marginBottom: space(3) }}>
      <Text style={s.label}>{label}</Text>
      <Pressable onPress={async () => { const d = await pickDateTime(value ?? new Date()); if (d) onChange(d); }} style={[s.input, s.selectRow]}>
        <Text style={{ fontSize: 16, flex: 1, color: value ? colors.text : colors.textSecondary }}>
          {value ? value.toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Pick date and time"}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

/** Date only (no time), e.g. a batch start date. */
export function DateField({ label, value, onChange, allowPast = true, placeholder = "Pick a date" }: {
  label: string; value: Date | null; onChange: (d: Date) => void; allowPast?: boolean; placeholder?: string;
}) {
  return (
    <View style={{ marginBottom: space(3) }}>
      {label ? <Text style={s.label}>{label}</Text> : null}
      <Pressable
        onPress={() => DateTimePickerAndroid.open({
          value: value ?? new Date(), mode: "date", minimumDate: allowPast ? undefined : new Date(),
          onChange: (ev, d) => { if (ev.type === "set" && d) onChange(d); },
        })}
        style={[s.input, s.selectRow]}
      >
        <Text style={{ fontSize: 16, flex: 1, color: value ? colors.text : colors.textSecondary }}>
          {value ? value.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

/** Time of day as "HH:MM" (24 h). */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (hm: string) => void }) {
  const [h, m] = value.split(":").map(Number);
  const shown = new Date(2000, 0, 1, h, m).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  return (
    <View style={{ marginBottom: space(3), flex: 1 }}>
      <Text style={s.label}>{label}</Text>
      <Pressable
        onPress={() => DateTimePickerAndroid.open({
          value: new Date(2000, 0, 1, h, m), mode: "time", is24Hour: false,
          onChange: (ev, d) => { if (ev.type === "set" && d) onChange(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`); },
        })}
        style={[s.input, s.selectRow]}
      >
        <Text style={{ fontSize: 16, flex: 1, color: colors.text }}>{shown}</Text>
        <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

/** "YYYY-MM-DD" for the phone's local date. */
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Small number tile; tappable when onPress is given. */
export function Tile({ label, value, tone = colors.navy, onPress, sub }: { label: string; value: string; tone?: string; onPress?: () => void; sub?: string }) {
  const body = (
    <>
      <Text style={{ fontSize: 20, fontWeight: "800", color: tone, fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.textSecondary }} numberOfLines={2}>{label}</Text>
      {sub ? <Text style={{ fontSize: 11, color: colors.textSecondary }}>{sub}</Text> : null}
    </>
  );
  const style = { flex: 1, backgroundColor: colors.bg, borderRadius: 12, borderWidth: 1, borderColor: colors.border, padding: 12 } as const;
  return onPress
    ? <Pressable onPress={onPress} style={({ pressed }) => [style, pressed && { backgroundColor: colors.navyTint }]}>{body}</Pressable>
    : <View style={style}>{body}</View>;
}

export function Empty({ text }: { text: string }) {
  return <Text style={{ color: colors.textSecondary, textAlign: "center", padding: space(6) }}>{text}</Text>;
}

export function Loading() {
  return <View style={{ padding: space(10) }}><ActivityIndicator color={colors.navy} size="large" /></View>;
}

export function ErrorBox({ message }: { message?: string | null }) {
  if (!message) return null;
  return <View style={s.errorBox}><Text style={{ color: colors.danger }}>{message}</Text></View>;
}

export const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: radius, borderWidth: 1.5, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingHorizontal: space(4) },
  btnCompact: { minHeight: 38, paddingHorizontal: space(3) },
  btnText: { fontSize: 16, fontWeight: "600" },
  card: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border, borderRadius: radius, padding: space(4), marginBottom: space(3) },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: space(4), marginBottom: space(2) },
  section: { fontSize: 15, fontWeight: "700", color: colors.navy, textTransform: "uppercase", letterSpacing: 0.4 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, alignSelf: "flex-start" },
  badgeText: { fontSize: 12, fontWeight: "700" },
  label: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, marginBottom: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, color: colors.text, backgroundColor: colors.bg },
  selectRow: { flexDirection: "row", alignItems: "center" },
  error: { color: colors.danger, marginTop: 4, fontSize: 13 },
  errorBox: { backgroundColor: colors.dangerBg, borderRadius: 10, padding: space(3), marginBottom: space(3) },
  backdrop: { flex: 1, backgroundColor: "rgba(31,32,55,0.35)" },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: space(4), maxHeight: "70%" },
  option: { paddingVertical: 14, paddingHorizontal: 8, borderRadius: 8, flexDirection: "row", justifyContent: "space-between" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: space(3) },
  chip: { borderWidth: 1.5, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
});
