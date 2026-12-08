import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, View } from "react-native";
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
import LoginScreen from "./src/screens/LoginScreen";
import TodayScreen from "./src/screens/TodayScreen";
import LeadsScreen from "./src/screens/LeadsScreen";
import LeadDetailScreen from "./src/screens/LeadDetailScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import FilteredLeadsScreen from "./src/screens/FilteredLeadsScreen";
import TeamScreen, { BellButton, MemberScreen, NotificationsScreen } from "./src/screens/TeamScreen";
import UsersScreen, { EditUserScreen } from "./src/screens/UsersScreen";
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
  const lastSync = useRef(0);
  const refresh = React.useCallback(() => {
    pollAlerts(false).then(setUnread).catch(() => {});
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    (async () => {
      await setupNotifications().catch(() => false);
      await registerBackgroundCheck();
      if (alive) { refresh(); syncReminders().catch(() => {}); lastSync.current = Date.now(); }
    })();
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
      const go = () => {
        if (!navRef.isReady()) return setTimeout(go, 300);
        if (data.enquiryId) navRef.navigate("Lead", { id: data.enquiryId });
        else if (data.subjectUserId) navRef.navigate("Member", { id: data.subjectUserId, name: r.notification.request.content.title?.split(" inactive")[0] ?? "Team member" });
        else navRef.navigate("Notifications");
      };
      go();
    });
    return () => { alive = false; clearInterval(timer); sub.remove(); tap.remove(); };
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

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Root />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
