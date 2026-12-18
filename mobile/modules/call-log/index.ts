import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

interface NativeCallLog {
  hasPermission(): boolean;
  lastCallTo(phone: string, sinceMs: number): Promise<string | null>;
}

/** Android only: missing on iPhone, on the web, and in app builds made before this module existed. */
const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeCallLog>("CallLog") : null;

export interface PhoneCall { startedAt: number; seconds: number; type: "outgoing" | "incoming" | "missed" | "other" }

export const callLogAvailable = () => !!native;
export const callLogAllowed = () => { try { return !!native?.hasPermission(); } catch { return false; } };

/** The most recent call to this number since `sinceMs`, from the phone's call log. */
export async function lastCallTo(phone: string, sinceMs: number): Promise<PhoneCall | null> {
  if (!native) return null;
  try {
    const json = await native.lastCallTo(phone, sinceMs);
    return json ? (JSON.parse(json) as PhoneCall) : null;
  } catch {
    return null;
  }
}
