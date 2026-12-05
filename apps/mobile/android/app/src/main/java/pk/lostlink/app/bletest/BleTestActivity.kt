package pk.lostlink.app.bletest

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import pk.lostlink.app.air.BleAir
import pk.lostlink.core.domain.Crypto
import pk.lostlink.core.domain.GroupKeys
import pk.lostlink.core.domain.OpenResult
import pk.lostlink.core.domain.Packet
import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Payloads
import pk.lostlink.core.domain.Sealer
import pk.lostlink.core.domain.SpokenCode
import java.security.SecureRandom
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * FIELD TEST ONLY: proves the radio path before the real UI exists (wave 2 milestone "A sees B", wave 3 "C via B").
 * Every phone joins the fixed test group (spoken code "aasman chai patang 47" + group "bletest", PBKDF2, so the key is
 * derived and not hard-coded), advertises a BEACON with no position (the no-fix marker, never a fake point), and shows
 * every packet it hears with RSSI and the verdict of Sealer.open.
 *
 * Relay ON: round-robin between my own beacon and the newest packet of every other origin (hop + 1, TTL 5).
 * Min RSSI: drop weaker packets, so A–B–C can be staged in one room. The screen labels it as a range limiter.
 */
class BleTestActivity : Activity() {
    private data class Heard(val origin: Int, val seq: Int, val hop: Int, val relayer: Int, val rssi: Int, val at: Long, val bytes: ByteArray)

    private val ui = Handler(Looper.getMainLooper())
    private val rng = SecureRandom()
    private val myIdx = 1 + rng.nextInt(254)
    private var keys: GroupKeys? = null
    private var air: BleAir? = null
    private var running = false
    private var relay = false
    private var minRssi: Int? = null
    private var seq = rng.nextInt(0x10000)
    private var tickNo = 0
    private val newest = ConcurrentHashMap<Int, Heard>()       // origin → newest packet (by seq)
    private val counts = ConcurrentHashMap<String, AtomicInteger>()
    private val logLines = ArrayDeque<String>()

    private lateinit var status: TextView
    private lateinit var table: TextView
    private lateinit var logView: TextView
    private lateinit var relayBtn: Button
    private lateinit var rssiBtn: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        setContentView(buildUi())
        log("me = #$myIdx · deriving test group key…")
        Thread {
            val code = SpokenCode.normalize("aasman chai patang 47")!!
            val k = GroupKeys.fromSecret(Crypto.secretFromCode(code, "bletest"))
            ui.post { keys = k; log("key ready · test group 'bletest'"); refresh() }
        }.start()
        requestRadioPermissions()
    }

    private fun buildUi(): ScrollView {
        val pad = (12 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun text(size: Float, mono: Boolean = false) = TextView(this).apply {
            textSize = size; if (mono) typeface = Typeface.MONOSPACE; setTextIsSelectable(true)
        }
        root.addView(text(20f).apply { text = "LOSTLINK · BLE field test" })
        root.addView(text(12f).apply { text = "Test only. No positions are sent. Group 'bletest'." })
        status = text(14f, mono = true); root.addView(status)
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        row.addView(Button(this).apply { text = "Start/Stop"; setOnClickListener { toggle() } })
        relayBtn = Button(this).apply { setOnClickListener { relay = !relay; log("relay ${if (relay) "ON" else "OFF"}"); refresh() } }
        row.addView(relayBtn)
        rssiBtn = Button(this).apply { setOnClickListener { cycleRssi() } }
        row.addView(rssiBtn)
        row.addView(Button(this).apply { text = "Clear"; setOnClickListener { newest.clear(); counts.clear(); refresh() } })
        root.addView(row)
        table = text(14f, mono = true); root.addView(table)
        logView = text(11f, mono = true); root.addView(logView)
        return ScrollView(this).apply { addView(root) }
    }

    private fun cycleRssi() {
        val steps = listOf(null, -60, -70, -80)
        minRssi = steps[(steps.indexOf(minRssi) + 1) % steps.size]
        log("range limiter: ${minRssi?.let { "drop < $it dBm" } ?: "off"}")
        refresh()
    }

    private fun requestRadioPermissions() {
        val perms = if (Build.VERSION.SDK_INT >= 31)
            arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.ACCESS_FINE_LOCATION)
        else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        val missing = perms.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isNotEmpty()) requestPermissions(missing.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        permissions.forEachIndexed { i, p -> log("perm ${p.substringAfterLast('.')} = ${if (grantResults[i] == 0) "granted" else "DENIED"}") }
        refresh()
    }

    private fun toggle() {
        if (running) { stopAll(); return }
        if (keys == null) { log("wait: key not ready"); return }
        // BleAir already wrote msg to logcat: show it on screen only (one logcat line per event).
        val a = BleAir(this, ::onHeard) { msg -> ui.post { log(msg, toLogcat = false) } }
        if (!a.isEnabled) { log("Bluetooth is OFF — turn it on"); return }
        air = a; running = true
        a.startScan()
        ui.post(ticker)
    }

    private fun stopAll() { running = false; ui.removeCallbacks(ticker); air?.stop(); air = null; refresh() }

    /** One tick per second: advertise the next packet in the round-robin. */
    private val ticker = object : Runnable {
        override fun run() {
            if (!running) return
            val k = keys ?: return
            val now = System.currentTimeMillis()
            tickNo++
            val others = if (relay) newest.values.filter { it.hop < 5 && now - it.at < 60_000 }.sortedBy { it.origin } else emptyList()
            val slot = tickNo % (others.size + 1)
            val bytes = if (slot == 0 || others.isEmpty()) {
                seq = (seq + 1) and 0xFFFF
                Sealer.seal(k, Packet(PacketType.BEACON, myIdx, seq, Payloads.beacon(null, 0, 15, 0)), now)
            } else {
                val h = others[slot - 1]
                val opened = Sealer.open(k, h.bytes, now) as? OpenResult.Ok
                opened?.let { Sealer.seal(k, it.packet.relayedBy(myIdx), now) }
            }
            if (bytes != null) air?.advertise(bytes)
            refresh()
            ui.postDelayed(this, 1000)
        }
    }

    private fun onHeard(bytes: ByteArray, rssi: Int, address: String) {
        val k = keys ?: return
        val lim = minRssi
        if (lim != null && rssi < lim) { bump("dropped<rssi"); return }
        val verdict = Sealer.open(k, bytes, System.currentTimeMillis())
        when (verdict) {
            is OpenResult.Ok -> {
                val p = verdict.packet
                bump("Ok")
                if (p.origin == myIdx) { bump("echo-of-me"); return }
                val prev = newest[p.origin]
                val newer = prev == null || ((p.seq - prev.seq) and 0xFFFF) in 1..32767 || (p.seq == prev.seq && p.hop < prev.hop)
                if (newer) {
                    newest[p.origin] = Heard(p.origin, p.seq, p.hop, p.relayer, rssi, System.currentTimeMillis(), bytes)
                    Log.i(BleAir.TAG, "HEARD origin=${p.origin} seq=${p.seq} hop=${p.hop} via=${p.relayer} rssi=$rssi mac=$address")
                }
            }
            OpenResult.NotOurGroup -> bump("NotOurGroup")
            OpenResult.BadMac -> { bump("BadMac"); Log.w(BleAir.TAG, "BAD_MAC from $address rssi=$rssi") }
            OpenResult.Malformed -> bump("Malformed(len=${bytes.size})")
        }
    }

    private fun bump(k: String) { counts.getOrPut(k) { AtomicInteger() }.incrementAndGet() }

    private fun log(msg: String, toLogcat: Boolean = true) {
        if (toLogcat) Log.i(BleAir.TAG, msg)
        logLines.addFirst("%tT %s".format(System.currentTimeMillis(), msg))
        while (logLines.size > 40) logLines.removeLast()
        if (::logView.isInitialized) logView.text = logLines.joinToString("\n")
    }

    private fun refresh() {
        val now = System.currentTimeMillis()
        relayBtn.text = "Relay: ${if (relay) "ON" else "OFF"}"
        rssiBtn.text = "Range: ${minRssi?.let { "≥$it" } ?: "off"}"
        status.text = buildString {
            append("me #$myIdx · ${if (running) "RUNNING" else "stopped"} · seq $seq · key ${if (keys == null) "…" else "ok"}\n")
            air?.let { append("adv fails ${it.advFailures}${it.lastAdvError?.let { e -> " (last code=$e)" } ?: ""}\n") }
            append("verdicts: ${counts.entries.sortedBy { it.key }.joinToString { "${it.key}=${it.value}" }}")
        }
        table.text = buildString {
            append("origin  seq    hop via  rssi  age\n")
            newest.values.sortedBy { it.origin }.forEach { h ->
                val via = if (h.hop == 0) "—" else "#${h.relayer}"
                append("#%-5d %-6d %-3d %-4s %-5d %ds\n".format(h.origin, h.seq, h.hop, via, h.rssi, (now - h.at) / 1000))
            }
            if (newest.isEmpty()) append("(nobody heard yet)\n")
        }
    }

    override fun onDestroy() { stopAll(); super.onDestroy() }
}
