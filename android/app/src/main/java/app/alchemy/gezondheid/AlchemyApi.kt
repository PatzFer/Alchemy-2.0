package app.alchemy.gezondheid

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String, val status: Int) : IOException(message)

/** Praat met Alchemy. Alleen HTTPS, alleen naar de eigen server. */
object AlchemyApi {
    const val BASE = "https://alchemy-2-0.onrender.com"

    private fun post(path: String, body: JSONObject, token: String? = null): JSONObject {
        val conn = URL(BASE + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 30_000
            conn.readTimeout = 60_000 // Render kan even moeten opstarten
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            if (token != null) conn.setRequestProperty("Authorization", "Bearer $token")
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
            val status = conn.responseCode
            val text = (if (status in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            val json = runCatching { JSONObject(text) }.getOrElse { JSONObject() }
            if (status !in 200..299) throw ApiException(json.optString("error", "Alchemy antwoordde niet goed ($status)."), status)
            return json
        } finally {
            conn.disconnect()
        }
    }

    fun pair(code: String, label: String): String {
        val res = post("/api/health-connect/pair/complete", JSONObject().put("code", code).put("label", label))
        return res.getString("token")
    }

    /** Stuurt records in stukjes; geeft het aantal aanvaarde records terug. */
    fun upload(token: String, records: List<JSONObject>): Int {
        var accepted = 0
        records.chunked(400).forEach { chunk ->
            val res = post("/api/health-connect/readings", JSONObject().put("records", JSONArray(chunk)), token)
            accepted += res.optInt("accepted", 0)
        }
        return accepted
    }
}
