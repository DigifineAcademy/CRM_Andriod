import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Platform, ScrollView, Share, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { SessionProvider, isManager, seesOthers, useSession } from "./src/lib/session";
import { api } from "./src/lib/api";
import { pollAlerts, registerBackgroundCheck, setupNotifications, syncReminders } from "./src/lib/notify";
import { clearLastCrash, markRemindersStarted, markRemindersStarting, readLastCrash, remindersAllowed } from "./src/lib/crash";
import { Button } from "./src/components/ui";
import LoginScreen from "./src/screens/LoginScreen";
import TodayScreen from "./src/screens/TodayScreen";
import LeadsScreen from "./src/screens/LeadsScreen";
import LeadDetailScreen from "./src/screens/LeadDetailScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import FilteredLeadsScreen from "./src/screens/FilteredLeadsScreen";
import TeamScreen, { BellButton, MemberScreen, NotificationsScreen } from "./src/screens/TeamScreen";
import UsersScreen, { EditUserScreen } from "./src/screens/UsersScreen";
import ImportExportScreen from "./src/screens/ImportExportScreen";
import HistoryScreen from "./src/screens/HistoryScreen";
import DeletedLeadsScreen from "./src/screens/DeletedLeads";
import { PublicVisitorForm, VisitorFormScreen, VisitorLinksScreen } from "./src/screens/VisitorForms";
import { AudienceScreen, RegistrationScreen } from "./src/screens/Registration";
import { CollectionsScreen, EmiScheduleScreen, EnrolmentStatusScreen, RecordPaymentScreen } from "./src/screens/Emi";
import MyDayScreen from "./src/screens/MyDay";
import MoveLeadsScreen from "./src/screens/MoveLeads";
import FormFieldsScreen, { EditFormFieldScreen } from "./src/screens/FormFields";
import { CallListScreen, CallListsScreen, CallQueueScreen, CallsReportScreen, NewCallListScreen, ReassignCallsScreen } from "./src/screens/CallLists";
import MoreScreen, { ApprovalsScreen } from "./src/screens/MoreScreen";
import {
  AddNoteScreen, AddTaskScreen, BookSessionScreen, CompleteSessionScreen, ConvertScreen, EditLeadScreen,
  LogCallScreen, MarkLostScreen, QuickAddScreen,
} from "./src/screens/Forms";
import { colors } from "./src/theme";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
export const navRef = createNavigationContainerRef<any>();

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.navy, background: colors.surface, card: colors.bg, text: colors.text, border: colors.border } };
const header = { headerTintColor: colors.navy, headerTitleStyle: { color: colors.navy, fontWeight: "700" as const }, headerShadowVisible: false };

const UnreadCtx = React.createContext<{ unread: number; refresh: () => void }>({ unread: 0, refresh: () => {} });

function Home() {
  const { me, orgs, orgId } = useSession();
  const { unread } = React.useContext(UnreadCtx);
  const orgName = orgs.find((o) => o.id === orgId)?.name.replace("Digifine ", "") ?? "";
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: string; size: number }) => <Ionicons name={name} color={color} size={size} />;
  const bell = ({ navigation }: any) => ({ headerRight: () => <BellButton unread={unread} onPress={() => navigation.navigate("Notifications")} /> });
  return (
    <Tabs.Navigator screenOptions={{ ...header, tabBarActiveTintColor: colors.navy, tabBarInactiveTintColor: colors.textSecondary, tabBarLabelStyle: { fontSize: 11 } }}>
      <Tabs.Screen name="Today" component={TodayScreen} options={(p) => ({ ...bell(p), tabBarIcon: icon("today-outline"), headerTitle: `Today · ${orgName}` })} />
      <Tabs.Screen name="Leads" component={LeadsScreen} options={(p) => ({ ...bell(p), tabBarIcon: icon("people-outline") })} />
      <Tabs.Screen name="Add" component={QuickAddScreen} options={{ tabBarIcon: icon("add-circle-outline"), headerTitle: "Add lead" }} />
      {seesOthers(me) && <Tabs.Screen name="Team" component={TeamScreen} options={(p) => ({ ...bell(p), tabBarIcon: icon("people-circle-outline"), headerTitle: "My team" })} />}
      <Tabs.Screen name="Reports" component={DashboardScreen} options={(p) => ({ ...bell(p), tabBarIcon: icon("stats-chart-outline"), headerTitle: isManager(me) || seesOthers(me) ? "Reports" : "My numbers" })} />
      <Tabs.Screen name="More" component={MoreScreen} options={{ tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs.Navigator>
  );
}

/** While signed in: alarms, alerts, heartbeat for activity tracking, and background checks. */
function useLiveUpdates(signedIn: boolean) {
  const [unread, setUnread] = useState(0);
  // notifications open in their own organization (people in both organizations)
  const { orgId, orgs, switchOrg } = useSession();
  const orgRef = useRef({ orgId, orgs, switchOrg });
  orgRef.current = { orgId, orgs, switchOrg };
  const lastSync = useRef(0);
  const refresh = React.useCallback(() => {
    pollAlerts(false).then(setUnread).catch(() => {});
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    // Start reminders a moment after the app is on screen; if that ever crashed the app,
    // they stay off next time (More → Phone reminders turns them back on).
    const startTimer = setTimeout(async () => {
      try {
        if (!alive || !(await remindersAllowed())) { refresh(); return; }
        await markRemindersStarting();
        await setupNotifications().catch(() => false);
        await registerBackgroundCheck();
        await markRemindersStarted();
        if (alive) { refresh(); syncReminders().catch(() => {}); lastSync.current = Date.now(); }
      } catch {
        // keep the app usable without reminders
      }
    }, 2500);
    const beat = () => {
      if (AppState.currentState !== "active") return;
      api.post("/me/heartbeat").catch(() => {});
      refresh();
      if (Date.now() - lastSync.current > 5 * 60_000) { lastSync.current = Date.now(); syncReminders().catch(() => {}); }
    };
    const timer = setInterval(beat, 60_000);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") { lastSync.current = 0; beat(); } });
    // tapping a notification opens the lead or the team member
    const tap = Notifications.addNotificationResponseReceivedListener((r) => {
      const data: any = r.notification.request.content.data ?? {};
      const o = orgRef.current;
      const switching = data.organizationId && data.organizationId !== o.orgId && o.orgs.some((x) => x.id === data.organizationId)
        ? o.switchOrg(data.organizationId).catch(() => {}) : Promise.resolve();
      const go = () => {
        if (!navRef.isReady()) return setTimeout(go, 300);
        if (data.type === "my_day") navRef.navigate("MyDay");
        else if (data.type === "call_list") navRef.navigate("CallQueue");
        else if (data.type === "emi_due" || data.type === "emi_overdue") data.enquiryId ? navRef.navigate("Lead", { id: data.enquiryId }) : navRef.navigate("Collections");
        else if (data.enquiryId) navRef.navigate("Lead", { id: data.enquiryId });
        else if (data.subjectUserId) navRef.navigate("Member", { id: data.subjectUserId, name: r.notification.request.content.title?.split(" inactive")[0] ?? "Team member" });
        else navRef.navigate("Notifications");
      };
      void switching.then(go);
    });
    return () => { alive = false; clearTimeout(startTimer); clearInterval(timer); sub.remove(); tap.remove(); };
  }, [signedIn, refresh]);

  return { unread, refresh };
}

function Root() {
  const { ready, me } = useSession();
  const live = useLiveUpdates(!!me);
  if (!ready) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={colors.navy} size="large" /></View>;
  return (
    <UnreadCtx.Provider value={live}>
      <NavigationContainer ref={navRef} theme={theme} onStateChange={() => live.refresh()}>
        <Stack.Navigator screenOptions={header}>
          {!me ? (
            <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
          ) : (
            <>
              <Stack.Screen name="Home" component={Home} options={{ headerShown: false }} />
              <Stack.Screen name="Lead" component={LeadDetailScreen} options={{ title: "Lead" }} />
              <Stack.Screen name="FilteredLeads" component={FilteredLeadsScreen} options={{ title: "Leads" }} />
              <Stack.Screen name="Member" component={MemberScreen} options={{ title: "Team member" }} />
              <Stack.Screen name="Notifications" component={NotificationsScreen} options={{ title: "Notifications" }} />
              <Stack.Screen name="Users" component={UsersScreen} options={{ title: "Users and access" }} />
              <Stack.Screen name="EditUser" component={EditUserScreen} options={{ title: "Person" }} />
              <Stack.Screen name="ImportExport" component={ImportExportScreen} options={{ title: "Import and export" }} />
              <Stack.Screen name="History" component={HistoryScreen} options={{ title: "User history" }} />
              <Stack.Screen name="DeletedLeads" component={DeletedLeadsScreen} options={{ title: "Deleted leads" }} />
              <Stack.Screen name="VisitorLinks" component={VisitorLinksScreen} options={{ title: "Visitor form link and QR" }} />
              <Stack.Screen name="Audience" component={AudienceScreen} options={{ title: "Audience report" }} />
              <Stack.Screen name="VisitorForm" component={VisitorFormScreen} options={{ title: "Visitor form" }} />
              <Stack.Screen name="Registration" component={RegistrationScreen} options={{ title: "Registration form" }} />
              <Stack.Screen name="Collections" component={CollectionsScreen} options={{ title: "EMI collections" }} />
              <Stack.Screen name="MyDay" component={MyDayScreen} options={{ title: "My day" }} />
              <Stack.Screen name="MoveLeads" component={MoveLeadsScreen} options={{ title: "Move leads" }} />
              <Stack.Screen name="FormFields" component={FormFieldsScreen} options={{ title: "Form fields" }} />
              <Stack.Screen name="EditFormField" component={EditFormFieldScreen} options={{ title: "Field" }} />
              <Stack.Screen name="CallQueue" component={CallQueueScreen} options={{ title: "My call list" }} />
              <Stack.Screen name="CallLists" component={CallListsScreen} options={{ title: "Call lists" }} />
              <Stack.Screen name="NewCallList" component={NewCallListScreen} options={{ title: "New call list" }} />
              <Stack.Screen name="CallList" component={CallListScreen} options={{ title: "Call list" }} />
              <Stack.Screen name="ReassignCalls" component={ReassignCallsScreen} options={{ title: "Move pending leads" }} />
              <Stack.Screen name="CallsReport" component={CallsReportScreen} options={{ title: "Calls report" }} />
              <Stack.Screen name="EmiSchedule" component={EmiScheduleScreen} options={{ title: "EMI schedule" }} />
              <Stack.Screen name="RecordPayment" component={RecordPaymentScreen} options={{ title: "Record payment" }} />
              <Stack.Screen name="EnrolmentStatus" component={EnrolmentStatusScreen} options={{ title: "Enrolment status" }} />
              <Stack.Group screenOptions={{ presentation: "modal" }}>
                <Stack.Screen name="LogCall" component={LogCallScreen} options={{ title: "Log call" }} />
                <Stack.Screen name="AddTask" component={AddTaskScreen} options={{ title: "Next step" }} />
                <Stack.Screen name="BookSession" component={BookSessionScreen} options={({ route }: any) => ({ title: route.params?.kind === "demo" ? "Book demo" : "Book visit" })} />
                <Stack.Screen name="CompleteSession" component={CompleteSessionScreen} options={({ route }: any) => ({ title: route.params?.session?.type === "DEMO_CLASS" ? "Mark demo attended" : "Mark as visited" })} />
                <Stack.Screen name="Convert" component={ConvertScreen} options={{ title: "Enrolment" }} />
                <Stack.Screen name="MarkLost" component={MarkLostScreen} options={{ title: "Mark lost" }} />
                <Stack.Screen name="AddNote" component={AddNoteScreen} options={{ title: "Add note" }} />
                <Stack.Screen name="EditLead" component={EditLeadScreen} options={{ title: "Edit lead" }} />
                <Stack.Screen name="Approvals" component={ApprovalsScreen} options={{ title: "Approvals" }} />
              </Stack.Group>
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </UnreadCtx.Provider>
  );
}

/** If the last run crashed, show what happened (with Share) before anything else starts. */
function CrashGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ checked: boolean; report: string | null }>({ checked: false, report: null });
  useEffect(() => { readLastCrash().then((report) => setState({ checked: true, report })); }, []);
  if (!state.checked) return null;
  if (!state.report) return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 20, paddingTop: 60 }}>
      <Text style={{ fontSize: 20, fontWeight: "800", color: colors.navy }}>The app closed unexpectedly last time</Text>
      <Text style={{ color: colors.textSecondary, marginVertical: 12 }}>
        Please tap "Share report" and send it to your CRM developer (WhatsApp or email). Then tap Continue.
      </Text>
      <ScrollView style={{ flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, marginBottom: 12 }}>
        <Text selectable style={{ fontSize: 11, color: colors.text, fontFamily: "monospace" }}>{state.report}</Text>
      </ScrollView>
      <Button title="Share report" icon="share-outline" onPress={() => Share.share({ message: `Digifine CRM crash report\n\n${state.report!.slice(0, 15000)}` })} />
      <View style={{ height: 10 }} />
      <Button kind="secondary" title="Continue" onPress={() => { clearLastCrash(); setState({ checked: true, report: null }); }} />
    </View>
  );
}

/** On a computer screen, keep the app in a readable centred column. */
function WebFrame({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== "web") return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.navyTint, alignItems: "center" }}>
      <View style={{ flex: 1, width: "100%", maxWidth: 980, backgroundColor: colors.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border }}>
        {children}
      </View>
    </View>
  );
}

/** A visitor opening a form link (web, no sign-in): /app/visit?t=… */
const visitorToken = Platform.OS === "web" && globalThis.location?.pathname.replace(/\/+$/, "").endsWith("/app/visit")
  ? new URLSearchParams(globalThis.location.search).get("t") : null;

export default function App() {
  if (visitorToken) {
    return <SafeAreaProvider><WebFrame><StatusBar style="dark" /><PublicVisitorForm token={visitorToken} /></WebFrame></SafeAreaProvider>;
  }
  return (
    <SafeAreaProvider>
      <WebFrame>
        <SessionProvider>
          <StatusBar style="dark" />
          <Root />
        </SessionProvider>
      </WebFrame>
    </SafeAreaProvider>
  );
}
