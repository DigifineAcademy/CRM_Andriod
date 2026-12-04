import * as SecureStore from "expo-secure-store";
import Constants from "expo-constants";

let baseUrl: string = (Constants.expoConfig?.extra as any)?.apiUrl ?? "";
let token: string | null = null;
let orgId: string | null = null;
let onUnauthorized: (() => void) | null = null;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export const api = {
  async load() {
    baseUrl = (await SecureStore.getItemAsync("baseUrl")) ?? baseUrl;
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
  setUnauthorizedHandler(fn: () => void) { onUnauthorized = fn; },

  async request<T = any>(method: string, path: string, body?: unknown): Promise<T> {
    if (!baseUrl) throw new ApiError(0, "NO_SERVER", "Set the server address first");
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;
    if (orgId) headers["x-org-id"] = orgId;
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, "OFFLINE", "Cannot reach the server. Check your internet connection.");
    }
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      if (res.status === 401 && token) onUnauthorized?.();
      throw new ApiError(res.status, data?.error ?? "ERROR", data?.message ?? `Request failed (${res.status})`);
    }
    return data as T;
  },
  get: <T = any>(p: string) => api.request<T>("GET", p),
  post: <T = any>(p: string, b?: unknown) => api.request<T>("POST", p, b ?? {}),
  patch: <T = any>(p: string, b?: unknown) => api.request<T>("PATCH", p, b ?? {}),
};
