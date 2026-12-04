import React from "react";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { SessionProvider, isManager, useSession } from "./src/lib/session";
import LoginScreen from "./src/screens/LoginScreen";
import TodayScreen from "./src/screens/TodayScreen";
import LeadsScreen from "./src/screens/LeadsScreen";
import LeadDetailScreen from "./src/screens/LeadDetailScreen";
import DashboardScreen from "./src/screens/DashboardScreen";
import MoreScreen, { ApprovalsScreen } from "./src/screens/MoreScreen";
import {
  AddNoteScreen, AddTaskScreen, BookSessionScreen, CompleteSessionScreen, ConvertScreen, EditLeadScreen,
  LogCallScreen, MarkLostScreen, QuickAddScreen,
} from "./src/screens/Forms";
import { colors } from "./src/theme";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();

const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: colors.navy, background: colors.surface, card: colors.bg, text: colors.text, border: colors.border } };
const header = { headerTintColor: colors.navy, headerTitleStyle: { color: colors.text, fontWeight: "700" as const }, headerShadowVisible: false };

function Home() {
  const { me, orgs, orgId } = useSession();
  const orgName = orgs.find((o) => o.id === orgId)?.name.replace("Digifine ", "") ?? "";
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: string; size: number }) => <Ionicons name={name} color={color} size={size} />;
  return (
    <Tabs.Navigator screenOptions={{ ...header, tabBarActiveTintColor: colors.navy, tabBarInactiveTintColor: colors.textSecondary, tabBarLabelStyle: { fontSize: 12 } }}>
      <Tabs.Screen name="Today" component={TodayScreen} options={{ tabBarIcon: icon("today-outline"), headerTitle: `Today · ${orgName}` }} />
      <Tabs.Screen name="Leads" component={LeadsScreen} options={{ tabBarIcon: icon("people-outline") }} />
      <Tabs.Screen name="Add" component={QuickAddScreen} options={{ tabBarIcon: icon("add-circle-outline"), headerTitle: "Add lead" }} />
      {(me?.rank ?? 0) >= 2 && <Tabs.Screen name="Reports" component={DashboardScreen} options={{ tabBarIcon: icon("stats-chart-outline"), headerTitle: isManager(me) ? "Dashboard" : "My numbers" }} />}
      <Tabs.Screen name="More" component={MoreScreen} options={{ tabBarIcon: icon("ellipsis-horizontal") }} />
    </Tabs.Navigator>
  );
}

function Root() {
  const { ready, me } = useSession();
  if (!ready) return <View style={{ flex: 1, justifyContent: "center" }}><ActivityIndicator color={colors.navy} size="large" /></View>;
  return (
    <NavigationContainer theme={theme}>
      <Stack.Navigator screenOptions={header}>
        {!me ? (
          <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        ) : (
          <>
            <Stack.Screen name="Home" component={Home} options={{ headerShown: false }} />
            <Stack.Screen name="Lead" component={LeadDetailScreen} options={{ title: "Lead" }} />
            <Stack.Group screenOptions={{ presentation: "modal" }}>
              <Stack.Screen name="LogCall" component={LogCallScreen} options={{ title: "Log call" }} />
              <Stack.Screen name="AddTask" component={AddTaskScreen} options={{ title: "Next step" }} />
              <Stack.Screen name="BookSession" component={BookSessionScreen} options={({ route }: any) => ({ title: route.params?.kind === "demo" ? "Book demo" : "Book visit" })} />
              <Stack.Screen name="CompleteSession" component={CompleteSessionScreen} options={{ title: "Mark attended" }} />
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
