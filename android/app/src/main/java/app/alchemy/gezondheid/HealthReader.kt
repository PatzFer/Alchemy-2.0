package app.alchemy.gezondheid

import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.BasalMetabolicRateRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.BodyWaterMassRecord
import androidx.health.connect.client.records.BoneMassRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.LeanBodyMassRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.reflect.KClass

/** Leest alleen weegschaal, stappen en beweging uit Health Connect. */
object HealthReader {

    val DATA_PERMISSIONS: Set<String> = setOf(
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getReadPermission(BodyFatRecord::class),
        HealthPermission.getReadPermission(BasalMetabolicRateRecord::class),
        HealthPermission.getReadPermission(BodyWaterMassRecord::class),
        HealthPermission.getReadPermission(LeanBodyMassRecord::class),
        HealthPermission.getReadPermission(BoneMassRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
    )
    const val BACKGROUND = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND
    const val HISTORY = HealthPermission.PERMISSION_READ_HEALTH_DATA_HISTORY

    private val zone: ZoneId get() = ZoneId.systemDefault()

    private fun dateOf(time: Instant, offset: ZoneOffset?): String =
        time.atZone(offset ?: zone).toLocalDate().toString()

    private suspend fun <T : Record> readAll(client: HealthConnectClient, type: KClass<T>, from: Instant, to: Instant): List<T> {
        val out = mutableListOf<T>()
        var page: String? = null
        do {
            val res = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(from, to), pageSize = 1000, pageToken = page))
            out += res.records
            page = res.pageToken
        } while (!page.isNullOrEmpty() && out.size < 20_000)
        return out
    }

    private fun body(key: String, time: Instant, offset: ZoneOffset?, source: String): JSONObject =
        JSONObject().put("kind", "body").put("key", key.take(150)).put("time", time.toString()).put("date", dateOf(time, offset)).put("source", source)

    suspend fun read(client: HealthConnectClient, granted: Set<String>, from: Instant, to: Instant): List<JSONObject> {
        val out = mutableListOf<JSONObject>()
        fun has(type: KClass<out Record>) = HealthPermission.getReadPermission(type) in granted

        if (has(WeightRecord::class)) readAll(client, WeightRecord::class, from, to).forEach {
            out += body("w-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("weightKg", it.weight.inKilograms)
        }
        if (has(BodyFatRecord::class)) readAll(client, BodyFatRecord::class, from, to).forEach {
            out += body("f-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("bodyFatPercentage", it.percentage.value)
        }
        if (has(BasalMetabolicRateRecord::class)) readAll(client, BasalMetabolicRateRecord::class, from, to).forEach {
            out += body("b-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("bmrKcal", it.basalMetabolicRate.inKilocaloriesPerDay)
        }
        if (has(BodyWaterMassRecord::class)) readAll(client, BodyWaterMassRecord::class, from, to).forEach {
            out += body("h-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("bodyWaterKg", it.mass.inKilograms)
        }
        if (has(LeanBodyMassRecord::class)) readAll(client, LeanBodyMassRecord::class, from, to).forEach {
            out += body("l-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("leanMassKg", it.mass.inKilograms)
        }
        if (has(BoneMassRecord::class)) readAll(client, BoneMassRecord::class, from, to).forEach {
            out += body("o-${it.metadata.id}", it.time, it.zoneOffset, it.metadata.dataOrigin.packageName).put("boneMassKg", it.mass.inKilograms)
        }
        if (has(ExerciseSessionRecord::class)) readAll(client, ExerciseSessionRecord::class, from, to).forEach {
            val minutes = Duration.between(it.startTime, it.endTime).toMinutes()
            if (minutes >= 1) {
                out += JSONObject()
                    .put("kind", "exercise")
                    .put("key", "e-${it.metadata.id}".take(150))
                    .put("date", dateOf(it.startTime, it.startZoneOffset))
                    .put("start", it.startTime.toString())
                    .put("end", it.endTime.toString())
                    .put("durationMins", minutes)
                    .put("activity", activityName(it.exerciseType))
                    .put("title", it.title ?: "")
                    .put("source", it.metadata.dataOrigin.packageName)
            }
        }
        if (has(StepsRecord::class)) {
            // Stappen per dag, laatste 7 dagen (vandaag telt nog op).
            val today = LocalDate.now(zone)
            val start = today.minusDays(6).atStartOfDay()
            val end = today.plusDays(1).atStartOfDay()
            client.aggregateGroupByPeriod(
                AggregateGroupByPeriodRequest(setOf(StepsRecord.COUNT_TOTAL), TimeRangeFilter.between(start, end), Period.ofDays(1)),
            ).forEach { group ->
                val count = group.result[StepsRecord.COUNT_TOTAL] ?: return@forEach
                val date = group.startTime.toLocalDate().toString()
                out += JSONObject().put("kind", "steps").put("key", "steps-$date").put("date", date).put("count", count)
            }
        }
        return out
    }

    fun activityName(type: Int): String = when (type) {
        ExerciseSessionRecord.EXERCISE_TYPE_WALKING -> "walking"
        ExerciseSessionRecord.EXERCISE_TYPE_HIKING -> "hiking"
        ExerciseSessionRecord.EXERCISE_TYPE_RUNNING, ExerciseSessionRecord.EXERCISE_TYPE_RUNNING_TREADMILL -> "running"
        ExerciseSessionRecord.EXERCISE_TYPE_BIKING, ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY -> "biking"
        ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_POOL, ExerciseSessionRecord.EXERCISE_TYPE_SWIMMING_OPEN_WATER -> "swimming"
        ExerciseSessionRecord.EXERCISE_TYPE_PADDLING, ExerciseSessionRecord.EXERCISE_TYPE_ROWING, ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE -> "paddling"
        ExerciseSessionRecord.EXERCISE_TYPE_YOGA -> "yoga"
        ExerciseSessionRecord.EXERCISE_TYPE_PILATES -> "pilates"
        ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING -> "stretching"
        ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, ExerciseSessionRecord.EXERCISE_TYPE_WEIGHTLIFTING,
        ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS, ExerciseSessionRecord.EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING -> "strength"
        ExerciseSessionRecord.EXERCISE_TYPE_DANCING -> "dancing"
        ExerciseSessionRecord.EXERCISE_TYPE_GUIDED_BREATHING -> "breathing"
        ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL, ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING,
        ExerciseSessionRecord.EXERCISE_TYPE_STAIR_CLIMBING_MACHINE -> "cardio"
        ExerciseSessionRecord.EXERCISE_TYPE_TENNIS, ExerciseSessionRecord.EXERCISE_TYPE_BADMINTON -> "sport"
        else -> "other"
    }
}
