import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

export type Permission = "canAssignCalls" | "canAssignLeads" | "canMarkCancellations" | "canRecordEmi" | "canImport" | "canInactivityReport" | "canViewHistory";
export interface Me {
  id: string; name: string; email: string; role: string; rank: number; accessLevel: "ALL" | "ORGANIZATION" | "TEAM" | "SELF";
  permissions?: Partial<Record<Permission, boolean>>; emailVerified?: boolean;
}
/** The second sign-in step: a code was emailed. */
export interface CodeStep { challengeId: string; sentTo: string; expiresInSeconds: number; resendInSeconds: number; email: string }
export interface Org { id: string; name: string; code: string }

/** The organization the app opens on: Mumbai + Navi Mumbai (Vashi) for everyone in it, else their first. */
const homeOrg = (orgs: Org[]) =>
  orgs.find((o) => o.code === "MUM-NM") ?? orgs.find((o) => /mumbai|vashi/i.test(o.name)) ?? orgs[0];
export interface Meta {
  courses: { id: string; name: string; group: string }[];
  branches: { id: string; name: string; address?: string | null }[];
  team: { id: string; name: string; role: string; managerId?: string | null; accessLevel?: string }[];
  /** WhatsApp messages: headings with their messages, and single messages. */
  templateMenu: { name: string; key?: string; items?: { key: string; name: string }[] }[];
  lostReasons: string[];
  sources: string[];
}

interface SessionState {
  ready: boolean; me: Me | null; orgs: Org[]; orgId: string | null; meta: Meta | null;
  /** Returns a code step when the server emailed a sign-in code; otherwise the user is signed in. */
  login(email: string, password: string): Promise<CodeStep | null>;
  verifyCode(challengeId: string, code: string): Promise<void>;
  resendCode(challengeId: string): Promise<{ sentTo: string; resendInSeconds: number }>;
  logout(): Promise<void>;
  /** Why the app signed out on its own (e.g. 24 hours without activity), shown on the sign-in screen. */
  signedOutReason: string | null;
  switchOrg(id: string): Promise<void>;
  refreshMeta(): Promise<void>;
  /** Re-reads my permissions (the founder may have changed them). */
  refreshMe(): Promise<void>;
}

const Ctx = createContext<SessionState>(null as any);
export const useSession = () => useContext(Ctx);

/** Ranks match the API: manager = 4, lead = 3, executive = 2, intern = 1. */
export const isManager = (me: Me | null) => (me?.rank ?? 0) >= 4;
export const isLeadOrAbove = (me: Me | null) => (me?.rank ?? 0) >= 3;
/** Sees other people's work (team screen, team views): any access level except "own leads only". */
export const seesOthers = (me: Me | null) => !!me && me.accessLevel !== "SELF";
/** Only the founder (super admin role) manages users and access. */
export const isFounder = (me: Me | null) => me?.role === "SUPER_ADMIN";
/** Permission switches the founder turns on per person; the founder has all of them. */
export const can = (me: Me | null, p: Permission) => isFounder(me) || !!me?.permissions?.[p];

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [signedOutReason, setSignedOutReason] = useState<string | null>(null);

  const clear = useCallback(async () => {
    await api.setSession(null, null);
    setMe(null); setOrgs([]); setOrgId(null); setMeta(null);
  }, []);
  const logout = useCallback(async () => {
    // end this device's session on the server too; sign out locally even if offline
    await api.post("/auth/logout").catch(() => {});
    setSignedOutReason(null);
    await clear();
  }, [clear]);

  const refreshMeta = useCallback(async () => { setMeta(await api.get<Meta>("/meta")); }, []);
  const refreshMe = useCallback(async () => { const r = await api.get("/me"); setMe(r.user); setOrgs(r.organizations); }, []);

  useEffect(() => {
    api.setUnauthorizedHandler((code, message) => {
      if (code === "SIGNED_OUT_IDLE" || code === "SIGNED_OUT") setSignedOutReason(message);
      void clear();
    });
    (async () => {
      const saved = await api.load();
      if (saved.token) {
        try {
          const r = await api.get("/me");
          const org = homeOrg(r.organizations);
          await api.setSession(saved.token, org?.id ?? null);
          setMe(r.user); setOrgs(r.organizations); setOrgId(org?.id ?? null);
          if (org) setMeta(await api.get<Meta>("/meta"));
        } catch {
          // offline or expired: keep the login screen
        }
      }
      setReady(true);
    })();
  }, [clear]);

  const finishSignIn = async (r: any) => {
    // everyone starts in Mumbai + Navi Mumbai; Hyderabad is one tap away in the organization switcher
    const org = homeOrg(r.organizations);
    if (!org) throw new Error("Your account has no organization yet. Ask an admin.");
    await api.setSession(r.token, org.id);
    setMe(r.user); setOrgs(r.organizations); setOrgId(org.id);
    setMeta(await api.get<Meta>("/meta"));
  };

  const login = async (email: string, password: string): Promise<CodeStep | null> => {
    setSignedOutReason(null);
    const r = await api.post("/auth/login", { email, password });
    if (r.codeRequired) return { challengeId: r.challengeId, sentTo: r.sentTo, expiresInSeconds: r.expiresInSeconds, resendInSeconds: r.resendInSeconds, email };
    await finishSignIn(r);
    return null;
  };
  const verifyCode = async (challengeId: string, code: string) => finishSignIn(await api.post("/auth/verify", { challengeId, code }));
  const resendCode = (challengeId: string) => api.post("/auth/resend", { challengeId });

  const switchOrg = async (id: string) => {
    const saved = await api.load();
    await api.setSession(saved.token, id);
    setOrgId(id);
    setMeta(await api.get<Meta>("/meta"));
  };

  return <Ctx.Provider value={{ ready, me, orgs, orgId, meta, login, verifyCode, resendCode, logout, signedOutReason, switchOrg, refreshMeta, refreshMe }}>{children}</Ctx.Provider>;
}
