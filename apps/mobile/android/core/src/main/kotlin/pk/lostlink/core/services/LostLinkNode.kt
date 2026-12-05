package pk.lostlink.core.services

import pk.lostlink.core.domain.Accept
import pk.lostlink.core.domain.ActionKind
import pk.lostlink.core.domain.Crypto
import pk.lostlink.core.domain.EventProjection
import pk.lostlink.core.domain.EventRecord
import pk.lostlink.core.domain.EventState
import pk.lostlink.core.domain.Fix
import pk.lostlink.core.domain.Geo
import pk.lostlink.core.domain.GroupKeys
import pk.lostlink.core.domain.GroupRecord
import pk.lostlink.core.domain.JoinQr
import pk.lostlink.core.domain.OpenResult
import pk.lostlink.core.domain.Packet
import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Payloads
import pk.lostlink.core.domain.Priority
import pk.lostlink.core.domain.RosterProjection
import pk.lostlink.core.domain.Sealer
import pk.lostlink.core.domain.Sighting
import pk.lostlink.core.domain.SpokenCode
import pk.lostlink.core.domain.StateCopy
import pk.lostlink.core.domain.Template
import pk.lostlink.core.domain.Templates
import java.util.Random

/** Refusals are values, not exceptions (D1 contract: Result{code}). */
sealed interface Result<out T> {
    data class Ok<T>(val value: T) : Result<T>
    data class Refused(val code: String) : Result<Nothing>
}

/** A position and when the phone got it. Supplied by the Positioner port (GnssPositioner on Android). */
data class Position(val fix: Fix, val atMs: Long)

enum class Outcome { NO_GROUP, NOT_OUR_GROUP, BAD_MAC, MALFORMED, ECHO, NEW, BETTER_PATH, DUPLICATE, STALE }

/** [Outcome] plus what the opened packet said (null fields when it did not open). For the live-proof panel. */
data class Heard(val outcome: Outcome, val type: PacketType? = null, val origin: Int? = null, val seq: Int? = null,
                 val hop: Int? = null, val relayer: Int? = null)
enum class Status { OK, STALE, LOST, PAUSED }
enum class RollcallAnswer { HERE, DELIVERED, NOT_REACHED }

data class Invite(val qr: String, val spokenCode: String?)
data class GroupView(val name: String, val template: Template, val templateKnown: Boolean, val expiresAtMs: Long,
                     val myIdx: Int, val leaderIdx: Int, val paused: Boolean, val myName: String)

data class MemberView(
    val idx: Int, val name: String?, val status: Status, val lastFix: Fix?, val fixAgeMin: Int, val battery0to15: Int,
    /** Relay hops before the last link: 0 = heard directly. The UI shows [links] = hops + 1. */
    val hops: Int, val viaIdx: Int?, val viaName: String?, val lastNewSeqAt: Long,
    val distanceM: Double?, val bearingDeg: Double?, val sos: Boolean, val isLeader: Boolean,
) { val links: Int get() = hops + 1 }

sealed interface Alert {
    val atMs: Long
    data class OutOfRange(val idx: Int, val lastFix: Fix?, val viaIdx: Int?, val lastHeardAt: Long, override val atMs: Long) : Alert
    data class SosIn(val origin: Int, val eventSeq: Int, val point: Fix?, override val atMs: Long) : Alert
    data class SosCancelled(val origin: Int, val eventSeq: Int, override val atMs: Long) : Alert
    data class FarFromGroup(val idx: Int, val distanceM: Double, override val atMs: Long) : Alert
    data class ActionIn(val origin: Int, val eventSeq: Int, val actionId: Int, val param: Int, val priority: Priority, override val atMs: Long) : Alert
    data class IndexChanged(val from: Int, val to: Int, override val atMs: Long) : Alert
    /** Someone rang THIS phone over the mesh (the offline substitute for a call). */
    data class RingIn(val origin: Int, val eventSeq: Int, override val atMs: Long) : Alert
    /** A roll call / headcount reached this phone: the UI asks "I am here". */
    data class RollcallIn(val origin: Int, val eventSeq: Int, override val atMs: Long) : Alert
}

/** One beacon of a member as it arrived (from the append-only sightings log) — the person's history and trail. */
data class TrailPoint(val rxAt: Long, val fix: Fix?, val hops: Int, val viaIdx: Int?, val viaName: String?,
                      val paused: Boolean, val distanceM: Double?, val bearingDeg: Double?)

data class EventView(val type: PacketType, val origin: Int, val eventSeq: Int, val actionId: Int, val param: Int,
                     val point: Fix?, val rxAt: Long, val hops: Int, val viaIdx: Int?, val cancelled: Boolean,
                     /** acker → answer (0 delivered, 1 here, 2 coming). */
                     val receipts: Map<Int, Int>,
                     /** RING: the member being rung (0xFF = nobody in particular). */
                     val target: Int,
                     /** From my current fix to the event's point (null if either is unknown). */
                     val distanceM: Double?, val bearingDeg: Double?)

/**
 * L3 SERVICES — the one door the Capacitor plugin and the journey tests both use (D1').
 * No android.*, no I/O: time, position, battery and randomness come in through the constructor (ports).
 *
 * State = group context + two append-only logs (sightings, events). Roster and events views are projections.
 * Scheduling ([tick]) and alert de-duplication are transient (rebuilt harmlessly after a restart).
 */
class LostLinkNode(
    private val clock: () -> Long,
    private val position: () -> Position?,
    private val batteryPct: () -> Int,
    private val rng: Random,
) {
    companion object {
        const val TTL = 5
        const val ANSWER_DELIVERED = 0
        const val ANSWER_HERE = 1
        const val ANSWER_COMING = 2
        const val GROUP_LIFETIME_MS = 24 * 60 * 60 * 1000L
        const val OK_WINDOW_MS = 60_000L
        const val EVENT_LIFETIME_MS = 60 * 60 * 1000L
        /** Non-SOS events get priority slots for this long, then join the plain round-robin. */
        const val EVENT_BOOST_MS = 2 * 60 * 1000L
        /** Others' state is relayed while we keep hearing it (new or repeated copies) within this window. */
        const val RELAY_STATE_WINDOW_MS = 10 * 60 * 1000L
    }

    private class Group(
        val name: String, val keys: GroupKeys, var template: Template, var templateKnown: Boolean,
        var expiresAtMs: Long, var myIdx: Int, var leaderIdx: Int, val myName: String,
        val spokenCode: String?, val canInvite: Boolean,
    )

    private var g: Group? = null
    private var paused = false
    private var beaconSeq = 0
    private var eventSeq = 0
    private var mySos: Int? = null          // eventSeq of my active SOS

    // Append-only logs (the Store port in production; MemStore here).
    private val sightingLog = ArrayList<Sighting>()
    private val eventLog = ArrayList<EventRecord>()
    private val alertLog = ArrayList<Alert>()
    // Projections of the logs.
    private val state = LinkedHashMap<Int, StateCopy>()
    private var events = EventState()

    // Transient: scheduler + alert de-dup.
    private var tickNo = 0L
    private val lastSent = HashMap<String, Long>()
    private val outAlerted = HashSet<Int>()
    private val farAlerted = HashSet<Int>()

    // ---------------------------------------------------------------- group lifecycle (J1–J3, J11, J12)

    /**
     * Create a group. Default: random 128-bit secret, join by QR only.
     * [spokenJoin] = true: the secret is derived from a fresh spoken code + group name (≈27.6 bits, disclosed),
     * so the same group can also be joined by voice.
     */
    fun createGroup(name: String, template: Template, myName: String, spokenJoin: Boolean = false): Result<Invite> {
        if (g != null) return Result.Refused("ALREADY_IN_GROUP")
        if (name.isBlank()) return Result.Refused("BAD_NAME")
        val code = if (spokenJoin) SpokenCode.generate(rng) else null
        val keys = if (code != null) GroupKeys.fromSecret(Crypto.secretFromCode(code, name)) else GroupKeys.random(rng)
        val now = clock()
        g = Group(name.trim(), keys, template, true, now + GROUP_LIFETIME_MS, myIdx = 0, leaderIdx = 0, myName = myName,
            spokenCode = code, canInvite = true)
        resetCounters()
        return Result.Ok(invite()!!)
    }

    fun joinByQr(uri: String, myName: String): Result<GroupView> {
        if (g != null) return Result.Refused("ALREADY_IN_GROUP")
        val qr = JoinQr.decode(uri) ?: return Result.Refused("BAD_QR")
        val expires = qr.expiresAtEpochMin * 60_000
        if (expires <= clock()) return Result.Refused("EXPIRED")
        g = Group(qr.groupName, GroupKeys.fromSecret(qr.secret), Templates.byId(qr.templateId), true, expires,
            myIdx = 1 + rng.nextInt(254), leaderIdx = 0, myName = myName, spokenCode = null, canInvite = true)
        resetCounters()
        return Result.Ok(group()!!)
    }

    /** Template, expiry and leader are learnt from the leader's INFO packet; until then [GroupView.templateKnown] = false. */
    fun joinByCode(code: String, groupName: String, myName: String): Result<GroupView> {
        if (g != null) return Result.Refused("ALREADY_IN_GROUP")
        val norm = SpokenCode.normalize(code) ?: return Result.Refused("BAD_CODE")
        if (groupName.isBlank()) return Result.Refused("BAD_NAME")
        g = Group(groupName.trim(), GroupKeys.fromSecret(Crypto.secretFromCode(norm, groupName)), Templates.TRIP, false,
            clock() + GROUP_LIFETIME_MS, myIdx = 1 + rng.nextInt(254), leaderIdx = 0, myName = myName,
            spokenCode = norm, canInvite = true)
        resetCounters()
        return Result.Ok(group()!!)
    }

    fun invite(): Invite? = g?.let {
        Invite(JoinQr(it.name, it.keys.secret, it.template.id, it.expiresAtMs / 60_000).encode(), it.spokenCode)
    }

    // ---------------------------------------------------------------- saved groups (Gate 4.2, "My groups")

    /** The current group as a shelf record (secret included: the shelf adapter seals it), or null when in no group. */
    fun record(): GroupRecord? = g?.let {
        GroupRecord(GroupRecord.idFor(it.keys.secret), it.name, it.keys.secret.copyOf(), it.template.id, it.templateKnown,
            it.expiresAtMs, it.myIdx, it.leaderIdx, it.myName, it.spokenCode, it.canInvite, paused,
            beaconSeq, eventSeq, mySos, lastOpenedAt = 0)
    }

    /**
     * Put a saved group back on the air after a restart or a switch. Counters jump ahead by [GroupRecord.SEQ_RESUME_GAP]
     * so the others take our packets as new (freshness is seq-based). Logs start empty: the roster refills from
     * beacons within seconds, and nothing heard before is shown as if it were live.
     */
    fun restore(rec: GroupRecord): Result<GroupView> {
        if (g != null) return Result.Refused("ALREADY_IN_GROUP")
        if (rec.expiresAtMs <= clock()) return Result.Refused("EXPIRED")
        g = Group(rec.name, GroupKeys.fromSecret(rec.secret), Templates.byId(rec.templateId), rec.templateKnown, rec.expiresAtMs,
            rec.myIdx, rec.leaderIdx, rec.myName, rec.spokenCode, rec.canInvite)
        tickNo = 0; lastSent.clear()
        beaconSeq = (rec.beaconSeq + GroupRecord.SEQ_RESUME_GAP) and 0xFFFF
        eventSeq = (rec.eventSeq + GroupRecord.SEQ_RESUME_GAP) and 0xFFFF
        paused = rec.paused; mySos = rec.mySos
        return Result.Ok(group()!!)
    }

    fun group(): GroupView? = g?.let { GroupView(it.name, it.template, it.templateKnown, it.expiresAtMs, it.myIdx, it.leaderIdx, paused, it.myName) }

    /** My own position as the Positioner reports it (shown on my screen; while paused it is NOT sent). */
    fun me(): Position? = if (g == null) null else position()

    /** Wipe keys, logs and projections. Afterwards every packet of the old group stops at LOCK 1 (no keys). */
    fun leave() {
        g = null; paused = false; mySos = null
        sightingLog.clear(); eventLog.clear(); alertLog.clear(); state.clear(); events = EventState()
        lastSent.clear(); outAlerted.clear(); farAlerted.clear(); deafSpans.clear()
    }

    private fun resetCounters() {
        beaconSeq = rng.nextInt(0x10000); eventSeq = rng.nextInt(0x10000)
        tickNo = 0; lastSent.clear()
    }

    // ---------------------------------------------------------------- sharing

    fun pause(on: Boolean): Result<Unit> { g ?: return Result.Refused("NO_GROUP"); paused = on; return Result.Ok(Unit) }

    // ---------------------------------------------------------------- my own radio (field test R8)

    private var deafSince: Long? = null
    private val deafSpans = ArrayList<LongArray>()   // [from, to) spans when THIS phone could not hear

    /**
     * The radio adapter says whether THIS phone can hear right now (Bluetooth on and a scan running).
     * Silence caused by our own deafness is not the others' separation (R8): while deaf no OutOfRange is raised,
     * and deaf time never counts toward anyone's silence window, also after hearing resumes.
     */
    fun setListening(on: Boolean) {
        val now = clock()
        val since = deafSince
        if (!on && since == null) deafSince = now
        else if (on && since != null) {
            deafSpans += longArrayOf(since, now); deafSince = null
            while (deafSpans.size > 64) deafSpans.removeAt(0)
        }
    }

    fun listening(): Boolean = deafSince == null

    /** How long [since]..[now] was spent able to hear: wall time minus every deaf span inside it. */
    private fun silenceMs(since: Long, now: Long): Long {
        fun overlap(a: Long, b: Long) = (minOf(b, now) - maxOf(a, since)).coerceAtLeast(0)
        var deaf = deafSpans.sumOf { overlap(it[0], it[1]) }
        deafSince?.let { deaf += overlap(it, now) }
        return (now - since - deaf).coerceAtLeast(0)
    }

    // ---------------------------------------------------------------- events (J8–J10)

    fun raiseSos(): Result<Int> {
        g ?: return Result.Refused("NO_GROUP")
        mySos?.let { return Result.Ok(it) }
        val seq = emitEvent(PacketType.SOS, Payloads.event(myFix(), Templates.SOS.id, 0))
        mySos = seq
        return Result.Ok(seq)
    }

    fun cancelSos(): Result<Int> {
        g ?: return Result.Refused("NO_GROUP")
        val sos = mySos ?: return Result.Refused("NO_SOS")
        mySos = null
        return Result.Ok(emitEvent(PacketType.CANCEL, Payloads.event(null, Templates.SOS.id, sos)))
    }

    fun sendAction(actionId: Int, param: Int = 0, point: Fix? = null): Result<Int> {
        val grp = g ?: return Result.Refused("NO_GROUP")
        val action = grp.template.action(actionId) ?: return Result.Refused("UNKNOWN_ACTION")
        return when (action.kind) {
            ActionKind.SOS -> raiseSos()
            ActionKind.ROLLCALL -> startRollcall()
            else -> Result.Ok(emitEvent(PacketType.ACTION, Payloads.event(point ?: myFix(), actionId, param)))
        }
    }

    /** answer: 1 = here, 2 = coming (0 = delivered is sent automatically). */
    fun ack(origin: Int, eventSeq: Int, answer: Int): Result<Int> {
        g ?: return Result.Refused("NO_GROUP")
        if (!events.byId.containsKey(EventProjection.id(origin, eventSeq))) return Result.Refused("UNKNOWN_EVENT")
        return Result.Ok(emitEvent(PacketType.ACK, Payloads.ack(origin, eventSeq, answer)))
    }

    /** Ring one member's phone over the mesh. Receipts: relays and the target say "delivered" (0); the target's "I heard it" = 1. */
    fun ring(target: Int): Result<Int> {
        g ?: return Result.Refused("NO_GROUP")
        if (target !in members()) return Result.Refused("UNKNOWN_MEMBER")
        return Result.Ok(emitEvent(PacketType.RING, Payloads.event(myFix(), 0, 0, target)))
    }

    fun startRollcall(): Result<Int> {
        g ?: return Result.Refused("NO_GROUP")
        return Result.Ok(emitEvent(PacketType.ROLLCALL, Payloads.event(null, Templates.HEADCOUNT.id, 0)))
    }

    /** Every member in my roster: HERE (answered), DELIVERED (auto-receipt only), NOT_REACHED (no receipt). */
    fun rollcall(eventSeq: Int): Result<Map<Int, RollcallAnswer>> {
        val grp = g ?: return Result.Refused("NO_GROUP")
        val id = EventProjection.id(grp.myIdx, eventSeq)
        if (!events.byId.containsKey(id)) return Result.Refused("UNKNOWN_EVENT")
        val r = events.receipts[id] ?: emptyMap()
        return Result.Ok(members().associateWith { m ->
            when (r[m]) { null -> RollcallAnswer.NOT_REACHED; ANSWER_DELIVERED -> RollcallAnswer.DELIVERED; else -> RollcallAnswer.HERE }
        })
    }

    private fun emitEvent(type: PacketType, payload: ByteArray): Int {
        val grp = g!!
        eventSeq = (eventSeq + 1) and 0xFFFF
        val rec = EventRecord(type, grp.myIdx, eventSeq, payload, hop = 0, relayer = grp.myIdx, rxAt = clock())
        eventLog += rec
        EventProjection.apply(events, rec)
        return eventSeq
    }

    // ---------------------------------------------------------------- radio in (LOCK 1, LOCK 2, freshness)

    fun onHeard(bytes: ByteArray): Outcome = hear(bytes).outcome

    /** Same as [onHeard], and says which packet it was (origin, seq, hop, relayer) once it opened. */
    fun hear(bytes: ByteArray): Heard {
        val grp = g ?: return Heard(Outcome.NO_GROUP)
        val now = clock()
        val p = when (val r = Sealer.open(grp.keys, bytes, now)) {
            OpenResult.NotOurGroup -> return Heard(Outcome.NOT_OUR_GROUP)
            OpenResult.BadMac -> return Heard(Outcome.BAD_MAC)
            OpenResult.Malformed -> return Heard(Outcome.MALFORMED)
            is OpenResult.Ok -> r.packet
        }
        fun heard(o: Outcome) = Heard(o, p.type, p.origin, p.seq, p.hop, p.relayer)
        if (p.origin == grp.myIdx) {
            if (isIndexCollision(p)) repickIndex(now) else return heard(Outcome.ECHO)
        }
        return heard(if (p.type.isEvent) heardEvent(p, now) else heardState(p, now))
    }

    /** Someone else uses my index: a direct beacon (my own copies come back only relayed), a newer seq, or another name. */
    private fun isIndexCollision(p: Packet): Boolean = when (p.type) {
        PacketType.BEACON -> p.hop == 0 || pk.lostlink.core.domain.Freshness.newer(p.seq, beaconSeq)
        PacketType.NAME -> Payloads.readName(p.payload) != Payloads.readName(Payloads.name(g!!.myName))
        else -> false
    }

    private fun repickIndex(now: Long) {
        val grp = g!!
        val taken = members().toSet() + grp.myIdx
        val old = grp.myIdx
        grp.myIdx = (1..254).filter { it !in taken }.let { it[rng.nextInt(it.size)] }
        alertLog += Alert.IndexChanged(old, grp.myIdx, now)
    }

    private fun heardState(p: Packet, now: Long): Outcome {
        val s = Sighting(p.type, p.origin, p.seq, p.payload, p.hop, p.relayer, now)
        val verdict = RosterProjection.judge(state, s)
        if (verdict == Accept.NEW || verdict == Accept.BETTER_PATH) sightingLog += s
        RosterProjection.apply(state, s)
        if (p.type == PacketType.INFO && verdict == Accept.NEW) {
            val info = Payloads.readInfo(p.payload)
            if (info.leader == p.origin) g!!.apply {
                template = Templates.byId(info.templateId); templateKnown = true
                expiresAtMs = info.expiresAtEpochMin * 60_000; leaderIdx = info.leader
            }
        }
        return when (verdict) { Accept.NEW -> Outcome.NEW; Accept.BETTER_PATH -> Outcome.BETTER_PATH
            Accept.DUPLICATE -> Outcome.DUPLICATE; Accept.STALE -> Outcome.STALE }
    }

    private fun heardEvent(p: Packet, now: Long): Outcome {
        val rec = EventRecord(p.type, p.origin, p.seq, p.payload, p.hop, p.relayer, now)
        if (!EventProjection.apply(events, rec)) return Outcome.DUPLICATE
        eventLog += rec
        val grp = g!!
        when (p.type) {
            PacketType.SOS -> alertLog += Alert.SosIn(p.origin, p.seq, Payloads.readEvent(p.payload).point, now)
            PacketType.CANCEL -> alertLog += Alert.SosCancelled(p.origin, Payloads.readEvent(p.payload).param, now)
            PacketType.RING -> if (Payloads.readEvent(p.payload).target == grp.myIdx) alertLog += Alert.RingIn(p.origin, p.seq, now)
            PacketType.ROLLCALL -> alertLog += Alert.RollcallIn(p.origin, p.seq, now)
            PacketType.ACTION -> {
                val ev = Payloads.readEvent(p.payload)
                val pr = grp.template.action(ev.actionId)?.priority ?: Priority.INFO
                alertLog += Alert.ActionIn(p.origin, p.seq, ev.actionId, ev.param, pr, now)
            }
            else -> Unit
        }
        // Receipt: "no 'sent' without evidence" — every phone that gets a reply-worthy event says so.
        if (priorityOf(rec) != Priority.INFO && p.type != PacketType.CANCEL) emitEvent(PacketType.ACK, Payloads.ack(p.origin, p.seq, ANSWER_DELIVERED))
        return Outcome.NEW
    }

    // ---------------------------------------------------------------- radio out (RelayTick)

    private data class Candidate(val key: String, val cls: Int, val last: Long, val build: () -> Packet)

    /**
     * Next advertisement, or null. Classes (lower first; inside a class the least recently sent wins):
     *  0 urgent events not sent in the last 2 ticks (SOS stays urgent until cancelled; others for [EVENT_BOOST_MS])
     *  1 my beacon if not sent in the last 3 ticks
     *  2 other boosted events not sent in the last 4 ticks
     *  3 everything else round-robin: my beacon, my NAME/INFO, others' state + live events with hop < TTL
     */
    fun tick(): ByteArray? {
        val grp = g ?: return null
        val now = clock()
        if (now >= grp.expiresAtMs) { leave(); return null }
        tickNo++
        detect(now)

        val c = ArrayList<Candidate>()
        fun since(k: String) = tickNo - (lastSent[k] ?: Long.MIN_VALUE / 2)
        fun last(k: String) = lastSent[k] ?: Long.MIN_VALUE / 2

        c += Candidate("B", if (since("B") >= 3) 1 else 3, last("B")) {
            beaconSeq = (beaconSeq + 1) and 0xFFFF
            val pos = if (paused) null else position()
            val flags = (if (paused) Payloads.FLAG_PAUSED else 0) or (if (mySos != null) Payloads.FLAG_SOS else 0)
            val age = pos?.let { ((now - it.atMs) / 60_000).toInt() } ?: 0
            Packet(PacketType.BEACON, grp.myIdx, beaconSeq, Payloads.beacon(pos?.fix, age, batteryPct() * 15 / 100, flags))
        }
        c += Candidate("N", 3, last("N")) { Packet(PacketType.NAME, grp.myIdx, 1, Payloads.name(grp.myName)) }
        if (grp.leaderIdx == grp.myIdx && grp.templateKnown)
            c += Candidate("I", 3, last("I")) { Packet(PacketType.INFO, grp.myIdx, 1, Payloads.info(grp.template.id, grp.expiresAtMs / 60_000, grp.myIdx)) }

        for ((k, copy) in state) {
            val s = copy.sighting
            if (s.origin == grp.myIdx || s.hop >= TTL || now - copy.lastRxAt > RELAY_STATE_WINDOW_MS) continue
            val key = "S$k"
            c += Candidate(key, 3, last(key)) { Packet(s.type, s.origin, s.seq, s.payload).copy(hop = s.hop + 1, relayer = grp.myIdx) }
        }
        for (e in events.byId.values) {
            if (e.hop >= TTL || now - e.rxAt > EVENT_LIFETIME_MS || e.id in events.cancelled) continue
            val key = "E${e.id}"
            val pr = priorityOf(e)
            val boosted = (e.type == PacketType.SOS) || now - e.rxAt <= EVENT_BOOST_MS
            val cls = when {
                boosted && pr == Priority.URGENT && since(key) > 2 -> 0
                boosted && pr != Priority.URGENT && since(key) > 4 -> 2
                else -> 3
            }
            val mine = e.origin == grp.myIdx
            c += Candidate(key, cls, last(key)) {
                Packet(e.type, e.origin, e.eventSeq, e.payload, hop = if (mine) 0 else e.hop + 1, relayer = grp.myIdx)
            }
        }
        val pick = c.minWith(compareBy<Candidate>({ it.cls }, { it.last }, { it.key }))
        lastSent[pick.key] = tickNo
        return Sealer.seal(grp.keys, pick.build(), now)
    }

    private fun priorityOf(e: EventRecord): Priority = when (e.type) {
        PacketType.SOS, PacketType.CANCEL -> Priority.URGENT
        PacketType.ROLLCALL, PacketType.RING -> Priority.NEEDS_REPLY
        PacketType.ACTION -> g?.template?.action(Payloads.readEvent(e.payload).actionId)?.priority ?: Priority.INFO
        else -> Priority.INFO
    }

    // ---------------------------------------------------------------- separation (J6, J7)

    private fun detect(now: Long) {
        val grp = g ?: return
        val me = myFix()
        for (m in roster()) {
            if (m.status == Status.LOST) {
                // R8: never blame others while WE cannot hear
                if (deafSince == null && outAlerted.add(m.idx)) alertLog += Alert.OutOfRange(m.idx, m.lastFix, m.viaIdx, m.lastNewSeqAt, now)
            } else if (m.status == Status.OK) outAlerted.remove(m.idx)
            val d = if (me != null && m.lastFix != null && m.status != Status.PAUSED) Geo.distanceM(me, m.lastFix) else null
            if (grp.template.radiusM > 0 && d != null && d > grp.template.radiusM) {
                if (farAlerted.add(m.idx)) alertLog += Alert.FarFromGroup(m.idx, d, now)
            } else if (d != null) farAlerted.remove(m.idx)
        }
    }

    // ---------------------------------------------------------------- views (projections)

    private fun myFix(): Fix? = if (paused) null else position()?.fix
    private fun members(): List<Int> = state.values.filter { it.sighting.type == PacketType.BEACON }.map { it.sighting.origin }
        .filter { it != g?.myIdx }.sorted()

    fun roster(): List<MemberView> = project(state)

    /** Same view rebuilt from the append-only sighting log alone — must equal [roster] (projection is rebuildable). */
    fun rebuildRoster(): List<MemberView> = project(RosterProjection.rebuild(sightingLog))

    private fun project(st: Map<Int, StateCopy>): List<MemberView> {
        val grp = g ?: return emptyList()
        val now = clock()
        val me = myFix()
        fun nameOf(idx: Int) = st[RosterProjection.key(PacketType.NAME, idx)]?.let { Payloads.readName(it.sighting.payload) }
        return st.values.filter { it.sighting.type == PacketType.BEACON && it.sighting.origin != grp.myIdx }
            .sortedBy { it.sighting.origin }
            .map { c ->
                val s = c.sighting
                val b = Payloads.readBeacon(s.payload)
                val pausedNow = b.flags and Payloads.FLAG_PAUSED != 0
                val age = silenceMs(c.newSeqAt, now)   // R8: our own deaf time is not their silence
                val status = when {
                    pausedNow -> Status.PAUSED
                    age <= OK_WINDOW_MS -> Status.OK
                    age <= grp.template.separationMin * 60_000L -> Status.STALE
                    else -> Status.LOST
                }
                val via = if (s.hop > 0) s.relayer else null
                MemberView(s.origin, nameOf(s.origin), status, b.fix, b.fixAgeMin, b.battery0to15, s.hop, via,
                    via?.let { nameOf(it) ?: if (it == grp.myIdx) grp.myName else null }, c.newSeqAt,
                    if (me != null && b.fix != null) Geo.distanceM(me, b.fix) else null,
                    if (me != null && b.fix != null) Geo.bearingDeg(me, b.fix) else null,
                    b.flags and Payloads.FLAG_SOS != 0, s.origin == grp.leaderIdx)
            }
    }

    fun alerts(): List<Alert> = alertLog.toList()

    fun events(): List<EventView> {
        val me = myFix()
        return events.byId.values.filter { it.type != PacketType.ACK }.map { e ->
            val ev = Payloads.readEvent(e.payload)
            EventView(e.type, e.origin, e.eventSeq, ev.actionId, ev.param, ev.point, e.rxAt, e.hop,
                if (e.hop > 0) e.relayer else null, e.id in events.cancelled, events.receipts[e.id]?.toMap() ?: emptyMap(),
                ev.target,
                if (me != null && ev.point != null) Geo.distanceM(me, ev.point) else null,
                if (me != null && ev.point != null) Geo.bearingDeg(me, ev.point) else null)
        }
    }

    /** A member's beacons as heard (newest first, at most [limit]) — read straight from the append-only sightings log. */
    fun trail(idx: Int, limit: Int = 60): List<TrailPoint> {
        val grp = g ?: return emptyList()
        val me = myFix()
        fun nameOf(i: Int) = state[RosterProjection.key(PacketType.NAME, i)]?.let { Payloads.readName(it.sighting.payload) }
            ?: if (i == grp.myIdx) grp.myName else null
        return sightingLog.asReversed().asSequence().filter { it.type == PacketType.BEACON && it.origin == idx }.take(limit).map { s ->
            val b = Payloads.readBeacon(s.payload)
            val via = if (s.hop > 0) s.relayer else null
            TrailPoint(s.rxAt, b.fix, s.hop, via, via?.let { nameOf(it) }, b.flags and Payloads.FLAG_PAUSED != 0,
                if (me != null && b.fix != null) Geo.distanceM(me, b.fix) else null,
                if (me != null && b.fix != null) Geo.bearingDeg(me, b.fix) else null)
        }.toList()
    }

    fun receipts(origin: Int, eventSeq: Int): Map<Int, Int> = events.receipts[EventProjection.id(origin, eventSeq)]?.toMap() ?: emptyMap()
    fun sosActive(): Boolean = mySos != null

    /** Read-only views of the logs, for the Store adapter and the rebuild tests. */
    fun sightingLog(): List<Sighting> = sightingLog.toList()
    fun eventLog(): List<EventRecord> = eventLog.toList()
    fun rebuildEvents(): List<EventView> { val saved = events; events = EventProjection.rebuild(eventLog); val v = events(); events = saved; return v }
}
