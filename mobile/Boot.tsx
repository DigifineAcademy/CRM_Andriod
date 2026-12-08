/**
 * Startup shell. Loads the app in protected steps so that any error while loading or drawing
 * shows on screen (with Share) instead of closing the app. Also shows the last native crash, if any.
 */
import React from "react";
import { ScrollView, Share, Text, View, Pressable } from "react-native";

type State = { error: string | null; App: React.ComponentType | null; crash: string | null; checked: boolean };

const box = { flex: 1, backgroundColor: "#FFFFFF", padding: 20, paddingTop: 60 } as const;
function Report({ title, text, onContinue }: { title: string; text: string; onContinue?: () => void }) {
  return (
    <View style={box}>
      <Text style={{ fontSize: 20, fontWeight: "800", color: "#393959" }}>{title}</Text>
      <Text style={{ color: "#6B6D85", marginVertical: 12 }}>Tap "Share report" and send it to your CRM developer (WhatsApp, email, or paste in chat).</Text>
      <ScrollView style={{ flex: 1, borderWidth: 1, borderColor: "#E3E5EE", borderRadius: 10, padding: 10, marginBottom: 12 }}>
        <Text selectable style={{ fontSize: 11, color: "#1F2037", fontFamily: "monospace" }}>{text}</Text>
      </ScrollView>
      <Pressable onPress={() => Share.share({ message: `Digifine CRM report\n\n${text.slice(0, 15000)}` })}
        style={{ backgroundColor: "#393959", borderRadius: 12, padding: 14, alignItems: "center", marginBottom: 10 }}>
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>Share report</Text>
      </Pressable>
      {onContinue ? (
        <Pressable onPress={onContinue} style={{ borderColor: "#393959", borderWidth: 1.5, borderRadius: 12, padding: 14, alignItems: "center" }}>
          <Text style={{ color: "#393959", fontWeight: "700", fontSize: 16 }}>Continue</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const describe = (e: any) => `${e?.name ?? "Error"}: ${e?.message ?? String(e)}\n\n${e?.stack ?? ""}`;

class Guard extends React.Component<{ children: React.ReactNode }, { error: string | null }> {
  state = { error: null as string | null };
  static getDerivedStateFromError(e: any) { return { error: describe(e) }; }
  render() {
    return this.state.error ? <Report title="Something went wrong on this screen" text={this.state.error} onContinue={() => this.setState({ error: null })} /> : this.props.children;
  }
}

export default class Boot extends React.Component<{}, State> {
  state: State = { error: null, App: null, crash: null, checked: false };

  componentDidMount() {
    // Errors thrown outside React (timers, promises) are shown instead of closing the app.
    const g: any = globalThis as any;
    const prev = g.ErrorUtils?.getGlobalHandler?.();
    g.ErrorUtils?.setGlobalHandler?.((e: any, isFatal?: boolean) => {
      if (isFatal) this.setState({ error: describe(e) });
      else prev?.(e, isFatal);
    });
    let crash: string | null = null;
    try {
      const { readLastCrash } = require("./src/lib/crash");
      readLastCrash().then((c: string | null) => this.load(c)).catch(() => this.load(null));
    } catch (e) {
      this.load(crash);
    }
  }

  load(crash: string | null) {
    try {
      const App = require("./App").default;
      this.setState({ App, crash, checked: true });
    } catch (e) {
      this.setState({ error: describe(e), crash, checked: true });
    }
  }

  render() {
    const { App, error, crash, checked } = this.state;
    if (crash) {
      return <Report title="The app closed unexpectedly last time" text={crash} onContinue={() => {
        try { require("./src/lib/crash").clearLastCrash(); } catch { /* ignore */ }
        this.setState({ crash: null });
      }} />;
    }
    if (error) return <Report title="The app could not start" text={error} onContinue={() => this.setState({ error: null })} />;
    if (!checked || !App) return <View style={box} />;
    return <Guard><App /></Guard>;
  }
}
