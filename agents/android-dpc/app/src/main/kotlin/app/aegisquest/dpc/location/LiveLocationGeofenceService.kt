package app.aegisquest.dpc.location

import android.app.Service
import android.content.Intent
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.util.Log
import app.aegisquest.dpc.engine.AndroidSystemClockSource
import app.aegisquest.dpc.engine.MonotonicLeaseStore
import app.aegisquest.dpc.engine.SharedPrefsLedgerPersistence
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

data class GeofenceZone(
    val id: String,
    val name: String,
    val latitude: Double,
    val longitude: Double,
    val radiusMeters: Double,
    val hysteresisMeters: Double = 25.0,
)

data class LocationSample(
    val latitude: Double,
    val longitude: Double,
    val accuracyMeters: Float,
    val isMock: Boolean,
    val timestampMs: Long,
)

data class GeofenceEvaluation(
    val zoneId: String,
    val inside: Boolean,
    val distanceMeters: Double,
    val tamperDetected: Boolean,
    val tamperReason: String? = null,
)

/**
 * Pure Kotlin Haversine geofence + anti-mock location evaluator.
 */
object GeofenceEvaluator {
    private const val EARTH_RADIUS_METERS = 6_371_000.0

    fun haversineMeters(
        lat1: Double,
        lon1: Double,
        lat2: Double,
        lon2: Double,
    ): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLon = Math.toRadians(lon2 - lon1)
        val a = sin(dLat / 2.0).pow(2) +
            cos(Math.toRadians(lat1)) * cos(Math.toRadians(lat2)) *
            sin(dLon / 2.0).pow(2)
        val c = 2.0 * atan2(sqrt(a), sqrt(1.0 - a))
        return EARTH_RADIUS_METERS * c
    }

    fun evaluate(
        sample: LocationSample,
        zone: GeofenceZone,
        previouslyInside: Boolean = false,
    ): GeofenceEvaluation {
        val distance = haversineMeters(sample.latitude, sample.longitude, zone.latitude, zone.longitude)
        if (sample.isMock) {
            return GeofenceEvaluation(
                zoneId = zone.id,
                inside = false,
                distanceMeters = distance,
                tamperDetected = true,
                tamperReason = "MOCK_LOCATION_DETECTED",
            )
        }
        val effectiveRadius = if (previouslyInside) {
            zone.radiusMeters + zone.hysteresisMeters
        } else {
            zone.radiusMeters
        }
        return GeofenceEvaluation(
            zoneId = zone.id,
            inside = distance <= effectiveRadius,
            distanceMeters = distance,
            tamperDetected = false,
        )
    }

    fun isLocationMocked(location: Location): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            location.isMock
        } else {
            @Suppress("DEPRECATION")
            location.isFromMockProvider
        }
    }
}

/**
 * Background location and periodic geofence monitor with anti-mock tamper detection.
 */
class LiveLocationGeofenceService : Service() {

    private lateinit var leaseStore: MonotonicLeaseStore

    @Volatile
    private var configuredZones: List<GeofenceZone> = emptyList()

    override fun onCreate() {
        super.onCreate()
        leaseStore = MonotonicLeaseStore(
            clock = AndroidSystemClockSource(),
            persistence = SharedPrefsLedgerPersistence(this),
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        Log.i(TAG, "LiveLocationGeofenceService started (zones=${configuredZones.size})")
        return START_STICKY
    }

    fun processLocation(location: Location): List<GeofenceEvaluation> {
        val sample = LocationSample(
            latitude = location.latitude,
            longitude = location.longitude,
            accuracyMeters = location.accuracy,
            isMock = GeofenceEvaluator.isLocationMocked(location),
            timestampMs = location.time,
        )
        if (sample.isMock) {
            leaseStore.recordTamperEvent("MOCK_LOCATION_DETECTED")
        }
        return configuredZones.map { zone ->
            GeofenceEvaluator.evaluate(sample, zone)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val TAG = "AegisQuestLocation"
    }
}
