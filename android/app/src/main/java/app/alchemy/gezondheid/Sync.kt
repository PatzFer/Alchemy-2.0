package app.alchemy.gezondheid

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.time.Duration
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.TimeUnit

object Sync {
    private const val WORK = "alchemy-health-sync"

    fun available(context: Context) = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    fun backgroundSupported(client: HealthConnectClient): Boolean =
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    fun historySupported(client: HealthConnectClient): Boolean =
        client.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_HISTORY) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE

    /** Elke 3 uur, alleen met internet. */
    fun schedule(context: Context) {
        val request = PeriodicWorkRequestBuilder<SyncWorker>(3, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, request)
    }

    fun cancel(context: Context) = WorkManager.getInstance(context).cancelUniqueWork(WORK)

    /** Leest wat nieuw is en stuurt het naar Alchemy. Geeft een korte zin terug. */
    suspend fun run(context: Context): String {
        val prefs = Prefs(context)
        val token = prefs.token ?: return "Nog niet gekoppeld."
        if (!available(context)) return "Health Connect is niet beschikbaar op deze telefoon."
        val client = HealthConnectClient.getOrCreate(context)
        val granted = client.permissionController.getGrantedPermissions()
        if (granted.none { it in HealthReader.DATA_PERMISSIONS }) return "Geef eerst toegang tot Health Connect."

        val now = Instant.now()
        val last = prefs.lastSyncIso?.let { runCatching { Instant.parse(it) }.getOrNull() }
        // Eerste keer: 90 dagen terug. Daarna: vanaf de vorige keer, met 3 dagen overlap (dubbels worden genegeerd).
        val from = last?.minus(Duration.ofDays(3)) ?: now.minus(Duration.ofDays(90))
        val records = HealthReader.read(client, granted, from, now)
        val accepted = if (records.isEmpty()) 0 else AlchemyApi.upload(token, records)
        prefs.lastSyncIso = now.toString()
        val time = DateTimeFormatter.ofPattern("d MMM HH:mm", Locale("nl", "BE")).withZone(ZoneId.systemDefault()).format(now)
        val line = if (accepted == 0) "Bijgewerkt op $time. Niets nieuws." else "Bijgewerkt op $time: $accepted gegevens doorgestuurd."
        prefs.lastResult = line
        return line
    }
}

class SyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = try {
        Sync.run(applicationContext)
        Result.success()
    } catch (e: ApiException) {
        if (e.status == 401) {
            Prefs(applicationContext).lastResult = "Ontkoppeld in Alchemy. Koppel opnieuw."
            Result.failure()
        } else Result.retry()
    } catch (e: SecurityException) {
        Prefs(applicationContext).lastResult = "Achtergrond-toegang ontbreekt: open het appje om bij te werken."
        Result.success()
    } catch (e: Exception) {
        Result.retry()
    }
}
