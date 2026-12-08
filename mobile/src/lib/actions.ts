import { AppState, Linking } from "react-native";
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
  pendingCall = { enquiryId, onReturn };
  left = false;
  try {
    await Linking.openURL(`tel:${phone}`);
  } catch {
    pendingCall = null;
    Alert.alert("Call", "Could not open the phone dialer");
  }
}
