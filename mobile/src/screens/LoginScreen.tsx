import React, { useEffect, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View, Platform } from "react-native";
import { api } from "../lib/api";
import { useSession, type CodeStep } from "../lib/session";
import { Button, ErrorBox, Field } from "../components/ui";
import { colors, space } from "../theme";

export default function LoginScreen() {
  const { login, signedOutReason } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [server, setServer] = useState(api.baseUrl);
  const [showServer, setShowServer] = useState(!api.baseUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<CodeStep | null>(null);

  const submit = async () => {
    setError(null);
    if (!server.trim()) { setShowServer(true); return setError("Enter the CRM server address"); }
    setBusy(true);
    try {
      await api.setBaseUrl(server);
      const next = await login(email.trim(), password);
      if (next) { setStep(next); setPassword(""); }
    } catch (e: any) {
      setError(e?.message ?? "Could not sign in");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(6), paddingTop: space(20), maxWidth: 480, width: "100%", alignSelf: "center" }} keyboardShouldPersistTaps="handled">
        <View style={{ marginBottom: space(10), alignItems: "center" }}>
          <Image source={require("../../assets/logo-full.png")} style={{ width: 280, height: 90 }} resizeMode="contain" accessibilityLabel="D.A.D.E, Digifine Academy of Digital Education" />
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.navy, marginTop: space(6) }}>Sales CRM</Text>
        </View>
        {step ? (
          <CodeEntry step={step} onBack={() => { setStep(null); setError(null); }} />
        ) : (
          <>
            {signedOutReason && !error ? (
              <View style={{ backgroundColor: colors.surface, borderRadius: 10, padding: space(3), marginBottom: space(3) }}>
                <Text style={{ color: colors.text }}>{signedOutReason}</Text>
              </View>
            ) : null}
            <ErrorBox message={error} />
            <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" onSubmitEditing={submit} />
            {showServer && (
              <Field label="Server address" value={server} onChangeText={setServer} autoCapitalize="none" keyboardType="url" placeholder="https://crm.digifine.in" />
            )}
            <Button title="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
            {!showServer && (
              <Pressable onPress={() => setShowServer(true)} style={{ padding: space(4), alignItems: "center" }}>
                <Text style={{ color: colors.textSecondary }}>Server: {api.baseUrl} · change</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Second step: the 6-digit code emailed to the person. */
function CodeEntry({ step, onBack }: { step: CodeStep; onBack: () => void }) {
  const { verifyCode, resendCode } = useSession();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(step.resendInSeconds);
  const [sentTo, setSentTo] = useState(step.sentTo);
  const sending = useRef(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async (value = code) => {
    if (sending.current || value.length !== 6) return;
    sending.current = true; setBusy(true); setError(null); setInfo(null);
    try {
      await verifyCode(step.challengeId, value);
    } catch (e: any) {
      setError(e?.message ?? "Could not check the code");
      setCode("");
    } finally {
      sending.current = false; setBusy(false);
    }
  };

  const resend = async () => {
    setError(null); setInfo(null);
    try {
      const r = await resendCode(step.challengeId);
      setSentTo(r.sentTo); setWait(r.resendInSeconds); setCode("");
      setInfo(`A new code was sent to ${r.sentTo}.`);
    } catch (e: any) {
      setError(e?.message ?? "Could not send a new code");
    }
  };

  const ended = error && /sign in again|password again/i.test(error);
  return (
    <View>
      <Text style={{ fontSize: 18, fontWeight: "700", color: colors.text, marginBottom: space(2) }}>Enter your sign-in code</Text>
      <Text style={{ color: colors.textSecondary, marginBottom: space(4) }}>
        We emailed a 6-digit code to {sentTo}. It expires in {Math.round(step.expiresInSeconds / 60)} minutes.
      </Text>
      <ErrorBox message={error} />
      {info ? <Text style={{ color: colors.success, marginBottom: space(3) }}>{info}</Text> : null}
      <TextInput
        value={code} autoFocus keyboardType="number-pad" maxLength={6} textContentType="oneTimeCode" autoComplete="one-time-code"
        onChangeText={(v) => { const d = v.replace(/\D/g, "").slice(0, 6); setCode(d); if (d.length === 6) void verify(d); }}
        placeholder="000000" placeholderTextColor={colors.border} accessibilityLabel="6-digit sign-in code"
        style={{ fontSize: 32, letterSpacing: 12, textAlign: "center", borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingVertical: 14, color: colors.text, marginBottom: space(4) }}
      />
      {ended ? (
        <Button title="Sign in again" onPress={onBack} />
      ) : (
        <Button title="Continue" onPress={() => verify()} loading={busy} disabled={code.length !== 6} />
      )}
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: space(4) }}>
        <Pressable onPress={onBack} style={{ padding: space(2) }}><Text style={{ color: colors.textSecondary }}>Back</Text></Pressable>
        <Pressable onPress={resend} disabled={wait > 0 || !!ended} style={{ padding: space(2) }}>
          <Text style={{ color: wait > 0 || ended ? colors.textSecondary : colors.navy, fontWeight: "600" }}>
            {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
          </Text>
        </Pressable>
      </View>
      <Text style={{ color: colors.textSecondary, marginTop: space(4), fontSize: 13 }}>
        No email? Check Spam, and make sure the email address on your account is correct. The founder can fix it in Users and access.
      </Text>
    </View>
  );
}
