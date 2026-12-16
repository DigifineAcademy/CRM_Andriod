/**
 * Phone notifications with sound:
 * 1. Reminders: alarms scheduled on this phone for every open step (call back, follow-up, reminder)
 *    and for visits/demos (30 min before and at the time). They ring even with the app closed.
 * 2. Alerts from the server (new lead, enrolment to approve, a team member inactive): the app checks
 *    every minute while open and about every 15 minutes in the background, and shows each new one.
 */
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import * as TaskManager from "expo-task-manager";
import * as BackgroundTask from "expo-background-task";
import * as SecureStore from "./storage";
import { api } from "./api";

const REMINDER_CHANNEL = "reminders";
const ALERT_CHANNEL = "alerts";
const BG_TASK = "digifine-crm-background-check";
const SINCE_KEY = "notifSince";

if (Platform.OS !== "web") try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
    }),
  });
} catch {
  // notifications unavailable; the app still works
}

let ready = false;
const WEB = Platform.OS === "web";
export async function setupNotifications(): Promise<boolean> {
  if (WEB) return false; // the web version shows alerts in the bell / Notifications screen instead
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL, {
      name: "Reminders (calls, follow-ups, visits, demos)", importance: Notifications.AndroidImportance.MAX,
      sound: "default", vibrationPattern: [0, 400, 250, 400], enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
    await Notifications.setNotificationChannelAsync(ALERT_CHANNEL, {
      name: "Alerts (new leads, approvals, team)", importance: Notifications.AndroidImportance.HIGH,
      sound: "default", vibrationPattern: [0, 250, 150, 250], enableVibrate: true,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  ready = granted;
  return granted;
}

const SESSION_LABEL: Record<string, string> = { CAMPUS_VISIT: "Campus visit", COUNSELLING_CALL: "Counselling call", DEMO_CLASS: "Demo class" };
const timeText = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

/** Replace this phone's reminder alarms with the current open steps and visits/demos. */
export async function syncReminders(background = false) {
  if (WEB || !ready || !api.signedIn) return;
  const r = await api.get<{ tasks: any[]; sessions: any[] }>("/reminders", { background });
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((n) => n.content.data?.kind === "reminder").map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
  const now = Date.now();
  const plan: { at: number; title: string; body: string; enquiryId: string }[] = [];
  for (const t of r.tasks) {
    const at = new Date(t.dueAt).getTime();
    if (at <= now + 5_000) continue; // overdue ones are on the Today screen
    plan.push({ at, title: `${t.title}: ${t.enquiry.contact.name}`, body: `${t.enquiry.course?.name ?? "Lead"} · due ${timeText(t.dueAt)}. Tap to open.`, enquiryId: t.enquiryId });
  }
  for (const s of r.sessions) {
    const at = new Date(s.scheduledAt).getTime();
    const what = `${SESSION_LABEL[s.type] ?? "Session"}${s.mode === "ONLINE" ? " (online)" : s.branch ? ` at ${s.branch.name}` : ""}`;
    if (at - 30 * 60_000 > now) plan.push({ at: at - 30 * 60_000, title: `In 30 min: ${what}`, body: `${s.enquiry.contact.name} · ${timeText(s.scheduledAt)}`, enquiryId: s.enquiryId });
    if (at > now) plan.push({ at, title: `Now: ${what}`, body: `${s.enquiry.contact.name}. Mark visited or no-show after.`, enquiryId: s.enquiryId });
  }
  plan.sort((a, b) => a.at - b.at);
  for (const p of plan.slice(0, 60)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: p.title, body: p.body, sound: "default", data: { kind: "reminder", enquiryId: p.enquiryId }, priority: Notifications.AndroidNotificationPriority.MAX },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(p.at), channelId: REMINDER_CHANNEL },
    });
  }
}

/** Show server alerts that arrived since the last check. Returns the unread count. */
export async function pollAlerts(background = false): Promise<number> {
  if (!api.signedIn) return 0;
  const since = await SecureStore.getItemAsync(SINCE_KEY);
  const r = await api.get<{ items: any[]; unread: number }>(`/notifications${since ? `?since=${encodeURIComponent(since)}` : "?limit=1"}`, { background });
  if (!since) {
    // first run on this phone: start from now instead of replaying old alerts
    await SecureStore.setItemAsync(SINCE_KEY, r.items[0]?.createdAt ?? new Date().toISOString());
    return r.unread;
  }
  if (r.items.length) {
    await SecureStore.setItemAsync(SINCE_KEY, r.items[0].createdAt);
    if (ready) {
      for (const n of [...r.items].reverse().slice(-10)) {
        await Notifications.scheduleNotificationAsync({
          content: { title: n.title, body: n.body, sound: "default", data: { kind: "alert", id: n.id, type: n.type, enquiryId: n.enquiryId, subjectUserId: n.subjectUserId, organizationId: n.organizationId } },
          trigger: Platform.OS === "android" ? { channelId: ALERT_CHANNEL } : null,
        });
      }
    }
  }
  return r.unread;
}

export async function resetAlerts() {
  await SecureStore.deleteItemAsync(SINCE_KEY);
  if (!WEB) await Notifications.cancelAllScheduledNotificationsAsync();
}

if (Platform.OS !== "web") try { TaskManager.defineTask(BG_TASK, async () => {
  try {
    await api.load();
    if (!api.signedIn) return BackgroundTask.BackgroundTaskResult.Success;
    const perm = await Notifications.getPermissionsAsync();
    ready = perm.granted;
    await pollAlerts(true);
    await syncReminders(true);
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
}); } catch {
  // background checks unavailable on this phone
}

export async function registerBackgroundCheck() {
  if (WEB) return;
  try {
    if (!(await TaskManager.isTaskRegisteredAsync(BG_TASK))) {
      await BackgroundTask.registerTaskAsync(BG_TASK, { minimumInterval: 15 });
    }
  } catch {
    // background work not available on this phone; foreground checks still run
  }
}
