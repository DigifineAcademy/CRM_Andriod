/**
 * Drop-in for React Native's Alert that also works in the web version
 * (react-native-web's Alert does nothing): uses the browser's alert/confirm there.
 */
import { Alert as RNAlert, Platform, type AlertButton } from "react-native";

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    if (Platform.OS !== "web") return RNAlert.alert(title, message, buttons);
    const text = message ? `${title}\n\n${message}` : title;
    const actions = (buttons ?? []).filter((b) => b.style !== "cancel" && !/^(cancel|no)$/i.test(b.text ?? ""));
    if ((buttons?.length ?? 0) > 1 && actions.length) {
      if (globalThis.confirm?.(text)) actions[actions.length - 1].onPress?.();
      return;
    }
    globalThis.alert?.(text);
    buttons?.[0]?.onPress?.();
  },
};
