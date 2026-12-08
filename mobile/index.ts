import { registerRootComponent } from "expo";
import Boot from "./Boot";

// Background reminder checks must be defined when the app starts, even with no screen open.
// Protected so a problem there can never stop the app from opening.
try {
  require("./src/lib/notify");
} catch {
  // reminders unavailable; Boot still starts the app
}

registerRootComponent(Boot);
