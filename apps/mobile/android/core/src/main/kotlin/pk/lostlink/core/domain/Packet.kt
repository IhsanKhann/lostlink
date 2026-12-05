package pk.lostlink.core.domain

import java.nio.ByteBuffer

/**
 * One sealed packet = 24 bytes = fits a legacy BLE advertisement (31 B) with the manufacturer-data header.
 * The SAME bytes travel on every rung (BLE, SMS, internet) — door D6.
 *
 *  [0]      version(4 bits) | type(4 bits)          clear
 *  [1..2]   groupTag  (rotates every 10 min)         clear   ← LOCK 1
 *  [3..17]  body, 15 bytes, AES-CTR (synthetic IV)   secret
 *  [18]     hop count (relays increment; outside MAC)
 *  [19]     relayer member index (who sent THIS copy; outside MAC — a liar can only mislabel "via")
 *  [20..23] MAC = HMAC(kMac, header, tag, body)[0..4] ← LOCK 2
 *
 * Body: origin(1) seq(2) payload(12). Payload meaning depends on [PacketType].
 */
enum class PacketType(val code: Int) {
    BEACON(1), NAME(2), INFO(3), SOS(4), ACTION(5), ACK(6), ROLLCALL(7), CANCEL(8), RING(9);

    val isEvent: Boolean get() = this == SOS || this == ACTION || this == ACK || this == ROLLCALL || this == CANCEL || this == RING
    companion object { fun of(code: Int) = entries.firstOrNull { it.code == code } }
}

data class Packet(
    val type: PacketType,
    val origin: Int,          // member index 0..255
    val seq: Int,             // 0..65535, per origin (beacons) or per origin event counter (events)
    val payload: ByteArray,   // exactly 12 bytes
    val hop: Int = 0,
    val relayer: Int = origin, // who transmitted this copy (origin itself when hop = 0)
) {
    init {
        require(payload.size == PAYLOAD) { "payload must be $PAYLOAD bytes" }
        require(origin in 0..255 && seq in 0..0xFFFF && hop in 0..255 && relayer in 0..255)
    }
    /** Identity of the thing this packet carries — used for dedup and freshness. */
    val key: String get() = "${type.code}:$origin:$seq"

    fun relayedBy(me: Int) = copy(hop = hop + 1, relayer = me)
    override fun equals(other: Any?) = other is Packet && other.type == type && other.origin == origin &&
        other.seq == seq && other.hop == hop && other.relayer == relayer && other.payload.contentEquals(payload)
    override fun hashCode() = key.hashCode() * 31 + hop

    companion object {
        const val SIZE = 24
        const val PAYLOAD = 12
        const val VERSION = 1
    }
}

/** Typed views over the 12-byte payload. */
object Payloads {
    /** No position: lat = lon = Int.MIN_VALUE. A phone without a fix says so; it never sends a made-up point. */
    const val NO_FIX = Int.MIN_VALUE

    /** BEACON: lat(4) lon(4) acc(1) fixAgeMin(2) battery|flags(1). [fix] null = no fix yet. */
    fun beacon(fix: Fix?, fixAgeMin: Int, battery0to15: Int, flags: Int): ByteArray =
        ByteBuffer.allocate(12).putInt(fix?.latE7 ?: NO_FIX).putInt(fix?.lonE7 ?: NO_FIX)
            .put(Geo.encodeAccuracy(fix?.accuracyM ?: 0).toByte())
            .putShort(fixAgeMin.coerceIn(0, 0xFFFF).toShort())
            .put(((battery0to15.coerceIn(0, 15) shl 4) or (flags and 0x0F)).toByte()).array()

    data class Beacon(val fix: Fix?, val fixAgeMin: Int, val battery0to15: Int, val flags: Int)

    fun readBeacon(p: ByteArray): Beacon {
        val b = ByteBuffer.wrap(p)
        val lat = b.int; val lon = b.int
        val acc = Geo.decodeAccuracy(b.get().toInt() and 0xFF)
        val age = b.short.toInt() and 0xFFFF
        val bf = b.get().toInt() and 0xFF
        return Beacon(if (lat == NO_FIX) null else Fix(lat, lon, acc), age, bf shr 4, bf and 0x0F)
    }

    const val FLAG_PAUSED = 0x1
    const val FLAG_SOS = 0x2

    /** NAME: up to 12 bytes UTF-8 (cut on a character boundary). */
    fun name(name: String): ByteArray {
        val out = ByteArray(12); var n = 0
        for (ch in name.trim()) {
            val bytes = ch.toString().toByteArray(Charsets.UTF_8)
            if (n + bytes.size > 12) break
            bytes.copyInto(out, n); n += bytes.size
        }
        return out
    }
    fun readName(p: ByteArray): String = String(p, Charsets.UTF_8).trimEnd('\u0000').trim()

    /** INFO (leader → all): templateId(1) expiresAtEpochMin(4) leaderIdx(1). */
    fun info(templateId: Int, expiresAtEpochMin: Long, leader: Int): ByteArray =
        ByteBuffer.allocate(12).put(templateId.toByte()).putInt(expiresAtEpochMin.toInt()).put(leader.toByte()).array()
    data class Info(val templateId: Int, val expiresAtEpochMin: Long, val leader: Int)
    fun readInfo(p: ByteArray): Info {
        val b = ByteBuffer.wrap(p)
        return Info(b.get().toInt() and 0xFF, b.int.toLong() and 0xFFFFFFFFL, b.get().toInt() and 0xFF)
    }

    /** Events (SOS/ACTION/ROLLCALL/RING/CANCEL): point lat(4) lon(4) actionId(1) param(2) target(1).
     *  No room for accuracy: a received point carries [Fix.ACCURACY_UNKNOWN], never an invented value (D-16). */
    fun event(point: Fix?, actionId: Int, param: Int, target: Int = 0xFF): ByteArray =
        ByteBuffer.allocate(12).putInt(point?.latE7 ?: NO_FIX).putInt(point?.lonE7 ?: NO_FIX)
            .put(actionId.toByte()).putShort(param.coerceIn(0, 0xFFFF).toShort()).put(target.toByte()).array()
    data class Event(val point: Fix?, val actionId: Int, val param: Int, val target: Int)
    fun readEvent(p: ByteArray): Event {
        val b = ByteBuffer.wrap(p)
        val lat = b.int; val lon = b.int
        return Event(if (lat == NO_FIX) null else Fix(lat, lon, Fix.ACCURACY_UNKNOWN), b.get().toInt() and 0xFF,
            b.short.toInt() and 0xFFFF, b.get().toInt() and 0xFF)
    }

    /** ACK: which event is acknowledged — (eventOrigin, eventSeq) + an answer code. */
    fun ack(eventOrigin: Int, eventSeq: Int, answer: Int): ByteArray =
        ByteBuffer.allocate(12).put(eventOrigin.toByte()).putShort(eventSeq.toShort()).put(answer.toByte()).array()
    data class Ack(val eventOrigin: Int, val eventSeq: Int, val answer: Int)
    fun readAck(p: ByteArray): Ack { val b = ByteBuffer.wrap(p); return Ack(b.get().toInt() and 0xFF, b.short.toInt() and 0xFFFF, b.get().toInt() and 0xFF) }
}

/** groupTag = HMAC(kTag, epoch)[0..2], epoch = 10-minute window. Receivers accept the previous/current/next window. */
object TagClock {
    const val EPOCH_MS = 10 * 60 * 1000L
    fun epoch(nowMs: Long) = Math.floorDiv(nowMs, EPOCH_MS)
    fun tag(keys: GroupKeys, epoch: Long): ByteArray =
        Crypto.hmac(keys.kTag, ByteBuffer.allocate(8).putLong(epoch).array()).copyOf(2)
    fun accepts(keys: GroupKeys, tag: ByteArray, nowMs: Long): Boolean {
        val e = epoch(nowMs)
        return (e - 1..e + 1).any { tag(keys, it).contentEquals(tag) }
    }
}

sealed interface OpenResult {
    data class Ok(val packet: Packet) : OpenResult
    data object NotOurGroup : OpenResult   // LOCK 1
    data object BadMac : OpenResult        // LOCK 2 (tampered or forged)
    data object Malformed : OpenResult
}

object Sealer {
    fun seal(keys: GroupKeys, p: Packet, nowMs: Long): ByteArray {
        val header = byteArrayOf(((Packet.VERSION shl 4) or p.type.code).toByte())
        val tag = TagClock.tag(keys, TagClock.epoch(nowMs))
        val body = ByteBuffer.allocate(15).put(p.origin.toByte()).putShort(p.seq.toShort()).put(p.payload).array()
        val mac = Crypto.hmac(keys.kMac, header, tag, body).copyOf(4)
        val iv = Crypto.hmac(keys.kIv, mac, header, tag).copyOf(16)
        val enc = Crypto.aesCtr(keys.kEnc, iv, body)
        return ByteBuffer.allocate(Packet.SIZE).put(header).put(tag).put(enc).put(p.hop.toByte()).put(p.relayer.toByte()).put(mac).array()
    }

    fun open(keys: GroupKeys, bytes: ByteArray, nowMs: Long): OpenResult {
        if (bytes.size != Packet.SIZE) return OpenResult.Malformed
        val header = bytes.copyOfRange(0, 1)
        if ((header[0].toInt() and 0xF0) shr 4 != Packet.VERSION) return OpenResult.Malformed
        val tag = bytes.copyOfRange(1, 3)
        if (!TagClock.accepts(keys, tag, nowMs)) return OpenResult.NotOurGroup
        val enc = bytes.copyOfRange(3, 18)
        val hop = bytes[18].toInt() and 0xFF
        val relayer = bytes[19].toInt() and 0xFF
        val mac = bytes.copyOfRange(20, 24)
        val iv = Crypto.hmac(keys.kIv, mac, header, tag).copyOf(16)
        val body = Crypto.aesCtr(keys.kEnc, iv, enc)
        if (!Crypto.constantTimeEquals(Crypto.hmac(keys.kMac, header, tag, body).copyOf(4), mac)) return OpenResult.BadMac
        val type = PacketType.of(header[0].toInt() and 0x0F) ?: return OpenResult.Malformed
        val b = ByteBuffer.wrap(body)
        val origin = b.get().toInt() and 0xFF
        val seq = b.short.toInt() and 0xFFFF
        val payload = ByteArray(Packet.PAYLOAD).also { b.get(it) }
        return OpenResult.Ok(Packet(type, origin, seq, payload, hop, relayer))
    }
}
