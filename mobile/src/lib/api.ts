import * as SecureStore from "./storage";
import Constants from "expo-constants";
import { Platform } from "react-native";

let baseUrl: string = (Constants.expoConfig?.extra as any)?.apiUrl ?? "";
let token: string | null = null;
let orgId: string | null = null;
let onUnauthorized: ((code: string, message: string) => void) | null = null;

/** Shown in the founder's user history next to each action, e.g. "Android 14 · app 0.4.0". */
const device = (() => {
  const app = (Constants.expoConfig?.version ?? "").trim();
  const os = Platform.OS === "ios" ? "iPhone" : Platform.OS === "android" ? "Android" : "Web";
  const ver = Platform.OS === "web" ? (globalThis.navigator?.userAgent ?? "").match(/(Chrome|Firefox|Safari|Edg)\/[\d]+/)?.[0] ?? "" : String(Platform.Version ?? "");
  // return [`${os}${ver ? ` ${ver}` : ""}`, app ? `app ${app}` : ""].filter(Boolean).join(" · ");
  return [`${os}${ver ? ` ${ver}` : ""}`, app ? `app ${app}` : ""].filter(Boolean).join(" - ");
})();

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const api = {
  async load() {
    baseUrl = (await SecureStore.getItemAsync("baseUrl")) ?? baseUrl;
    // The web version is served by the CRM server itself (at /app), so it talks to the same address.
    if (!baseUrl && Platform.OS === "web" && globalThis.location?.pathname.startsWith("/app")) baseUrl = globalThis.location.origin;
    token = await SecureStore.getItemAsync("token");
    orgId = await SecureStore.getItemAsync("orgId");
    return { baseUrl, token, orgId };
  },
  get baseUrl() { return baseUrl; },
  async setBaseUrl(url: string) {
    baseUrl = url.trim().replace(/\/+$/, "");
    await SecureStore.setItemAsync("baseUrl", baseUrl);
  },
  async setSession(t: string | null, o: string | null) {
    token = t; orgId = o;
    if (t) await SecureStore.setItemAsync("token", t); else await SecureStore.deleteItemAsync("token");
    if (o) await SecureStore.setItemAsync("orgId", o); else await SecureStore.deleteItemAsync("orgId");
  },
  setUnauthorizedHandler(fn: (code: string, message: string) => void) { onUnauthorized = fn; },

  get signedIn() { return !!token && !!baseUrl; },

  async request<T = any>(method: string, path: string, body?: unknown, opts: { background?: boolean; raw?: boolean } = {}): Promise<T> {
    if (!baseUrl) throw new ApiError(0, "NO_SERVER", "Set the server address first");
    const headers: Record<string, string> = { Accept: opts.raw ? "*/*" : "application/json", "x-device": device };
    // background checks must not count as "using the app" for inactivity tracking
    if (opts.background) headers["x-background"] = "1";
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    if (orgId) headers["x-org-id"] = orgId;
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch (e: any) {
      throw new ApiError(0, "OFFLINE", `Cannot reach the server at ${baseUrl}. Check the address and your internet connection.${e?.message ? ` (${e.message})` : ""}`);
    }
    const text = await res.text();
    if (opts.raw && res.ok) return text as T;
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch {
      // a proxy or tunnel answered instead of the CRM (for example the server is off)
      throw new ApiError(res.status, "BAD_RESPONSE", res.ok
        ? "Unexpected reply from the server"
        : `The server is not responding (error ${res.status}). Check that the CRM server is running.`);
    }
    if (!res.ok) {
      if (res.status === 401 && token) onUnauthorized?.(data?.error ?? "", data?.message ?? "");
      throw new ApiError(res.status, data?.error ?? "ERROR", data?.message ?? `Request failed (${res.status})`);
    }
    return data as T;
  },
  get: <T = any>(p: string, opts?: { background?: boolean; raw?: boolean }) => api.request<T>("GET", p, undefined, opts),
  post: <T = any>(p: string, b?: unknown) => api.request<T>("POST", p, b ?? {}),
  patch: <T = any>(p: string, b?: unknown) => api.request<T>("PATCH", p, b ?? {}),
  put: <T = any>(p: string, b?: unknown) => api.request<T>("PUT", p, b ?? {}),
};
