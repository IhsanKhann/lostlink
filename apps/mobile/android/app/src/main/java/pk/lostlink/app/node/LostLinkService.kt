package pk.lostlink.app.node

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import pk.lostlink.app.MainActivity
import pk.lostlink.app.air.BleAir
import pk.lostlink.core.services.Alert

/**
 * Foreground service (connectedDevice | location): keeps relay, separation alerts and SOS alive with the screen off.
 * Every second, on the core thread: node.tick() → BleAir.advertise. Radio input → node.onHeard, same thread.
 * New alerts become notifications (the NotificationAlerter role). No logic here beyond wiring (door D4).
 */
class LostLinkService : Service() {
    companion object {
        const val CH_RUN = "lostlink.run"
        const val CH_ALERT = "lostlink.alert"
        const val NOTIF_RUN = 1
        const val TICK_MS = 1000L
        @Volatile var running = false; private set
    }

    private var air: BleAir? = null
    private var alertsSeen = 0
    private var nextAlertId = 100

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        NodeHost.init(this)
        channels()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val types = if (Build.VERSION.SDK_INT >= 29)
            ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE or ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION else 0
        val started = runCatching { ServiceCompat.startForeground(this, NOTIF_RUN, runNotification(), types) }
            .recoverCatching { // location type refused (e.g. permission missing): run radio-only rather than not at all
                Log.w(BleAir.TAG, "foreground with location refused: $it — radio only")
                ServiceCompat.startForeground(this, NOTIF_RUN, runNotification(),
                    if (Build.VERSION.SDK_INT >= 29) ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE else 0)
            }
        if (started.isFailure) { Log.e(BleAir.TAG, "cannot start foreground: ${started.exceptionOrNull()}"); stopSelf(); return START_NOT_STICKY }
        if (!running) {
            running = true
            NodeHost.startPositioning()
            NodeHost.handler.post {
                air = BleAir(this, onHeard = { bytes, _, _ -> NodeHost.handler.post { NodeHost.node.onHeard(bytes) } }).also {
                    if (it.isEnabled) it.startScan() else Log.w(BleAir.TAG, "Bluetooth is off")
                }
            }
            NodeHost.handler.post(ticker)
            Log.i(BleAir.TAG, "service started")
        }
        return START_STICKY
    }

    private val ticker = object : Runnable {
        override fun run() {
            if (!running) return
            try {
                val bytes = NodeHost.node.tick()
                if (bytes != null) air?.advertise(bytes)
                val alerts = NodeHost.node.alerts()
                if (alerts.size < alertsSeen) alertsSeen = 0          // group left / wiped
                alerts.drop(alertsSeen).forEach { a -> notifyAlert(a); NodeHost.alertListeners.forEach { l -> l(a) } }
                alertsSeen = alerts.size
                NodeHost.listeners.forEach { it() }
            } catch (t: Throwable) {
                Log.e(BleAir.TAG, "tick failed", t)
            }
            NodeHost.handler.postDelayed(this, TICK_MS)
        }
    }

    override fun onDestroy() {
        running = false
        NodeHost.handler.removeCallbacks(ticker)
        NodeHost.handler.post { air?.stop(); air = null }
        NodeHost.stopPositioning()
        Log.i(BleAir.TAG, "service stopped")
        super.onDestroy()
    }

    private fun channels() {
        if (Build.VERSION.SDK_INT < 26) return
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_RUN, "LOSTLINK running", NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CH_ALERT, "LOSTLINK alerts", NotificationManager.IMPORTANCE_HIGH))
    }

    private fun openApp() = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    private fun runNotification(): Notification = NotificationCompat.Builder(this, CH_RUN)
        .setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
        .setContentTitle("LOSTLINK is looking after your group")
        .setContentText("Offline · Bluetooth only · tap to open")
        .setOngoing(true).setContentIntent(openApp()).build()

    /** Text here is a stop-gap until the UI catalogues (ur / en / roman-ur) reach the service in W5. */
    private fun notifyAlert(a: Alert) {
        val (title, text) = when (a) {
            is Alert.OutOfRange -> "Out of range" to "Member #${a.idx} not heard for a while — last known position kept"
            is Alert.SosIn -> "SOS" to "Member #${a.origin} needs help"
            is Alert.SosCancelled -> "SOS cancelled" to "Member #${a.origin} cancelled the SOS"
            is Alert.FarFromGroup -> "Far from the group" to "Member #${a.idx} is ${a.distanceM.toInt()} m away"
            is Alert.ActionIn -> if (a.priority == pk.lostlink.core.domain.Priority.INFO) return
                else "Group message" to "Action ${a.actionId} from #${a.origin}"
            is Alert.IndexChanged -> return
        }
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != 0) return
        nm.notify(nextAlertId++, NotificationCompat.Builder(this, CH_ALERT)
            .setSmallIcon(android.R.drawable.stat_notify_error).setContentTitle(title).setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(openApp()).build())
    }
}
