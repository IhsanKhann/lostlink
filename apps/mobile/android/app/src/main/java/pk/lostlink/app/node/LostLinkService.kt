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
                air = BleAir(this,
                    onHeard = { bytes, rssi, _ -> NodeHost.handler.post {
                        LiveProof.heard(NodeHost.node.hear(bytes), rssi, System.currentTimeMillis()) } },
                    onBluetooth = ::onBluetooth,
                ).also {
                    LiveProof.air = it
                    it.watchBluetooth(NodeHost.handler)    // R3: restart listening when Bluetooth comes back
                    onBluetooth(it.isEnabled)
                    if (it.isEnabled) it.startScan() else Log.w(BleAir.TAG, "Bluetooth OFF at service start: waiting for it")
                }
            }
            NodeHost.handler.post(ticker)
            Log.i(BleAir.TAG, "service started")
        }
        return START_STICKY
    }

    private var ticksSinceSave = 0
    private val SAVE_EVERY_TICKS = 30   // ~30 s at the 1 s tick

    private val ticker = object : Runnable {
        override fun run() {
            if (!running) return
            try {
                air?.keepListening()                                  // R3 safety net (rate-limited)
                air?.let { NodeHost.node.setListening(it.isEnabled && it.scanning) }   // R8: our deafness is not their separation
                val bytes = NodeHost.node.tick()
                if (bytes != null) air?.advertise(bytes)
                val alerts = NodeHost.node.alerts()
                if (alerts.size < alertsSeen) alertsSeen = 0          // group left / wiped
                alerts.drop(alertsSeen).forEach { a -> notifyAlert(a); NodeHost.alertListeners.forEach { l -> l(a) } }
                alertsSeen = alerts.size
                NodeHost.listeners.forEach { it() }
                if (++ticksSinceSave >= SAVE_EVERY_TICKS) { ticksSinceSave = 0; NodeHost.saveActive() }   // counters + INFO learnt survive a kill
            } catch (t: Throwable) {
                Log.e(BleAir.TAG, "tick failed", t)
            }
            NodeHost.handler.postDelayed(this, TICK_MS)
        }
    }

    override fun onDestroy() {
        running = false
        NodeHost.handler.removeCallbacks(ticker)
        NodeHost.handler.post { air?.stop(); air = null; LiveProof.air = null }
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

    /** R1: Bluetooth state changed (core thread). Swap the persistent notification's text, once per change. */
    private fun onBluetooth(on: Boolean) {
        if (LiveProof.bluetoothOn == on) return
        LiveProof.bluetooth(on)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != 0) return
        getSystemService(NotificationManager::class.java).notify(NOTIF_RUN, runNotification(on))
    }

    /** Text is a stop-gap until the catalogues (ur / en / roman-ur) reach the service in W5. */
    private fun runNotification(bluetoothOn: Boolean = LiveProof.bluetoothOn != false): Notification =
        NotificationCompat.Builder(this, CH_RUN)
            .setSmallIcon(if (bluetoothOn) android.R.drawable.stat_sys_data_bluetooth else android.R.drawable.stat_notify_error)
            .setContentTitle(if (bluetoothOn) "LOSTLINK is looking after your group" else "Bluetooth is off — nobody can see you")
            .setContentText(if (bluetoothOn) "Offline · Bluetooth only · tap to open" else "Turn Bluetooth on: you are not sending or listening")
            .setOnlyAlertOnce(true).setOngoing(true).setContentIntent(openApp()).build()

    /** Text here is a stop-gap until the UI catalogues (ur / en / roman-ur) reach the service in W5. */
    /** R8: the member's name as they set it (NAME packet), "Member #n" only until it has been heard. Core thread. */
    private fun who(idx: Int): String =
        runCatching { NodeHost.node.roster().firstOrNull { it.idx == idx }?.name }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Member #$idx"

    private fun notifyAlert(a: Alert) {
        val (title, text) = when (a) {
            is Alert.OutOfRange -> "Out of range" to "${who(a.idx)} not heard for a while — " +
                if (a.lastFix != null) "last known position kept" else "no position received"   // R8: never claim a position we never had
            is Alert.SosIn -> "SOS" to "${who(a.origin)} needs help"
            is Alert.SosCancelled -> "SOS cancelled" to "${who(a.origin)} cancelled the SOS"
            is Alert.FarFromGroup -> "Far from the group" to "${who(a.idx)} is ${a.distanceM.toInt()} m away"
            is Alert.ActionIn -> if (a.priority == pk.lostlink.core.domain.Priority.INFO) return
                else "Group message" to "Action ${a.actionId} from ${who(a.origin)}"
            is Alert.IndexChanged -> return
            is Alert.RingIn -> "Ringing" to "Member #${a.origin} is ringing your phone"
            is Alert.RollcallIn -> "Headcount" to "Member #${a.origin} asks: are you here? Tap to answer"
        }
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != 0) return
        nm.notify(nextAlertId++, NotificationCompat.Builder(this, CH_ALERT)
            .setSmallIcon(android.R.drawable.stat_notify_error).setContentTitle(title).setContentText(text)
            .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true).setContentIntent(openApp()).build())
    }
}
