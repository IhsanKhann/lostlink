package pk.lostlink.app.bletest

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.core.content.FileProvider
import pk.lostlink.app.node.LiveProof
import pk.lostlink.app.node.LostLinkService
import pk.lostlink.app.node.NodeHost
import pk.lostlink.core.domain.Geo
import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Payloads
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Result
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * FIELD TEST ONLY — wave 2 milestone "A sees B" on the REAL stack: LostLinkNode in the foreground service,
 * BleAir, GnssPositioner. Phone A: "Create" shows a spoken code. Phone B: type that code, "Join". No camera needed.
 * Positions shown are real GNSS (or "no fix"), never simulated.
 * Live proof panel (field test R2): every number comes from Android or the node's logs, see [LiveProof].
 */
class NodeCheckActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var info: TextView
    private lateinit var banner: TextView
    private lateinit var proof: TextView
    private lateinit var code: EditText
    private lateinit var name: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NodeHost.init(this)
        val pad = (12 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        root.addView(TextView(this).apply { textSize = 20f; text = "LOSTLINK · node check (field test)" })
        banner = TextView(this).apply { textSize = 16f; setTextColor(Color.WHITE); setBackgroundColor(Color.rgb(190, 30, 30))
            setPadding(pad, pad / 2, pad, pad / 2); text = "Bluetooth is off — nobody can see you"; visibility = TextView.GONE }
        root.addView(banner)
        name = EditText(this).apply { hint = "my name"; setText(Build.MODEL.take(12)) }
        code = EditText(this).apply { hint = "spoken code, e.g. aasman chai patang 47"; inputType = InputType.TYPE_CLASS_TEXT }
        root.addView(name); root.addView(code)
        fun row(vararg b: Pair<String, () -> Unit>) = root.addView(LinearLayout(this).apply {
            b.forEach { (t, f) -> addView(Button(this@NodeCheckActivity).apply { text = t; setOnClickListener { f() } }) }
        })
        row("Create" to ::create, "Join" to ::join, "Leave" to { NodeHost.call { it.leave() }; LiveProof.reset(); refresh() })
        row("SOS" to { show(NodeHost.call { it.raiseSos() }) }, "Cancel SOS" to { show(NodeHost.call { it.cancelSos() }) },
            "Roll call" to { show(NodeHost.call { it.startRollcall() }) })
        row("Service ON" to { NodeHost.startService(this) }, "Service OFF" to { NodeHost.stopService(this) },
            "Export trip log" to { exportTripLog() })
        proof = TextView(this).apply { typeface = Typeface.MONOSPACE; textSize = 12f; setTextIsSelectable(true)
            setBackgroundColor(Color.rgb(235, 242, 235)); setTextColor(Color.BLACK); setPadding(pad / 2, pad / 2, pad / 2, pad / 2) }
        root.addView(proof)
        info = TextView(this).apply { typeface = Typeface.MONOSPACE; textSize = 13f; setTextIsSelectable(true) }
        root.addView(info)
        setContentView(ScrollView(this).apply { addView(root) })
        val perms = buildList {
            if (Build.VERSION.SDK_INT >= 31) { add(Manifest.permission.BLUETOOTH_SCAN); add(Manifest.permission.BLUETOOTH_ADVERTISE); add(Manifest.permission.BLUETOOTH_CONNECT) }
            add(Manifest.permission.ACCESS_FINE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
        }.filter { checkSelfPermission(it) != 0 }
        if (perms.isNotEmpty()) requestPermissions(perms.toTypedArray(), 3)
        ui.post(refresher)
    }

    private var last = ""
    private fun show(r: Any) { last = r.toString(); refresh() }

    /** Group name is fixed ("fieldtest") so both phones derive the same key from the code alone. */
    private fun create() {
        info.text = "deriving key…"
        Thread { val r = NodeHost.call { it.createGroup("fieldtest", Templates.EVENT, name.text.toString(), spokenJoin = true) }
            ui.post { if (r is Result.Ok) code.setText(r.value.spokenCode); show(r); NodeHost.startService(this) } }.start()
    }

    private fun join() {
        info.text = "deriving key…"
        val c = code.text.toString(); val n = name.text.toString()
        Thread { val r = NodeHost.call { it.joinByCode(c, "fieldtest", n) }; ui.post {
            // R7: say WHICH word is not on the list and the closest one, instead of a bare BAD_CODE.
            if (r is Result.Refused && r.code == "BAD_CODE") {
                val bad = pk.lostlink.core.domain.SpokenCode.unknownWords(c)
                show(if (bad.isEmpty()) "BAD_CODE: need 3 words and 2 digits, e.g. aasman chai patang 47"
                    else "BAD_CODE: " + bad.joinToString("; ") { (w, near) -> "\"$w\" is not a code word" + (near?.let { " — did you mean \"$it\"?" } ?: "") })
            } else show(r)
            NodeHost.startService(this) } }.start()
    }

    private val refresher = object : Runnable { override fun run() { refresh(); ui.postDelayed(this, 1000) } }

    /** Both append-only logs as JSON (format lostlink-triplog/1) → the Android share sheet. Read on the core thread. */
    private fun exportTripLog() = NodeHost.handler.post {
        val r = runCatching {
            val json = LiveProof.tripLogJson(this, NodeHost.node).toString(2)
            val dir = File(cacheDir, "triplogs").apply { mkdirs() }
            File(dir, "lostlink-triplog-${SimpleDateFormat("yyyyMMdd-HHmmss", Locale.US).format(Date())}.json").apply { writeText(json) }
        }
        ui.post {
            r.onSuccess { f ->
                val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", f)
                val send = Intent(Intent.ACTION_SEND).setType("application/json").putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                startActivity(Intent.createChooser(send, "Trip log"))
                show("exported ${f.name} (${f.length()} B)")
            }.onFailure { show("export failed: ${it.message}") }
        }
    }

    private val clock = SimpleDateFormat("HH:mm:ss", Locale.US)
    private fun ago(now: Long, t: Long) = "%.1fs".format((now - t) / 1000.0)

    /** R2 live proof, rendered on the core thread. Values only from Android ([LiveProof]) or the node's logs. */
    private fun proofText(): Pair<String, Boolean> {
        val now = System.currentTimeMillis()
        val r = LiveProof.radioJson(this)
        val air = LiveProof.air
        val btOn = air?.isEnabled ?: (android.bluetooth.BluetoothAdapter.getDefaultAdapter()?.isEnabled == true)
        val n = NodeHost.node
        val text = buildString {
            append("LIVE PROOF (from Android + logs, since ${clock.format(Date(LiveProof.since))})\n")
            val apm = r.opt("airplaneMode")
            append("airplane ${when (apm) { true -> "ON"; false -> "off"; else -> "unknown" }} · network: ${r.getString("activeNetwork")}\n")
            val rx = r.opt("uidRxBytes"); val tx = r.opt("uidTxBytes")
            append("this app's network bytes: rx ${if (rx is Number) rx else "n/a"} · tx ${if (tx is Number) tx else "n/a"}\n")
            // Android never confirms a scan: "scan requested" is only our side; a frame heard is the proof (R6).
            val lastFrame = air?.lastFrameAtMs ?: 0L
            val scanAt = air?.scanStartedAtMs ?: 0L
            append("bluetooth ${if (btOn) "ON" else "OFF"} · scan ${if (air?.scanning == true) "requested ${clock.format(Date(scanAt))}" else "NOT running"}" +
                " (starts ${r.getInt("scanStarts")}, failed ${r.getInt("scanFailures")})\n")
            append("  last frame heard: ${when {
                lastFrame == 0L -> "none yet"
                lastFrame < scanAt -> "${ago(now, lastFrame)} ago, NONE since this scan started"
                else -> "${ago(now, lastFrame)} ago"
            }}\n")
            val dup = r.getInt("advDuplicateCallbacks")
            append("broadcasts: started ${r.getInt("advStarts")} · ok ${r.getInt("advOk")} · failed ${r.getInt("advFailed")} · skipped (BT off) ${r.getInt("advSkippedBluetoothOff")}" +
                (if (dup > 0) " · duplicate answers $dup" else "") + "\n")
            append("frames heard ${r.getInt("framesHeard")} · opened (our group) ${r.getInt("framesOpened")}\n")
            LiveProof.bluetoothChanges.takeLast(3).forEach { (t, on) -> append("  ${clock.format(Date(t))} bluetooth ${if (on) "ON" else "OFF"}\n") }
            val g = n.group()
            if (g != null) {
                // R7: seq is the BEACON seq (it rises every few s); "last" names the type of the newest packet of any kind.
                append("\nmember heard     bcn seq hop via   last  rssi\n")
                LiveProof.lastByOrigin.entries.sortedBy { it.key }.forEach { (idx, h) ->
                    if (idx == g.myIdx) return@forEach
                    val b = LiveProof.lastBeaconByOrigin[idx]
                    val link = LiveProof.linkByRelayer[h.relayer]
                    append("#%-5d %-9s %-7s %-3s %-5s %-5s %s\n".format(idx, ago(now, h.atMs) + " ago", b?.seq?.toString() ?: "none",
                        b?.hop?.toString() ?: "—", if (b != null && b.hop > 0) "#${b.relayer}" else "—", h.type.name.take(5),
                        link?.let { "${it.rssi} dBm (${ago(now, it.atMs)})" } ?: "—"))
                }
                if (LiveProof.lastByOrigin.keys.none { it != g.myIdx }) append("(nothing heard from another member yet)\n")
                // Event timeline straight from the append-only event log: each event, then its receipts with times.
                val log = n.eventLog()
                val acks = log.filter { it.type == PacketType.ACK }.map { it to Payloads.readAck(it.payload) }
                val evs = log.filter { it.type != PacketType.ACK }.takeLast(5)
                if (evs.isNotEmpty()) append("\nevents (newest last):\n")
                evs.forEach { e ->
                    val who = if (e.origin == g.myIdx) "me" else "#${e.origin}"
                    append("${clock.format(Date(e.rxAt))} ${e.type} from $who seq ${e.eventSeq}${if (e.origin != g.myIdx) " hop ${e.hop}" else ""}\n")
                    acks.filter { (_, a) -> a.eventOrigin == e.origin && a.eventSeq == e.eventSeq }.forEach { (rec, a) ->
                        val ans = when (a.answer) { 0 -> "delivered"; 1 -> "here"; 2 -> "coming"; else -> "answer ${a.answer}" }
                        append("   +%.1fs receipt #%d: %s\n".format((rec.rxAt - e.rxAt) / 1000.0, rec.origin, ans))
                    }
                }
            }
        }
        return text to btOn
    }

    /** Renders on the core thread, then posts the text to the UI thread: the screen never waits on PBKDF2. */
    private fun refresh() = NodeHost.handler.post {
        val text = runCatching { NodeHost.node.let { n ->
            val g = n.group() ?: return@let "no group · service ${if (LostLinkService.running) "ON" else "off"}\n$last"
            buildString {
                append("group ${g.name} · me #${g.myIdx}${if (g.myIdx == g.leaderIdx) " (leader)" else ""} · tpl ${g.template.key}${if (g.templateKnown) "" else "?"}\n")
                append("service ${if (LostLinkService.running) "ON" else "off"} · code: ${n.invite()?.spokenCode ?: "-"}\n")
                append("last: $last\n\nidx name         status hops via   dist  age\n")
                val now = System.currentTimeMillis()
                n.roster().forEach { m ->
                    append("#%-3d %-12s %-6s %-4d %-5s %-5s %ds\n".format(m.idx, (m.name ?: "?").take(12), m.status, m.hops,
                        m.viaName ?: m.viaIdx?.let { "#$it" } ?: "—", m.distanceM?.let { "${it.toInt()}m " + Geo.compass8(m.bearingDeg!!) } ?: "nofix",
                        (now - m.lastNewSeqAt) / 1000))
                }
                if (n.roster().isEmpty()) append("(nobody yet)\n")
                append("\nalerts:\n"); n.alerts().takeLast(8).reversed().forEach { append("  $it\n") }
            }
        } }.getOrElse { "error: ${it.message}" }
        val (p, btOn) = runCatching { proofText() }.getOrElse { "proof error: ${it.message}" to true }
        ui.post { info.text = text; proof.text = p; banner.visibility = if (btOn) TextView.GONE else TextView.VISIBLE }
    }

    override fun onDestroy() { ui.removeCallbacks(refresher); super.onDestroy() }
}
