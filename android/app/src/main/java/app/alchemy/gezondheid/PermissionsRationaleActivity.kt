package app.alchemy.gezondheid

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

/** Wat we lezen en waarom. Health Connect toont dit scherm als je op "privacybeleid" tikt. */
class PermissionsRationaleActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = TextView(this).apply {
            setPadding(48, 64, 48, 64)
            textSize = 16f
            setTextColor(getColor(R.color.text))
            text = """
                Alchemy Gezondheid leest alleen:
                • gewicht en lichaamssamenstelling van je weegschaal (bv. Renpho)
                • je stappen per dag
                • je trainingen (soort en duur)

                Dat gaat versleuteld naar jouw eigen Alchemy, in het Privé-gedeelte. Nooit naar Mariluna, nooit naar anderen.
                Het appje leest geen hartslag, slaap, cyclus, voeding of medicatie, en schrijft niets in Health Connect.

                Toegang intrekken kan altijd in Health Connect, of door in Alchemy het toestel te ontkoppelen.
            """.trimIndent()
        }
        setContentView(ScrollView(this).apply { setBackgroundColor(getColor(R.color.bg)); addView(text) })
    }
}
