package pk.lostlink.app.bletest

import android.Manifest
import android.app.Activity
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
import pk.lostlink.app.node.LostLinkService
import pk.lostlink.app.node.NodeHost
import pk.lostlink.core.domain.Geo
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Result

/**
 * FIELD TEST ONLY — wave 2 milestone "A sees B" on the REAL stack: LostLinkNode in the foreground service,
 * BleAir, GnssPositioner. Phone A: "Create" shows a spoken code. Phone B: type that code, "Join". No camera needed.
 * Positions shown are real GNSS (or "no fix"), never simulated.
 */
class NodeCheckActivity : Activity() {
    private val ui = Handler(Looper.getMainLooper())
    private lateinit var info: TextView
    private lateinit var code: EditText
    private lateinit var name: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        NodeHost.init(this)
        val pad = (12 * resources.displayMetrics.density).toInt()
        val root = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        root.addView(TextView(this).apply { textSize = 20f; text = "LOSTLINK · node check (field test)" })
        name = EditText(this).apply { hint = "my name"; setText(Build.MODEL.take(12)) }
        code = EditText(this).apply { hint = "spoken code, e.g. aasman chai patang 47"; inputType = InputType.TYPE_CLASS_TEXT }
        root.addView(name); root.addView(code)
        fun row(vararg b: Pair<String, () -> Unit>) = root.addView(LinearLayout(this).apply {
            b.forEach { (t, f) -> addView(Button(this@NodeCheckActivity).apply { text = t; setOnClickListener { f() } }) }
        })
        row("Create" to ::create, "Join" to ::join, "Leave" to { NodeHost.call { it.leave() }; refresh() })
        row("SOS" to { show(NodeHost.call { it.raiseSos() }) }, "Cancel SOS" to { show(NodeHost.call { it.cancelSos() }) },
            "Roll call" to { show(NodeHost.call { it.startRollcall() }) })
        row("Service ON" to { NodeHost.startService(this) }, "Service OFF" to { NodeHost.stopService(this) })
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
        Thread { val r = NodeHost.call { it.joinByCode(c, "fieldtest", n) }; ui.post { show(r); NodeHost.startService(this) } }.start()
    }

    private val refresher = object : Runnable { override fun run() { refresh(); ui.postDelayed(this, 1000) } }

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
        ui.post { info.text = text }
    }

    override fun onDestroy() { ui.removeCallbacks(refresher); super.onDestroy() }
}
