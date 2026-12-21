package app.alchemy.gezondheid

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : ComponentActivity() {
    private lateinit var prefs: Prefs
    private lateinit var status: TextView
    private lateinit var steps: LinearLayout
    private lateinit var permissionLauncher: ActivityResultLauncher<Set<String>>

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        permissionLauncher = registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { refresh(syncAfter = true) }

        status = text("", 15f, R.color.muted)
        steps = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(24), dp(40), dp(24), dp(40))
            addView(text("Alchemy Gezondheid", 26f, R.color.text))
            addView(text("Stuurt je weegschaal, stappen en trainingen vanzelf naar Alchemy.", 15f, R.color.muted).apply { setPadding(0, dp(6), 0, dp(20)) })
            addView(steps)
            addView(status.apply { setPadding(0, dp(20), 0, 0) })
        }
        setContentView(ScrollView(this).apply { setBackgroundColor(getColor(R.color.bg)); addView(root) })
    }

    override fun onResume() {
        super.onResume()
        refresh(syncAfter = true)
    }

    private fun refresh(syncAfter: Boolean = false) {
        steps.removeAllViews()
        status.text = prefs.lastResult ?: ""

        if (HealthConnectClient.getSdkStatus(this) != HealthConnectClient.SDK_AVAILABLE) {
            steps.addView(text("Health Connect ontbreekt of moet bijgewerkt worden.", 16f, R.color.text))
            steps.addView(button("Health Connect installeren") {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata")))
            })
            return
        }

        val token = prefs.token
        if (token == null) {
            steps.addView(text("Stap 1 · Koppelen", 18f, R.color.gold))
            steps.addView(text("Open Alchemy → Privé → Gezondheid → Voortgang → Weegschaal → \"Telefoon koppelen\". Typ de code hier.", 15f, R.color.muted))
            val code = EditText(this).apply {
                hint = "ABCD-EFGH"
                inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
                setTextColor(getColor(R.color.text))
                setHintTextColor(getColor(R.color.muted))
                textSize = 22f
                gravity = Gravity.CENTER
            }
            steps.addView(code)
            steps.addView(button("Koppelen") {
                val value = code.text.toString()
                status.text = "Even koppelen…"
                lifecycleScope.launch {
                    val result = withContext(Dispatchers.IO) { runCatching { AlchemyApi.pair(value, Build.MODEL ?: "Android") } }
                    result.onSuccess { prefs.token = it; prefs.lastResult = "Gekoppeld met Alchemy."; refresh() }
                        .onFailure { status.text = it.message ?: "Koppelen lukte niet." }
                }
            })
            return
        }

        val client = HealthConnectClient.getOrCreate(this)
        lifecycleScope.launch {
            val granted = client.permissionController.getGrantedPermissions()
            val hasData = granted.any { it in HealthReader.DATA_PERMISSIONS }
            val wanted = HealthReader.DATA_PERMISSIONS.toMutableSet()
            val bgSupported = Sync.backgroundSupported(client)
            if (bgSupported) wanted += HealthReader.BACKGROUND
            if (Sync.historySupported(client)) wanted += HealthReader.HISTORY

            steps.addView(text("✓ Gekoppeld met Alchemy", 16f, R.color.text))
            if (!hasData || !granted.containsAll(wanted)) {
                steps.addView(text("Stap 2 · Toegang geven", 18f, R.color.gold).apply { setPadding(0, dp(16), 0, 0) })
                steps.addView(text("Zet alles aan in het volgende scherm. Het appje leest alleen, en alleen weegschaal, stappen en trainingen.", 15f, R.color.muted))
                steps.addView(button("Toegang geven") { permissionLauncher.launch(wanted) })
            } else {
                steps.addView(text("✓ Toegang tot Health Connect", 16f, R.color.text))
            }
            if (hasData) {
                val background = HealthReader.BACKGROUND in granted
                if (background) Sync.schedule(this@MainActivity) else Sync.cancel(this@MainActivity)
                steps.addView(
                    text(
                        if (background) "✓ Werkt vanzelf, ongeveer elke 3 uur." else "Je telefoon laat geen achtergrond-lezen toe: open dit appje af en toe, dan werkt het bij.",
                        15f, R.color.muted,
                    ).apply { setPadding(0, dp(8), 0, 0) },
                )
                steps.addView(button("Nu bijwerken") { syncNow() })
                if (syncAfter) syncNow()
            }
            steps.addView(text("Renpho: zet in de Renpho Health-app bij Ik → Apps → Health Connect alles aan.", 13f, R.color.muted).apply { setPadding(0, dp(20), 0, 0) })
            steps.addView(button("Ontkoppelen", subtle = true) {
                Sync.cancel(this@MainActivity)
                prefs.forget()
                refresh()
            })
        }
    }

    private var syncing = false
    private fun syncNow() {
        if (syncing) return
        syncing = true
        status.text = "Bezig met bijwerken…"
        lifecycleScope.launch {
            val line = withContext(Dispatchers.IO) {
                runCatching { Sync.run(this@MainActivity) }.getOrElse { e ->
                    if (e is ApiException && e.status == 401) { prefs.token = null; "Ontkoppeld in Alchemy. Koppel opnieuw." }
                    else "Bijwerken lukte niet: ${e.message ?: "geen internet?"}"
                }
            }
            prefs.lastResult = line
            status.text = line
            syncing = false
            if (prefs.token == null) refresh()
        }
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()

    private fun text(value: String, size: Float, color: Int) = TextView(this).apply {
        text = value
        textSize = size
        setTextColor(getColor(color))
        setLineSpacing(0f, 1.15f)
    }

    private fun button(label: String, subtle: Boolean = false, onClick: (View) -> Unit) = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 16f
        setTextColor(getColor(if (subtle) R.color.muted else R.color.text))
        setBackgroundColor(getColor(if (subtle) R.color.bg else R.color.accent))
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(12) }
        setPadding(dp(16), dp(14), dp(16), dp(14))
        setOnClickListener(onClick)
    }
}
