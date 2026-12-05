package pk.lostlink.app.node

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.TrafficStats
import android.os.Process
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject
import pk.lostlink.app.air.BleAir
import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Payloads
import pk.lostlink.core.services.Heard
import pk.lostlink.core.services.LostLinkNode
import pk.lostlink.core.services.Outcome
import java.util.concurrent.ConcurrentHashMap

/**
 * Field test R2, "live proof": every value here comes from Android or from the node's append-only logs.
 * Nothing is typed in, estimated or simulated. Written on the core thread; read from any thread.
 *
 * R5 rule: a read that fails is shown as failed ("unknown …", "error …", null → "n/a"), NEVER as a value that
 * looks like proof ("none", 0, false). A failure must not be able to pass for "offline".
 */
object LiveProof {
    /** What one radio frame told us: [rssi] is of the phone that transmitted THIS copy (the relayer, or origin at hop 0). */
    data class LastHeard(val atMs: Long, val type: PacketType, val seq: Int, val hop: Int, val relayer: Int)
    data class Link(val rssi: Int, val atMs: Long)

    @Volatile var air: BleAir? = null
    @Volatile var bluetoothOn: Boolean? = null; private set
    /** (time, on/off) — one entry per change, never one per tick. */
    val bluetoothChanges = java.util.concurrent.CopyOnWriteArrayList<Pair<Long, Boolean>>()
    @Volatile var framesHeard = 0; private set
    @Volatile var framesOpened = 0; private set
    /** origin → last packet of that member we opened. */
    val lastByOrigin = ConcurrentHashMap<Int, LastHeard>()
    /** origin → last BEACON (its seq rises every beacon; INFO / NAME seqs barely move, field test R7). */
    val lastBeaconByOrigin = ConcurrentHashMap<Int, LastHeard>()
    /** direct neighbour (relayer index) → last RSSI. */
    val linkByRelayer = ConcurrentHashMap<Int, Link>()

    private val uid = Process.myUid()
    private val rx0 = runCatching { TrafficStats.getUidRxBytes(uid) }.getOrDefault(-1L)
    private val tx0 = runCatching { TrafficStats.getUidTxBytes(uid) }.getOrDefault(-1L)
    val since = System.currentTimeMillis()

    fun bluetooth(on: Boolean, now: Long = System.currentTimeMillis()) {
        if (bluetoothOn == on) return
        bluetoothOn = on; bluetoothChanges += now to on
        while (bluetoothChanges.size > 50) bluetoothChanges.removeAt(0)
    }

    fun heard(h: Heard, rssi: Int, now: Long) {
        framesHeard++
        if (h.origin == null || h.type == null) return
        framesOpened++
        if (h.outcome != Outcome.ECHO) {
            val l = LastHeard(now, h.type!!, h.seq!!, h.hop!!, h.relayer!!)
            lastByOrigin[h.origin!!] = l
            if (l.type == PacketType.BEACON) lastBeaconByOrigin[h.origin!!] = l
        }
        linkByRelayer[h.relayer!!] = Link(rssi, now)
    }

    fun reset() { lastByOrigin.clear(); lastBeaconByOrigin.clear(); linkByRelayer.clear() }

    /** Bytes this app moved over ANY network since the process started (UNSUPPORTED = -1 on some kernels). */
    fun uidBytes(): Pair<Long, Long>? {
        val rx = runCatching { TrafficStats.getUidRxBytes(uid) }.getOrDefault(-1L)
        val tx = runCatching { TrafficStats.getUidTxBytes(uid) }.getOrDefault(-1L)
        if (rx < 0 || tx < 0 || rx0 < 0 || tx0 < 0) return null
        return (rx - rx0) to (tx - tx0)
    }

    /** null = could not read the setting (shown "unknown"); there is no default that could pass for "off". */
    fun airplaneMode(c: Context): Boolean? = runCatching {
        Settings.Global.getInt(c.contentResolver, Settings.Global.AIRPLANE_MODE_ON) == 1
    }.getOrNull()

    /**
     * "none" ONLY when Android answered that there is no active network. Otherwise its transports, e.g. "wifi".
     * A failed read says so: "unknown (no permission)" / "error: …" / "unknown (no capabilities)".
     */
    fun activeNetwork(c: Context): String {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return "unknown (no ConnectivityManager)"
        val n = try { cm.activeNetwork } catch (e: SecurityException) { return "unknown (no permission)" }
            catch (t: Throwable) { return "error: ${t.javaClass.simpleName}" }
            ?: return "none"
        val caps = try { cm.getNetworkCapabilities(n) } catch (e: SecurityException) { return "unknown (no permission)" }
            catch (t: Throwable) { return "error: ${t.javaClass.simpleName}" }
            ?: return "unknown (no capabilities)"
        return buildList {
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) add("wifi")
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) add("cellular")
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_BLUETOOTH)) add("bt-tether")
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) add("ethernet")
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) add("vpn")
        }.joinToString("+").ifEmpty { "other" }
    }

    /** The radio and network half of the panel, as JSON (the plugin and the export share it). */
    fun radioJson(c: Context): JSONObject {
        val a = air
        val bytes = uidBytes()
        return JSONObject()
            .put("sinceMs", since)
            .put("airplaneMode", airplaneMode(c) ?: JSONObject.NULL)
            .put("activeNetwork", activeNetwork(c))
            .put("uidRxBytes", bytes?.first ?: JSONObject.NULL).put("uidTxBytes", bytes?.second ?: JSONObject.NULL)
            .put("bluetoothOn", a?.isEnabled ?: JSONObject.NULL)
            .put("listening", a?.scanning ?: false)
            .put("scanStarts", a?.scanStarts ?: 0).put("scanFailures", a?.scanFailures ?: 0)
            // Android never confirms a scan; the only proof of listening is a frame actually heard (0 → null).
            .put("scanStartedAtMs", a?.scanStartedAtMs?.takeIf { it > 0 } ?: JSONObject.NULL)
            .put("lastFrameAtMs", a?.lastFrameAtMs?.takeIf { it > 0 } ?: JSONObject.NULL)
            .put("advDuplicateCallbacks", a?.advDuplicateCallbacks ?: 0)
            .put("advStarts", a?.advStarts ?: 0).put("advOk", a?.advOk ?: 0).put("advFailed", a?.advFailures ?: 0)
            .put("advSkippedBluetoothOff", a?.advSkippedOff ?: 0)
            .put("framesHeard", framesHeard).put("framesOpened", framesOpened)
            .put("bluetoothChanges", JSONArray().also { arr -> bluetoothChanges.forEach { (t, on) ->
                arr.put(JSONObject().put("atMs", t).put("on", on)) } })
    }

    /**
     * Trip log for the site's viewer: both append-only logs, raw (payload hex) and decoded where the type is known.
     * Must be called on the core thread.
     */
    fun tripLogJson(c: Context, n: LostLinkNode): JSONObject {
        val g = n.group()
        fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
        return JSONObject()
            .put("format", "lostlink-triplog/1")
            .put("exportedAtMs", System.currentTimeMillis())
            .put("group", if (g == null) JSONObject.NULL else JSONObject().put("name", g.name).put("template", g.template.key)
                .put("myIdx", g.myIdx).put("leaderIdx", g.leaderIdx).put("expiresAtMs", g.expiresAtMs))
            .put("radio", radioJson(c))
            .put("sightings", JSONArray().also { arr -> n.sightingLog().forEach { s ->
                val o = JSONObject().put("type", s.type.name).put("origin", s.origin).put("seq", s.seq).put("hop", s.hop)
                    .put("relayer", s.relayer).put("rxAt", s.rxAt).put("payload", hex(s.payload))
                if (s.type == PacketType.BEACON) runCatching {
                    val b = Payloads.readBeacon(s.payload)
                    o.put("latE7", b.fix?.latE7 ?: JSONObject.NULL).put("lonE7", b.fix?.lonE7 ?: JSONObject.NULL)
                        .put("accuracyM", b.fix?.accuracyM ?: JSONObject.NULL).put("battery0to15", b.battery0to15).put("flags", b.flags)
                }
                if (s.type == PacketType.NAME) runCatching { o.put("name", Payloads.readName(s.payload)) }
                arr.put(o)
            } })
            .put("events", JSONArray().also { arr -> n.eventLog().forEach { e ->
                val o = JSONObject().put("type", e.type.name).put("origin", e.origin).put("eventSeq", e.eventSeq).put("hop", e.hop)
                    .put("relayer", e.relayer).put("rxAt", e.rxAt).put("payload", hex(e.payload))
                runCatching {
                    if (e.type == PacketType.ACK) Payloads.readAck(e.payload).let {
                        o.put("ackOf", JSONObject().put("origin", it.eventOrigin).put("eventSeq", it.eventSeq)).put("answer", it.answer) }
                    else Payloads.readEvent(e.payload).let {
                        o.put("actionId", it.actionId).put("param", it.param)
                            .put("latE7", it.point?.latE7 ?: JSONObject.NULL).put("lonE7", it.point?.lonE7 ?: JSONObject.NULL) }
                }
                arr.put(o)
            } })
    }
}
