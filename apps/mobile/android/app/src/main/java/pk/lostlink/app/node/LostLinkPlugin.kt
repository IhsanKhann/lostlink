package pk.lostlink.app.node

import android.Manifest
import android.content.Intent
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.ActivityCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import pk.lostlink.core.domain.Fix
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.LostLinkNode
import pk.lostlink.core.services.Result

/**
 * Door D1': the TypeScript App API calls in here; events go out as "state" (every tick) and "alert".
 * No logic: every method is one call to the services door on the core thread, and refusals come back as
 * { ok: false, code } (never thrown), matching the D1 contract.
 */
@CapacitorPlugin(name = "LostLink")
class LostLinkPlugin : Plugin() {

    override fun load() {
        NodeHost.init(context)
        NodeHost.listeners += { if (hasListeners("state")) notifyListeners("state", snapshot(NodeHost.node)) }
        NodeHost.alertListeners += { a -> notifyListeners("alert", alertJson(a)) }
    }

    private fun <T> reply(call: PluginCall, r: Result<T>, value: (T) -> Any? = { it }) = when (r) {
        is Result.Ok -> call.resolve(JSObject().put("ok", true).put("value", value(r.value)))
        is Result.Refused -> call.resolve(JSObject().put("ok", false).put("code", r.code))
    }

    private fun guarded(call: PluginCall, block: () -> Unit) =
        try { block() } catch (t: Throwable) { call.reject("INTERNAL", t.message ?: t.javaClass.simpleName) }

    // ---- service + permissions

    private fun neededPermissions(): List<String> = buildList {
        if (Build.VERSION.SDK_INT >= 31) { add(Manifest.permission.BLUETOOTH_SCAN); add(Manifest.permission.BLUETOOTH_ADVERTISE); add(Manifest.permission.BLUETOOTH_CONNECT) }
        add(Manifest.permission.ACCESS_FINE_LOCATION)
        if (Build.VERSION.SDK_INT >= 33) add(Manifest.permission.POST_NOTIFICATIONS)
    }

    @PluginMethod fun radioPermissions(call: PluginCall) {
        val o = JSObject()
        neededPermissions().forEach { o.put(it.substringAfterLast('.'), context.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED) }
        call.resolve(o)
    }

    /** Shows the system dialogs; the UI then re-reads [radioPermissions]. */
    @PluginMethod fun askRadioPermissions(call: PluginCall) {
        val missing = neededPermissions().filter { context.checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }
        if (missing.isNotEmpty()) ActivityCompat.requestPermissions(activity, missing.toTypedArray(), 7)
        call.resolve(JSObject().put("asked", JSArray(missing)))
    }

    @PluginMethod fun startService(call: PluginCall) = guarded(call) { NodeHost.startService(context); call.resolve(JSObject().put("ok", true)) }
    @PluginMethod fun stopService(call: PluginCall) = guarded(call) { NodeHost.stopService(context); call.resolve(JSObject().put("ok", true)) }

    // ---- group

    @PluginMethod fun createGroup(call: PluginCall) = guarded(call) {
        val tpl = Templates.byKey(call.getString("template") ?: "trip")
        val r = NodeHost.call { n -> n.createGroup(call.getString("name") ?: "", tpl, call.getString("myName") ?: "", call.getBoolean("spokenJoin") ?: false)
            .also { if (it is Result.Ok) NodeHost.saveActive() } }
        reply(call, r) { JSObject().put("qr", it.qr).put("spokenCode", it.spokenCode) }
    }
    @PluginMethod fun joinByQr(call: PluginCall) = guarded(call) {
        reply(call, NodeHost.call { n -> n.joinByQr(call.getString("uri") ?: "", call.getString("myName") ?: "").also { if (it is Result.Ok) NodeHost.saveActive() } }) { true }
    }
    @PluginMethod fun joinByCode(call: PluginCall) = guarded(call) {
        reply(call, NodeHost.call { n -> n.joinByCode(call.getString("code") ?: "", call.getString("groupName") ?: "", call.getString("myName") ?: "")
            .also { if (it is Result.Ok) NodeHost.saveActive() } }) { true }
    }
    /** Leave = forget: off the air AND off the shelf (key and record deleted from the disk). */
    @PluginMethod fun leave(call: PluginCall) = guarded(call) {
        NodeHost.call { n -> n.record()?.let { NodeHost.shelf?.forget(it.id) }; n.leave() }; call.resolve(JSObject().put("ok", true))
    }
    @PluginMethod fun pause(call: PluginCall) = guarded(call) {
        reply(call, NodeHost.call { n -> n.pause(call.getBoolean("on") ?: true).also { if (it is Result.Ok) NodeHost.saveActive() } }) { true }
    }

    // ---- My groups (saved groups; only one on the air at a time)

    /** What the startup screen needs to route: first run → Welcome, active → Group home, saved → My groups. */
    @PluginMethod fun bootState(call: PluginCall) = guarded(call) {
        call.resolve(NodeHost.call { n ->
            val s = NodeHost.shelf
            val list = s?.list().orEmpty()
            JSObject().put("ok", true).put("value", JSObject()
                .put("firstRun", s != null && s.loadedCleanly && list.isEmpty() && n.group() == null && !s.everSaved)
                .put("hasActive", n.group() != null)
                .put("savedCount", list.size)
                .put("shelfOk", s?.loadedCleanly ?: false))
        })
    }

    @PluginMethod fun groupsList(call: PluginCall) = guarded(call) {
        call.resolve(NodeHost.call { n ->
            val activeId = n.record()?.id
            val arr = JSArray()
            NodeHost.shelf?.list().orEmpty().forEach { r ->
                arr.put(JSObject().put("id", r.id).put("name", r.name).put("template", Templates.byId(r.templateId).key)
                    .put("templateKnown", r.templateKnown).put("expiresAt", r.expiresAtMs).put("lastOpenedAt", r.lastOpenedAt)
                    .put("myName", r.myName).put("leaderIdx", r.leaderIdx).put("iAmLeader", r.myIdx == r.leaderIdx)
                    .put("paused", r.paused).put("active", r.id == activeId))
            }
            JSObject().put("ok", true).put("value", arr)
        })
    }

    /** Put a saved group on the air. The group on the air now is saved and taken off first (it stays on the shelf). */
    @PluginMethod fun groupsOpen(call: PluginCall) = guarded(call) {
        val id = call.getString("id") ?: ""
        reply(call, NodeHost.call { n ->
            val s = NodeHost.shelf ?: return@call Result.Refused("NOT_READY")
            val rec = s.get(id) ?: return@call Result.Refused("NO_SUCH_GROUP")
            if (n.record()?.id == id) return@call Result.Ok(n.group()!!)
            n.record()?.let { s.put(it, activate = false) }
            n.leave()
            n.restore(rec).also { if (it is Result.Ok) NodeHost.saveActive() }
        }) { true }
    }

    /** Take the group off the air but keep it on the shelf (before Create/Join of another group). */
    @PluginMethod fun groupsClose(call: PluginCall) = guarded(call) {
        NodeHost.call { n -> n.record()?.let { NodeHost.shelf?.put(it, activate = false) }; NodeHost.shelf?.deactivate(); n.leave() }
        call.resolve(JSObject().put("ok", true))
    }

    /** Forget a saved group that is not on the air (the one on the air is forgotten with leave). */
    @PluginMethod fun groupsForget(call: PluginCall) = guarded(call) {
        val id = call.getString("id") ?: ""
        reply(call, NodeHost.call { n ->
            if (n.record()?.id == id) Result.Refused("ACTIVE_USE_LEAVE") else { NodeHost.shelf?.forget(id); Result.Ok(true) }
        })
    }

    /**
     * Sideloaded apps get no home-screen icon. This ASKS Android to show its own "Add to Home screen?" dialog;
     * nothing is added without the user's tap. { supported: false } when the launcher cannot pin (hide the offer).
     * { checkOnly: true } only answers "supported", so the UI can hide the offer before anyone taps it.
     */
    @PluginMethod fun pinShortcut(call: PluginCall) = guarded(call) {
        val ctx = context
        if (!androidx.core.content.pm.ShortcutManagerCompat.isRequestPinShortcutSupported(ctx)) {
            call.resolve(JSObject().put("ok", true).put("value", JSObject().put("supported", false).put("asked", false))); return@guarded
        }
        if (call.getBoolean("checkOnly") == true) {
            call.resolve(JSObject().put("ok", true).put("value", JSObject().put("supported", true).put("asked", false))); return@guarded
        }
        val launch = Intent(ctx, pk.lostlink.app.MainActivity::class.java).setAction(Intent.ACTION_MAIN)
        val info = androidx.core.content.pm.ShortcutInfoCompat.Builder(ctx, "lostlink-home")
            .setShortLabel("LOSTLINK")
            .setIcon(androidx.core.graphics.drawable.IconCompat.createWithResource(ctx, pk.lostlink.app.R.mipmap.ic_launcher))
            .setIntent(launch)
            .build()
        val asked = androidx.core.content.pm.ShortcutManagerCompat.requestPinShortcut(ctx, info, null)
        call.resolve(JSObject().put("ok", true).put("value", JSObject().put("supported", true).put("asked", asked)))
    }

    // ---- events

    @PluginMethod fun raiseSos(call: PluginCall) = guarded(call) { reply(call, NodeHost.call { it.raiseSos() }) }
    @PluginMethod fun cancelSos(call: PluginCall) = guarded(call) { reply(call, NodeHost.call { it.cancelSos() }) }
    @PluginMethod fun sendAction(call: PluginCall) = guarded(call) {
        val lat = call.getInt("latE7"); val lon = call.getInt("lonE7")
        val point = if (lat != null && lon != null) Fix(lat, lon, Fix.ACCURACY_UNKNOWN) else null
        reply(call, NodeHost.call { it.sendAction(call.getInt("actionId") ?: -1, call.getInt("param") ?: 0, point) })
    }
    @PluginMethod fun ack(call: PluginCall) = guarded(call) {
        reply(call, NodeHost.call { it.ack(call.getInt("origin") ?: -1, call.getInt("eventSeq") ?: -1, call.getInt("answer") ?: LostLinkNode.ANSWER_HERE) })
    }
    @PluginMethod fun ring(call: PluginCall) = guarded(call) { reply(call, NodeHost.call { it.ring(call.getInt("target") ?: -1) }) }
    @PluginMethod fun startRollcall(call: PluginCall) = guarded(call) { reply(call, NodeHost.call { it.startRollcall() }) }
    @PluginMethod fun rollcall(call: PluginCall) = guarded(call) {
        reply(call, NodeHost.call { it.rollcall(call.getInt("eventSeq") ?: -1) }) { m ->
            JSObject().also { o -> m.forEach { (idx, ans) -> o.put(idx.toString(), ans.name) } }
        }
    }

    // ---- views

    @PluginMethod fun state(call: PluginCall) = guarded(call) { call.resolve(NodeHost.call { snapshot(it) }) }

    /** A member's history (sightings log, newest first). */
    @PluginMethod fun trail(call: PluginCall) = guarded(call) {
        val pts = NodeHost.call { it.trail(call.getInt("idx") ?: -1) }
        call.resolve(JSObject().put("ok", true).put("value", JSArray().also { arr -> pts.forEach { p ->
            arr.put(JSObject().put("rxAt", p.rxAt).put("latE7", p.fix?.latE7).put("lonE7", p.fix?.lonE7).put("accuracyM", p.fix?.accuracyM)
                .put("hops", p.hops).put("links", p.hops + 1).put("viaIdx", p.viaIdx).put("viaName", p.viaName).put("paused", p.paused)
                .put("distanceM", p.distanceM).put("bearingDeg", p.bearingDeg))
        } }))
    }

    /** Templates are data in :core (Templates.kt); the UI only adds icons and labels keyed by action key. */
    @PluginMethod fun templates(call: PluginCall) = guarded(call) {
        call.resolve(JSObject().put("templates", JSArray().also { arr -> Templates.ALL.forEach { t ->
            arr.put(JSObject().put("id", t.id).put("key", t.key).put("separationMin", t.separationMin).put("radiusM", t.radiusM)
                .put("actions", JSArray().also { a -> t.actions.forEach { x ->
                    a.put(JSObject().put("id", x.id).put("key", x.key).put("kind", x.kind.name).put("priority", x.priority.name)) } }))
        } }))
    }

    /** OEM battery savers (Infinix / Tecno / Xiaomi) kill the service: open the system list so the user can exempt us. */
    @PluginMethod fun openBatterySettings(call: PluginCall) = guarded(call) {
        activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
        call.resolve(JSObject().put("ok", true))
    }

    /** Share our own APK (Quick Share / Bluetooth) so someone with no internet can install it. */
    @PluginMethod fun shareApp(call: PluginCall) = guarded(call) {
        val src = File(context.applicationInfo.sourceDir)
        val out = File(context.cacheDir, "lostlink.apk")
        src.copyTo(out, overwrite = true)
        val uri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", out)
        val send = Intent(Intent.ACTION_SEND).setType("application/vnd.android.package-archive")
            .putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.startActivity(Intent.createChooser(send, "LOSTLINK"))
        call.resolve(JSObject().put("ok", true).put("value", out.length()))
    }

    private fun snapshot(n: LostLinkNode): JSObject {
        val o = JSObject().put("serviceRunning", LostLinkService.running)
        // Live proof strip (R2): every value from Android or the node's logs — airplane, network, bytes, radio, last packet.
        runCatching {
            o.put("proof", JSObject.fromJSONObject(LiveProof.radioJson(context))
                .put("lastPacketAtMs", LiveProof.lastByOrigin.values.maxOfOrNull { it.atMs }))
        }
        val g = n.group() ?: return o.put("group", null)
        o.put("group", JSObject().put("name", g.name).put("template", g.template.key).put("templateKnown", g.templateKnown)
            .put("expiresAtMs", g.expiresAtMs).put("myIdx", g.myIdx).put("leaderIdx", g.leaderIdx).put("paused", g.paused)
            .put("sosActive", n.sosActive()).put("myName", g.myName))
        n.me()?.let { p -> o.put("me", JSObject().put("latE7", p.fix.latE7).put("lonE7", p.fix.lonE7).put("accuracyM", p.fix.accuracyM).put("atMs", p.atMs)) }
        n.invite()?.let { o.put("invite", JSObject().put("qr", it.qr).put("spokenCode", it.spokenCode)) }
        o.put("roster", JSArray().also { arr -> n.roster().forEach { m ->
            arr.put(JSObject().put("idx", m.idx).put("name", m.name).put("status", m.status.name)
                .put("latE7", m.lastFix?.latE7).put("lonE7", m.lastFix?.lonE7).put("accuracyM", m.lastFix?.accuracyM)
                .put("fixAgeMin", m.fixAgeMin).put("battery", m.battery0to15).put("hops", m.hops).put("links", m.links)
                .put("viaIdx", m.viaIdx).put("viaName", m.viaName).put("lastNewSeqAt", m.lastNewSeqAt)
                .put("distanceM", m.distanceM).put("bearingDeg", m.bearingDeg).put("sos", m.sos).put("leader", m.isLeader)
                // RSSI of this member's own radio, only when they were heard directly as a relayer in the last 30 s (LiveProof).
                .put("rssi", LiveProof.linkByRelayer[m.idx]?.takeIf { System.currentTimeMillis() - it.atMs < 30_000 }?.rssi))
        } })
        o.put("events", JSArray().also { arr -> n.events().forEach { e ->
            arr.put(JSObject().put("type", e.type.name).put("origin", e.origin).put("eventSeq", e.eventSeq).put("actionId", e.actionId)
                .put("param", e.param).put("latE7", e.point?.latE7).put("lonE7", e.point?.lonE7).put("rxAt", e.rxAt)
                .put("hops", e.hops).put("links", e.hops + 1).put("viaIdx", e.viaIdx).put("cancelled", e.cancelled)
                .put("target", e.target).put("distanceM", e.distanceM).put("bearingDeg", e.bearingDeg)
                .put("receipts", JSObject().also { r -> e.receipts.forEach { (k, v) -> r.put(k.toString(), v) } }))
        } })
        o.put("alerts", JSArray().also { arr -> n.alerts().takeLast(50).forEach { arr.put(alertJson(it)) } })
        return o
    }

    private fun alertJson(a: Alert): JSObject {
        val o = JSObject().put("kind", a.javaClass.simpleName).put("atMs", a.atMs)
        when (a) {
            is Alert.OutOfRange -> o.put("idx", a.idx).put("latE7", a.lastFix?.latE7).put("lonE7", a.lastFix?.lonE7).put("viaIdx", a.viaIdx).put("lastHeardAt", a.lastHeardAt)
            is Alert.SosIn -> o.put("origin", a.origin).put("eventSeq", a.eventSeq).put("latE7", a.point?.latE7).put("lonE7", a.point?.lonE7)
            is Alert.SosCancelled -> o.put("origin", a.origin).put("eventSeq", a.eventSeq)
            is Alert.FarFromGroup -> o.put("idx", a.idx).put("distanceM", a.distanceM)
            is Alert.ActionIn -> o.put("origin", a.origin).put("eventSeq", a.eventSeq).put("actionId", a.actionId).put("param", a.param).put("priority", a.priority.name)
            is Alert.IndexChanged -> o.put("from", a.from).put("to", a.to)
            is Alert.RingIn -> o.put("origin", a.origin).put("eventSeq", a.eventSeq)
            is Alert.RollcallIn -> o.put("origin", a.origin).put("eventSeq", a.eventSeq)
        }
        return o
    }
}
