import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "./api";

export interface Me { id: string; name: string; email: string; role: string; rank: number }
export interface Org { id: string; name: string; code: string }
export interface Meta {
  courses: { id: string; name: string; group: string }[];
  branches: { id: string; name: string; address?: string | null }[];
  team: { id: string; name: string; role: string }[];
  templates: { key: string; name: string; body: string }[];
  lostReasons: string[];
  sources: string[];
}

interface SessionState {
  ready: boolean; me: Me | null; orgs: Org[]; orgId: string | null; meta: Meta | null;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
  switchOrg(id: string): Promise<void>;
  refreshMeta(): Promise<void>;
}

const Ctx = createContext<SessionState>(null as any);
export const useSession = () => useContext(Ctx);

/** Ranks match the API: manager = 4, lead = 3, executive = 2, intern = 1. */
export const isManager = (me: Me | null) => (me?.rank ?? 0) >= 4;
export const isLeadOrAbove = (me: Me | null) => (me?.rank ?? 0) >= 3;

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [orgId, setOrgId] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);

  const logout = useCallback(async () => {
    await api.setSession(null, null);
    setMe(null); setOrgs([]); setOrgId(null); setMeta(null);
  }, []);

  const refreshMeta = useCallback(async () => { setMeta(await api.get<Meta>("/meta")); }, []);

  useEffect(() => {
    api.setUnauthorizedHandler(() => void logout());
    (async () => {
      const saved = await api.load();
      if (saved.token) {
        try {
          const r = await api.get("/me");
          const org = r.organizations.find((o: Org) => o.id === saved.orgId) ?? r.organizations[0];
          await api.setSession(saved.token, org?.id ?? null);
          setMe(r.user); setOrgs(r.organizations); setOrgId(org?.id ?? null);
          if (org) setMeta(await api.get<Meta>("/meta"));
        } catch {
          // offline or expired: keep the login screen
        }
      }
      setReady(true);
    })();
  }, [logout]);

  const login = async (email: string, password: string) => {
    const r = await api.post("/auth/login", { email, password });
    const org = r.organizations[0];
    if (!org) throw new Error("Your account has no organization yet. Ask an admin.");
    await api.setSession(r.token, org.id);
    setMe(r.user); setOrgs(r.organizations); setOrgId(org.id);
    setMeta(await api.get<Meta>("/meta"));
  };

  const switchOrg = async (id: string) => {
    const saved = await api.load();
    await api.setSession(saved.token, id);
    setOrgId(id);
    setMeta(await api.get<Meta>("/meta"));
  };

  return <Ctx.Provider value={{ ready, me, orgs, orgId, meta, login, logout, switchOrg, refreshMeta }}>{children}</Ctx.Provider>;
}
