import React, { useState } from "react";
import { Image, KeyboardAvoidingView, Pressable, ScrollView, Text, View, Platform } from "react-native";
import { api } from "../lib/api";
import { useSession } from "../lib/session";
import { Button, ErrorBox, Field } from "../components/ui";
import { colors, space } from "../theme";

export default function LoginScreen() {
  const { login } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [server, setServer] = useState(api.baseUrl);
  const [showServer, setShowServer] = useState(!api.baseUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!server.trim()) { setShowServer(true); return setError("Enter the CRM server address"); }
    setBusy(true);
    try {
      await api.setBaseUrl(server);
      await login(email.trim(), password);
    } catch (e: any) {
      setError(e?.message ?? "Could not sign in");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: space(6), paddingTop: space(20) }} keyboardShouldPersistTaps="handled">
        <View style={{ marginBottom: space(10), alignItems: "center" }}>
          <Image source={require("../../assets/logo-full.png")} style={{ width: 280, height: 90 }} resizeMode="contain" accessibilityLabel="D.A.D.E, Digifine Academy of Digital Education" />
          <Text style={{ fontSize: 20, fontWeight: "800", color: colors.navy, marginTop: space(6) }}>Sales CRM</Text>
        </View>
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
