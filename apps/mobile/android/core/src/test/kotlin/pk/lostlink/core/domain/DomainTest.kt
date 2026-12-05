package pk.lostlink.core.domain

import java.util.Random
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CodecTest {
    private val fix = Fix.of(33.7295123, 73.0372456, 8)

    @Test fun `beacon payload round-trips exactly in int32 e7`() {
        val b = Payloads.readBeacon(Payloads.beacon(fix, 3, 11, Payloads.FLAG_SOS))
        assertEquals(fix.latE7, b.fix!!.latE7); assertEquals(fix.lonE7, b.fix!!.lonE7)
        assertEquals(3, b.fixAgeMin); assertEquals(11, b.battery0to15); assertEquals(Payloads.FLAG_SOS, b.flags)
        assertEquals(8.0, b.fix!!.accuracyM.toDouble(), 1.0)
    }

    @Test fun `beacon without a fix says so - no invented point`() {
        val b = Payloads.readBeacon(Payloads.beacon(null, 0, 15, Payloads.FLAG_PAUSED))
        assertNull(b.fix); assertEquals(Payloads.FLAG_PAUSED, b.flags)
    }

    @Test fun `negative coordinates survive (southern and western hemispheres)`() {
        val f = Fix.of(-33.86, -151.2, 4)
        assertEquals(f.latE7, Payloads.readBeacon(Payloads.beacon(f, 0, 0, 0)).fix!!.latE7)
    }

    @Test fun `event point carries unknown accuracy, never a made-up one`() {
        val e = Payloads.readEvent(Payloads.event(fix, 22, 15, 7))
        assertEquals(fix.latE7, e.point!!.latE7); assertEquals(Fix.ACCURACY_UNKNOWN, e.point!!.accuracyM)
        assertFalse(e.point!!.accuracyKnown)
        assertEquals(22, e.actionId); assertEquals(15, e.param); assertEquals(7, e.target)
        assertNull(Payloads.readEvent(Payloads.event(null, 1, 0)).point)
    }

    @Test fun `ack, info and name round-trip`() {
        assertEquals(Payloads.Ack(200, 65000, 2), Payloads.readAck(Payloads.ack(200, 65000, 2)))
        assertEquals(Payloads.Info(4, 29_933_333L, 0), Payloads.readInfo(Payloads.info(4, 29_933_333L, 0)))
        assertEquals("Ammi", Payloads.readName(Payloads.name("Ammi")))
        assertEquals("Muhammad Ali", Payloads.readName(Payloads.name("Muhammad Ali Khan")), "cut at 12 bytes")
        assertEquals("عائشہ", Payloads.readName(Payloads.name("عائشہ بی بی")), "UTF-8 cut on a character boundary (D-15)")
    }

    @Test fun `every packet is exactly 24 bytes`() {
        val keys = GroupKeys.random(Random(1))
        for (t in PacketType.entries) assertEquals(24, Sealer.seal(keys, Packet(t, 9, 1, ByteArray(12)), 0).size)
    }
}

class SealingTest {
    private val keys = GroupKeys.random(Random(42))
    private val now = 1_796_000_000_000L
    private val p = Packet(PacketType.BEACON, 7, 513, Payloads.beacon(Fix.of(33.7, 73.0), 1, 9, 0))

    @Test fun `seal then open gives the packet back`() {
        val r = Sealer.open(keys, Sealer.seal(keys, p, now), now)
        assertEquals(p, assertIs<OpenResult.Ok>(r).packet)
    }

    @Test fun `body is ciphertext - origin, seq and payload are not visible`() {
        val bytes = Sealer.seal(keys, p, now)
        val plain = byteArrayOf(7, 2, 1) + p.payload
        assertFalse(bytes.copyOfRange(3, 18).contentEquals(plain))
        assertNotEquals(Sealer.seal(keys, p.copy(seq = 514), now).copyOfRange(3, 18).toList(), bytes.copyOfRange(3, 18).toList(),
            "synthetic IV: a different packet gets a different keystream")
    }

    @Test fun `hop and relayer are outside the MAC so relays can change them`() {
        val relayed = Sealer.seal(keys, p.relayedBy(3), now)
        val r = assertIs<OpenResult.Ok>(Sealer.open(keys, relayed, now)).packet
        assertEquals(1, r.hop); assertEquals(3, r.relayer); assertEquals(p.origin, r.origin)
        assertEquals(Sealer.seal(keys, p, now).copyOfRange(0, 18).toList(), relayed.copyOfRange(0, 18).toList())
    }

    @Test fun `any flipped bit in header, body or MAC is rejected`() {
        val bytes = Sealer.seal(keys, p, now)
        for (i in (0..0) + (3..17) + (20..23)) for (bit in 0..7) {
            val t = bytes.copyOf(); t[i] = (t[i].toInt() xor (1 shl bit)).toByte()
            val r = Sealer.open(keys, t, now)
            assertTrue(r is OpenResult.BadMac || r is OpenResult.Malformed, "byte $i bit $bit → $r")
        }
    }

    @Test fun `another group's packet stops at LOCK 1`() {
        val other = GroupKeys.random(Random(43))
        assertEquals(OpenResult.NotOurGroup, Sealer.open(other, Sealer.seal(keys, p, now), now))
    }

    @Test fun `tag rotates every 10 minutes and accepts one window of clock skew`() {
        val bytes = Sealer.seal(keys, p, now)
        val e = TagClock.EPOCH_MS
        assertIs<OpenResult.Ok>(Sealer.open(keys, bytes, now + e))
        assertIs<OpenResult.Ok>(Sealer.open(keys, bytes, now - e))
        assertEquals(OpenResult.NotOurGroup, Sealer.open(keys, bytes, now + 2 * e))
        assertFalse(TagClock.tag(keys, TagClock.epoch(now)).contentEquals(TagClock.tag(keys, TagClock.epoch(now) + 1)))
    }

    @Test fun `wrong length is malformed`() {
        assertEquals(OpenResult.Malformed, Sealer.open(keys, ByteArray(23), now))
        assertEquals(OpenResult.Malformed, Sealer.open(keys, ByteArray(25), now))
    }

    @Test fun `keys are deterministic from the secret and differ per purpose`() {
        val s = ByteArray(16) { it.toByte() }
        val k1 = GroupKeys.fromSecret(s); val k2 = GroupKeys.fromSecret(s)
        assertTrue(k1.kEnc.contentEquals(k2.kEnc) && k1.kMac.contentEquals(k2.kMac))
        assertFalse(k1.kMac.contentEquals(k1.kTag))
    }
}

class SpokenCodeTest {
    @Test fun `R7 - a one-letter typo gets the nearest list word, a far or tied word gets no guess`() {
        assertEquals("gaon", SpokenCode.nearest("goan"))      // swapped letters (field test)
        assertEquals("patang", SpokenCode.nearest("patng"))   // dropped letter
        assertEquals("chai", SpokenCode.nearest("chai"))      // already right
        assertNull(SpokenCode.nearest("xyzzyq"))              // nothing close: never invent a word
        assertEquals(listOf("goan" to "gaon"), SpokenCode.unknownWords("aasman goan chai 47"))
        assertEquals(emptyList(), SpokenCode.unknownWords("aasman gaon chai 47"))
    }

    @Test fun `word list is 128 unique words - 3 words + 2 digits is about 27_6 bits`() {
        assertEquals(128, SpokenCode.WORDS.size)
        val bits = 3 * Math.log(128.0) / Math.log(2.0) + Math.log(100.0) / Math.log(2.0)
        assertEquals(27.6, bits, 0.05)
    }

    @Test fun `generated codes are 3 known words and 2 digits, 00 to 99`() {
        val rng = Random(5)
        val codes = List(2000) { SpokenCode.generate(rng) }
        codes.forEach { assertEquals(it, SpokenCode.normalize(it)) }
        assertTrue(codes.any { it.endsWith(" 0" + it.last()) }, "leading-zero digits are generated")
    }

    @Test fun `normalize forgives case and separators, rejects anything else`() {
        assertEquals("aasman chai patang 47", SpokenCode.normalize("  Aasman·CHAI - patang.47 "))
        assertNull(SpokenCode.normalize("aasman chai 47"))
        assertNull(SpokenCode.normalize("aasman chai zzz 47"))
        assertNull(SpokenCode.normalize("aasman chai patang 4"))
        assertNull(SpokenCode.normalize("aasman chai patang 470"))
    }

    @Test fun `code is salted by the group name - same code, other group, other key`() {
        val c = "aasman chai patang 47"
        assertTrue(Crypto.secretFromCode(c, "Shah family", 1000).contentEquals(Crypto.secretFromCode(c, " shah FAMILY", 1000)))
        assertFalse(Crypto.secretFromCode(c, "Shah family", 1000).contentEquals(Crypto.secretFromCode(c, "Khan family", 1000)))
    }

    @Test fun `QR payload round-trips, rejects tampering`() {
        val q = JoinQr("Shah family & co", ByteArray(16) { (it * 7).toByte() }, 2, 29_933_333L)
        assertEquals(q, JoinQr.decode(q.encode()))
        assertNull(JoinQr.decode("https://evil.example/join?v=1"))
        assertNull(JoinQr.decode(q.encode().replace("v=1", "v=2")))
        assertNull(JoinQr.decode(q.copy(secret = ByteArray(8)).encode()))
    }
}

class GeoTest {
    private val a = Fix.of(33.7295, 73.0372)

    @Test fun `one degree of latitude is about 111_195 m`() =
        assertEquals(111_195.0, Geo.distanceM(Fix.of(33.0, 73.0), Fix.of(34.0, 73.0)), 5.0)

    @Test fun `bearing to the four quarters`() {
        assertEquals(0.0, Geo.bearingDeg(a, Geo.offset(a, 100.0, 0.0)), 0.1)
        assertEquals(90.0, Geo.bearingDeg(a, Geo.offset(a, 100.0, 90.0)), 0.1)
        assertEquals(180.0, Geo.bearingDeg(a, Geo.offset(a, 100.0, 180.0)), 0.1)
        assertEquals(270.0, Geo.bearingDeg(a, Geo.offset(a, 100.0, 270.0)), 0.1)
    }

    @Test fun `offset then distance round-trips within 0_01 percent (flat-earth step, fine for a crowd)`() {
        for (d in listOf(5.0, 20.0, 150.0, 2000.0)) assertEquals(d, Geo.distanceM(a, Geo.offset(a, d, 37.0)), d * 1e-4 + 0.01)
    }

    @Test fun `compass names`() {
        assertEquals("N", Geo.compass8(359.0)); assertEquals("NE", Geo.compass8(44.0)); assertEquals("W", Geo.compass8(-90.0))
    }

    @Test fun `accuracy byte - 0 is unknown, 1 m to 1 km is log-scaled within 2 percent`() {
        assertEquals(0, Geo.encodeAccuracy(0)); assertEquals(Fix.ACCURACY_UNKNOWN, Geo.decodeAccuracy(0))
        for (m in listOf(1, 3, 10, 50, 200, 1000)) assertEquals(m.toDouble(), Geo.decodeAccuracy(Geo.encodeAccuracy(m)).toDouble(), m * 0.02 + 0.5)
    }
}

class FreshnessTest {
    @Test fun `16-bit wrap-aware ordering`() {
        assertTrue(Freshness.newer(2, 1)); assertFalse(Freshness.newer(1, 2)); assertFalse(Freshness.newer(5, 5))
        assertTrue(Freshness.newer(0, 65535), "wrap: 0 follows 65535")
        assertFalse(Freshness.newer(65535, 0))
    }

    @Test fun `roster projection keeps the newest seq, prefers the shorter path, ignores stale`() {
        val st = LinkedHashMap<Int, StateCopy>()
        fun s(seq: Int, hop: Int, at: Long) = Sighting(PacketType.BEACON, 4, seq, ByteArray(12), hop, if (hop == 0) 4 else 9, at)
        assertEquals(Accept.NEW, RosterProjection.judge(st, s(10, 2, 1))); RosterProjection.apply(st, s(10, 2, 1))
        assertEquals(Accept.BETTER_PATH, RosterProjection.judge(st, s(10, 0, 2))); RosterProjection.apply(st, s(10, 0, 2))
        assertEquals(1L, st.values.single().newSeqAt, "a better path is not a new sign of life")
        assertEquals(Accept.DUPLICATE, RosterProjection.judge(st, s(10, 1, 3)))
        assertEquals(Accept.STALE, RosterProjection.judge(st, s(9, 0, 4)))
        RosterProjection.apply(st, s(11, 3, 5))
        assertEquals(5L, st.values.single().newSeqAt)
        assertEquals(st, RosterProjection.rebuild(listOf(s(10, 2, 1), s(10, 0, 2), s(10, 1, 3), s(9, 0, 4), s(11, 3, 5))))
    }
}
