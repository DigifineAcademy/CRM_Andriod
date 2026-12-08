/**
 * Saves the details of any crash to files/last-crash.txt so the app can show them on the next
 * launch (More info for support without a computer or adb). Runs before React Native loads.
 */
const { withMainApplication } = require("expo/config-plugins");

const MARK = "// digifine-crash-log";
const KOTLIN = `
    ${MARK}
    val crashFile = java.io.File(filesDir, "last-crash.txt")
    val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      try {
        val sw = java.io.StringWriter()
        error.printStackTrace(java.io.PrintWriter(sw))
        val info = "Time: " + java.util.Date().toString() + "\\n" +
          "Phone: " + android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL + ", Android " + android.os.Build.VERSION.RELEASE + " (SDK " + android.os.Build.VERSION.SDK_INT + ")\\n" +
          "App: " + BuildConfig.VERSION_NAME + " (" + BuildConfig.VERSION_CODE + ")\\n" +
          "Thread: " + thread.name + "\\n\\n" + sw.toString().take(30000)
        crashFile.writeText(info)
      } catch (ignored: Throwable) {
      }
      previousHandler?.uncaughtException(thread, error)
    }
`;

module.exports = function withCrashLog(config) {
  return withMainApplication(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (!src.includes(MARK)) {
      if (!/super\.onCreate\(\)\n/.test(src)) throw new Error("withCrashLog: could not find super.onCreate() in MainApplication");
      src = src.replace(/super\.onCreate\(\)\n/, (m) => m + KOTLIN);
    }
    cfg.modResults.contents = src;
    return cfg;
  });
};
