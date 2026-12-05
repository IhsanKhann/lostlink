package pk.lostlink.app.air

import android.annotation.SuppressLint
import android.content.Context
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import pk.lostlink.core.domain.Fix
import pk.lostlink.core.services.Position

/**
 * L6 adapter for the Positioner port: raw GNSS from LocationManager (no Google Play services, no network: works offline).
 * [current] returns the last fix with its real age. It returns null until the first fix, and it never invents one.
 */
@SuppressLint("MissingPermission") // the service starts only after location permission is granted
class GnssPositioner(context: Context) {
    private val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    @Volatile private var last: Location? = null
    private var started = false

    private val listener = object : LocationListener {
        override fun onLocationChanged(location: Location) { last = location }
        @Deprecated("API < 29") override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
        override fun onProviderEnabled(provider: String) {}
        override fun onProviderDisabled(provider: String) { Log.w(BleAir.TAG, "GNSS provider disabled: $provider") }
    }

    fun start(looper: Looper) {
        if (started) return
        if (!lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) Log.w(BleAir.TAG, "GNSS is off — positions will be missing, not faked")
        runCatching { lm.getLastKnownLocation(LocationManager.GPS_PROVIDER) }.getOrNull()?.let { last = it }
        lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 5_000L, 0f, listener, looper)
        started = true
    }

    fun stop() { if (started) lm.removeUpdates(listener); started = false }

    fun current(): Position? {
        val l = last ?: return null
        val ageMs = (SystemClock.elapsedRealtimeNanos() - l.elapsedRealtimeNanos) / 1_000_000
        return Position(Fix.of(l.latitude, l.longitude, if (l.hasAccuracy()) l.accuracy.toInt().coerceAtLeast(1) else Fix.ACCURACY_UNKNOWN),
            System.currentTimeMillis() - ageMs.coerceAtLeast(0))
    }
}
