package app.alchemy.gezondheid

import android.content.Context

/** Kleine opslag, alleen in dit appje (niet in back-ups). */
class Prefs(context: Context) {
    private val p = context.getSharedPreferences("alchemy", Context.MODE_PRIVATE)

    var token: String?
        get() = p.getString("token", null)
        set(v) = p.edit().putString("token", v).apply()

    var lastSyncIso: String?
        get() = p.getString("lastSync", null)
        set(v) = p.edit().putString("lastSync", v).apply()

    var lastResult: String?
        get() = p.getString("lastResult", null)
        set(v) = p.edit().putString("lastResult", v).apply()

    fun forget() = p.edit().clear().apply()
}
