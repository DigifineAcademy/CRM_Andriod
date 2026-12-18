import { AppState, Linking, PermissionsAndroid, Platform } from "react-native";
import { callLogAllowed, callLogAvailable } from "../../modules/call-log";
import * as Store from "./storage";
import { Alert } from "./dialog";
import { api } from "./api";

/**
 * Open WhatsApp on this phone, straight into the lead's chat, with the template typed in.
 * The CRM logs the click; the counsellor sends the message themselves.
 */
export async function openWhatsApp(enquiryId: string, templateKey?: string | null, taskId?: string) {
  try {
    const r = await api.post<{ url: string }>(`/enquiries/${enquiryId}/whatsapp`, { templateKey: templateKey ?? null, taskId });
    await Linking.openURL(r.url);
  } catch (e: any) {
    Alert.alert("WhatsApp", e?.message ?? "Could not open WhatsApp");
  }
}

let pendingCall: { enquiryId: string; onReturn: (id: string) => void } | null = null;
let left = false;
AppState.addEventListener("change", (state) => {
  if (state !== "active") { if (pendingCall) left = true; return; }
  if (pendingCall && left) {
    const p = pendingCall;
    pendingCall = null; left = false;
    setTimeout(() => p.onReturn(p.enquiryId), 300);
  }
});

/**
 * Dial with the phone's own dialer (personal SIM). When the counsellor comes back to the app,
 * `onReturn` opens the "log this call" screen so the outcome is never forgotten.
 */
export async function startCall(enquiryId: string, phone: string, onReturn: (enquiryId: string) => void) {
  await askCallLogOnce();
  lastDial.set(enquiryId, { phone, at: Date.now() });
  pendingCall = { enquiryId, onReturn };
  left = false;
  try {
    await Linking.openURL(`tel:${phone}`);
  } catch {
    pendingCall = null;
    Alert.alert("Call", "Could not open the phone dialer");
  }
}

/** The number and time of the last call started from the CRM, per lead, so the call log screen can find the call. */
export const lastDial = new Map<string, { phone: string; at: number }>();

/**
 * Android: ask once for the call log, so the CRM can fill in how long each call lasted.
 * Asking again is left to the call log screen's "Allow" button.
 */
export async function askCallLogOnce() {
  if (Platform.OS !== "android" || !callLogAvailable() || callLogAllowed()) return;
  if ((await Store.getItemAsync("callLogAsked").catch(() => null)) === "1") return;
  await Store.setItemAsync("callLogAsked", "1").catch(() => {});
  await requestCallLog();
}

export async function requestCallLog() {
  if (Platform.OS !== "android" || !callLogAvailable()) return false;
  try {
    const r = await PermissionsAndroid.request("android.permission.READ_CALL_LOG" as any, {
      title: "Record how long your calls last",
      message: "The CRM reads only the call you just made to the lead, to fill in how long it lasted. Nothing else from your call history is read.",
      buttonPositive: "Allow", buttonNegative: "Not now",
    });
    return r === PermissionsAndroid.RESULTS.GRANTED;
  } catch { return false; }
}
