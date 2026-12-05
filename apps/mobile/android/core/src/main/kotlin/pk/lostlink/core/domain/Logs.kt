package pk.lostlink.core.domain

/**
 * Append-only logs and their projections (POS rule: logs, not mutable state).
 *  - [Sighting]: every accepted state packet (BEACON / NAME / INFO) → folded into [RosterProjection].
 *  - [EventRecord]: every event once (SOS / ACTION / ACK / ROLLCALL / CANCEL / RING) → folded into [EventProjection].
 * A projection is a pure fold, so the live state can always be rebuilt from the logs (tested).
 */
object Freshness {
    /** 16-bit wrap-aware "a is newer than b". */
    fun newer(a: Int, b: Int): Boolean = ((a - b) and 0xFFFF) in 1..32767
}

data class Sighting(
    val type: PacketType, val origin: Int, val seq: Int, val payload: ByteArray,
    val hop: Int, val relayer: Int, val rxAt: Long,
) {
    override fun equals(other: Any?) = other is Sighting && other.type == type && other.origin == origin && other.seq == seq &&
        other.hop == hop && other.relayer == relayer && other.rxAt == rxAt && other.payload.contentEquals(payload)
    override fun hashCode() = (type.code * 31 + origin) * 31 + seq
}

/** Freshest copy of one (type, origin): [newSeqAt] = when this seq was FIRST heard (liveness), [lastRxAt] = any copy. */
data class StateCopy(val sighting: Sighting, val newSeqAt: Long, val lastRxAt: Long) {
    val seq get() = sighting.seq
    val hop get() = sighting.hop
}

enum class Accept { NEW, BETTER_PATH, DUPLICATE, STALE }

object RosterProjection {
    /** Key = type.code * 256 + origin. */
    fun key(type: PacketType, origin: Int) = type.code * 256 + origin

    /** Would this sighting change the projection? Pure. */
    fun judge(state: Map<Int, StateCopy>, s: Sighting): Accept {
        val prev = state[key(s.type, s.origin)] ?: return Accept.NEW
        return when {
            Freshness.newer(s.seq, prev.seq) -> Accept.NEW
            s.seq == prev.seq && s.hop < prev.hop -> Accept.BETTER_PATH
            s.seq == prev.seq -> Accept.DUPLICATE
            else -> Accept.STALE
        }
    }

    fun apply(state: MutableMap<Int, StateCopy>, s: Sighting) {
        val k = key(s.type, s.origin)
        when (judge(state, s)) {
            Accept.NEW -> state[k] = StateCopy(s, newSeqAt = s.rxAt, lastRxAt = s.rxAt)
            Accept.BETTER_PATH -> state[k] = state.getValue(k).copy(sighting = s, lastRxAt = s.rxAt)
            Accept.DUPLICATE -> state[k] = state.getValue(k).copy(lastRxAt = s.rxAt)
            Accept.STALE -> Unit
        }
    }

    fun rebuild(log: List<Sighting>): Map<Int, StateCopy> = LinkedHashMap<Int, StateCopy>().also { m -> log.forEach { apply(m, it) } }
}

data class EventRecord(
    val type: PacketType, val origin: Int, val eventSeq: Int, val payload: ByteArray,
    val hop: Int, val relayer: Int, val rxAt: Long,
) {
    val id: Long get() = origin.toLong() * 65536 + eventSeq
    override fun equals(other: Any?) = other is EventRecord && other.type == type && other.origin == origin &&
        other.eventSeq == eventSeq && other.hop == hop && other.relayer == relayer && other.rxAt == rxAt && other.payload.contentEquals(payload)
    override fun hashCode() = id.hashCode()
}

/** Events by id + who acknowledged what + which events were cancelled. */
data class EventState(
    val byId: LinkedHashMap<Long, EventRecord> = LinkedHashMap(),
    /** event id → (acker → best answer). */
    val receipts: MutableMap<Long, MutableMap<Int, Int>> = HashMap(),
    val cancelled: MutableSet<Long> = HashSet(),
)

object EventProjection {
    fun id(origin: Int, eventSeq: Int): Long = origin.toLong() * 65536 + eventSeq

    /** Returns false if the event was already known (dedup by (origin, eventSeq)). */
    fun apply(state: EventState, e: EventRecord): Boolean {
        if (state.byId.containsKey(e.id)) return false
        state.byId[e.id] = e
        when (e.type) {
            PacketType.ACK -> {
                val a = Payloads.readAck(e.payload)
                val m = state.receipts.getOrPut(id(a.eventOrigin, a.eventSeq)) { HashMap() }
                m[e.origin] = maxOf(m[e.origin] ?: -1, a.answer)
            }
            PacketType.CANCEL -> state.cancelled += id(e.origin, Payloads.readEvent(e.payload).param)
            else -> Unit
        }
        return true
    }

    fun rebuild(log: List<EventRecord>): EventState = EventState().also { s -> log.forEach { apply(s, it) } }
}
