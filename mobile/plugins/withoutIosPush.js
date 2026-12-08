/**
 * The app uses local (on-phone) reminders only, so it does not need Apple's push-notification
 * permission. Removing it lets the app be installed with a free Apple ID (Personal Team).
 * Set ENABLE_IOS_PUSH=1 when building once server push is added (needs a paid Apple Developer account).
 */
const { withEntitlementsPlist } = require("expo/config-plugins");

module.exports = function withoutIosPush(config) {
  return withEntitlementsPlist(config, (cfg) => {
    if (process.env.ENABLE_IOS_PUSH !== "1") delete cfg.modResults["aps-environment"];
    return cfg;
  });
};
