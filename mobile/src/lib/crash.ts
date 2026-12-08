import { Platform } from "react-native";
import { File, Paths } from "expo-file-system";
import * as SecureStore from "./storage";

/** Crash details saved by the native crash recorder (plugins/withCrashLog.js), if the last run crashed. */
export async function readLastCrash(): Promise<string | null> {
  if (Platform.OS === "web") return null;
  try {
    const f = new File(Paths.document, "last-crash.txt");
    if (!f.exists) return null;
    const text = await f.text();
    return text?.trim() ? text : null;
  } catch {
    return null;
  }
}

export function clearLastCrash() {
  if (Platform.OS === "web") return;
  try {
    const f = new File(Paths.document, "last-crash.txt");
    if (f.exists) f.delete();
  } catch {
    // nothing to clear
  }
}

/**
 * Safe start for phone reminders: if the app died while setting them up last time,
 * keep them off (the rest of the app still works) until the user turns them on again.
 */
const INIT = "notifInit", OFF = "notifDisabled";
export async function remindersAllowed(): Promise<boolean> {
  if (await SecureStore.getItemAsync(OFF)) return false;
  if ((await SecureStore.getItemAsync(INIT)) === "started") {
    await SecureStore.setItemAsync(OFF, "1");
    return false;
  }
  return true;
}
export const markRemindersStarting = () => SecureStore.setItemAsync(INIT, "started");
export const markRemindersStarted = () => SecureStore.deleteItemAsync(INIT);
export async function remindersTurnedOff() { return !!(await SecureStore.getItemAsync(OFF)); }
export async function turnRemindersBackOn() {
  await SecureStore.deleteItemAsync(OFF);
  await SecureStore.deleteItemAsync(INIT);
}
