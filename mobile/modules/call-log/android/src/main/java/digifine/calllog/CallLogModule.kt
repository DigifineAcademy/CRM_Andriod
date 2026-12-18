package digifine.calllog

import android.Manifest
import android.content.pm.PackageManager
import android.provider.CallLog
import androidx.core.content.ContextCompat
import io.github.expo.modules.v2.ExpoModule
import io.github.expo.modules.v2.JS
import io.github.expo.modules.v2.Module
import io.github.expo.modules.v2.react.androidContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The most recent call to a phone number since a moment in time, from the phone's own call log.
 * Only that one number is looked at; nothing else from the call log is read or sent.
 */
@ExpoModule("CallLog")
class CallLogModule : Module() {
  @JS
  fun hasPermission(): Boolean =
    ContextCompat.checkSelfPermission(androidContext, Manifest.permission.READ_CALL_LOG) == PackageManager.PERMISSION_GRANTED

  /** JSON {"startedAt": ms, "seconds": n, "type": "outgoing"|"incoming"|"missed"|"other"}, or null if there is no such call. */
  @JS
  suspend fun lastCallTo(phone: String, sinceMs: Double): String? = withContext(Dispatchers.IO) {
    if (!hasPermission()) return@withContext null
    val want = phone.filter { it.isDigit() }.takeLast(10)
    if (want.length < 6) return@withContext null
    val cursor = androidContext.contentResolver.query(
      CallLog.Calls.CONTENT_URI,
      arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.DATE, CallLog.Calls.DURATION, CallLog.Calls.TYPE),
      "${CallLog.Calls.DATE} >= ?",
      arrayOf(sinceMs.toLong().toString()),
      "${CallLog.Calls.DATE} DESC",
    ) ?: return@withContext null
    cursor.use { c ->
      while (c.moveToNext()) {
        val number = (c.getString(0) ?: "").filter { it.isDigit() }.takeLast(10)
        if (number != want) continue
        val type = when (c.getInt(3)) {
          CallLog.Calls.OUTGOING_TYPE -> "outgoing"
          CallLog.Calls.INCOMING_TYPE -> "incoming"
          CallLog.Calls.MISSED_TYPE -> "missed"
          else -> "other"
        }
        return@withContext JSONObject()
          .put("startedAt", c.getLong(1))
          .put("seconds", c.getLong(2))
          .put("type", type)
          .toString()
      }
    }
    null
  }
}
