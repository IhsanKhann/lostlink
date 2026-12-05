package pk.lostlink.app.node

import android.content.Context
import android.content.Intent
import android.os.BatteryManager
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import pk.lostlink.app.air.BleAir
import pk.lostlink.app.air.GnssPositioner
import pk.lostlink.core.domain.GroupShelf
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.LostLinkNode
import java.security.SecureRandom
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Owns the one [LostLinkNode] of this process and the single "core" thread every call to it runs on
 * (the node is not thread-safe by design: one writer, like a POS store transaction).
 * The foreground service drives [tick] and radio input; the Capacitor plugin and debug screen only call [call].
 *
 * Saved groups ("My groups", Gate 4.2): [shelf] is opened on the core thread at [init] and the active group is put back
 * on the air before any other call runs, so a killed process comes back in its group. Logs are not saved: the roster
 * refills from beacons within seconds.
 */
object NodeHost {
    private val thread = HandlerThread("lostlink-core").also { it.start() }
    val handler = Handler(thread.looper)
    @Volatile private var appContext: Context? = null
    private var positioner: GnssPositioner? = null

    val node: LostLinkNode by lazy {
        LostLinkNode(
            clock = System::currentTimeMillis,
            position = { positioner?.current() },
            batteryPct = { appContext?.let { (it.getSystemService(Context.BATTERY_SERVICE) as BatteryManager)
                .getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) } ?: 0 },
            rng = SecureRandom(),
        )
    }

    /** Listeners for "something changed" (roster tick, new alert). Called on the core thread. */
    val listeners = CopyOnWriteArrayList<() -> Unit>()
    val alertListeners = CopyOnWriteArrayList<(Alert) -> Unit>()

    fun init(context: Context) {
        if (appContext != null) return
        appContext = context.applicationContext
        positioner = GnssPositioner(context.applicationContext)
        val ctx = context.applicationContext
        handler.post {   // first job on the core thread: every later call sees the restored group
            val s = GroupShelf(System::currentTimeMillis, KeystoreShelfStore(ctx))
            if (!s.loadedCleanly) Log.e(BleAir.TAG, "saved groups could not be read (key or file lost)")
            shelf = s
            s.active()?.let { rec -> Log.i(BleAir.TAG, "restore group: ${node.restore(rec)}") }
        }
    }

    /** Saved groups. Null until [init] has run its first core-thread job. Core thread only. */
    @Volatile var shelf: GroupShelf? = null
        private set

    /** Save the group on the air (counters, paused, leader learnt from INFO). Core thread. Never throws. */
    fun saveActive() {
        val s = shelf ?: return
        val rec = node.record() ?: return
        runCatching { s.put(rec, activate = true) }.onFailure { Log.e(BleAir.TAG, "save group failed: $it") }
    }

    fun startPositioning() = handler.post { runCatching { positioner?.start(thread.looper) }.onFailure { Log.w(BleAir.TAG, "GNSS start failed: $it") } }
    fun stopPositioning() = handler.post { positioner?.stop() }

    /** Run [block] on the core thread and wait for its result (max 20 s: PBKDF2 for a spoken code takes 1–5 s on a slow phone). */
    fun <T> call(block: (LostLinkNode) -> T): T {
        if (Thread.currentThread() === thread) return block(node)
        val out = AtomicReference<Result<T>>()
        val done = CountDownLatch(1)
        handler.post { out.set(runCatching { block(node) }); done.countDown() }
        check(done.await(20, TimeUnit.SECONDS)) { "core thread busy" }
        return out.get().getOrThrow()
    }

    fun startService(context: Context) {
        init(context)
        val i = Intent(context, LostLinkService::class.java)
        if (android.os.Build.VERSION.SDK_INT >= 26) context.startForegroundService(i) else context.startService(i)
    }

    fun stopService(context: Context) { context.stopService(Intent(context, LostLinkService::class.java)) }
}
