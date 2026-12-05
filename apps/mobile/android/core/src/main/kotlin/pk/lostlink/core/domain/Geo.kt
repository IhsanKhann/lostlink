package pk.lostlink.core.domain

import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Coordinates are int32 × 1e-7 degrees everywhere (wire + storage) — the POS "integer paisa" rule for positions.
 * Floats only appear inside these pure calculations.
 */
data class Fix(val latE7: Int, val lonE7: Int, val accuracyM: Int) {
    /** Accuracy 0 = unknown (e.g. a point carried by an event). Never invent an accuracy (golden rule "never fake"). */
    val accuracyKnown: Boolean get() = accuracyM > 0

    val lat: Double get() = latE7 / 1e7
    val lon: Double get() = lonE7 / 1e7

    companion object {
        const val ACCURACY_UNKNOWN = 0
        fun of(lat: Double, lon: Double, accuracyM: Int = 10): Fix =
            Fix((lat * 1e7).roundToInt(), (lon * 1e7).roundToInt(), accuracyM)
    }
}

object Geo {
    private const val EARTH_M = 6_371_000.0

    /** Great-circle distance in metres (haversine). */
    fun distanceM(a: Fix, b: Fix): Double {
        val dLat = Math.toRadians(b.lat - a.lat)
        val dLon = Math.toRadians(b.lon - a.lon)
        val h = sin(dLat / 2).let { it * it } +
            cos(Math.toRadians(a.lat)) * cos(Math.toRadians(b.lat)) * sin(dLon / 2).let { it * it }
        return 2 * EARTH_M * atan2(sqrt(h), sqrt(1 - h))
    }

    /** Initial bearing from a to b, degrees clockwise from north, 0..360. */
    fun bearingDeg(a: Fix, b: Fix): Double {
        val p1 = Math.toRadians(a.lat); val p2 = Math.toRadians(b.lat)
        val dl = Math.toRadians(b.lon - a.lon)
        val y = sin(dl) * cos(p2)
        val x = cos(p1) * sin(p2) - sin(p1) * cos(p2) * cos(dl)
        return (Math.toDegrees(atan2(y, x)) + 360.0) % 360.0
    }

    /** Point at distance d (m) and bearing b (deg) from origin — used by tests and dead reckoning. */
    fun offset(from: Fix, distanceM: Double, bearingDeg: Double): Fix {
        val br = Math.toRadians(bearingDeg)
        val dLat = distanceM * cos(br) / EARTH_M
        val dLon = distanceM * sin(br) / (EARTH_M * cos(Math.toRadians(from.lat)))
        return Fix.of(from.lat + Math.toDegrees(dLat), from.lon + Math.toDegrees(dLon), from.accuracyM)
    }

    /** 8-point compass name for a bearing. */
    fun compass8(bearingDeg: Double): String =
        arrayOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")[(((bearingDeg % 360 + 360) % 360) / 45.0).roundToInt() % 8]

    /** Accuracy in metres → 1 byte, log-scaled (1 m .. ~1 km). */
    /** Byte 0 is reserved for "unknown"; 1..255 ≈ 1 m .. 1 km. */
    fun encodeAccuracy(m: Int): Int =
        if (m <= 0) 0 else (kotlin.math.ln(m.coerceIn(1, 1000).toDouble()) * 36.9).roundToInt().coerceIn(1, 255)
    fun decodeAccuracy(b: Int): Int = if (b == 0) Fix.ACCURACY_UNKNOWN else kotlin.math.exp(b / 36.9).roundToInt().coerceAtLeast(1)
}
