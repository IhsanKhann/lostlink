package pk.lostlink.core.journeys

import pk.lostlink.core.domain.Geo
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.LostLinkNode
import pk.lostlink.core.services.Outcome
import pk.lostlink.core.services.Status
import pk.lostlink.core.sim.SimAir
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** J4–J7, J13, J14: seeing, relaying, separation, pause, tamper, isolation. */
class MeshJourneysTest {

    @Test fun `J4 see each other - A and B in range, hops 0, position exact to 1e-7 deg`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B"); air.link("A", "B")
        air.step(2)
        val a = air["A"]; val b = air["B"]
        assertTrue(a.sees(b) && b.sees(a), "both rosters filled after 2 ticks")
        val mb = a.member(b)
        assertEquals(0, mb.hops); assertEquals(1, mb.links); assertNull(mb.viaIdx)
        assertEquals(b.fix!!.latE7, mb.lastFix!!.latE7); assertEquals(b.fix!!.lonE7, mb.lastFix!!.lonE7)
        assertEquals(Status.OK, mb.status)
        assertEquals(20.0, mb.distanceM!!, 0.5); assertEquals(90.0, mb.bearingDeg!!, 1.0)
        assertTrue(a.member(b).isLeader.not() && b.member(a).isLeader)
    }

    @Test fun `J5 relay - C sees A via B, freshest seq wins, TTL stops at 5 hops`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C")
        air.warmUp("A", "B", "C")
        val a = air["A"]; val b = air["B"]; val c = air["C"]
        val ca = c.member(a)
        assertEquals(1, ca.hops); assertEquals(2, ca.links, "UI: 2 hops counting the link to B")
        assertEquals(b.idx, ca.viaIdx); assertEquals("B", ca.viaName)
        assertFalse(air.inRange("A", "C"))

        // Freshest seq wins: A moves; C ends up with the new position, an old copy never overwrites it.
        a.fix = Geo.offset(BASE, 50.0, 0.0)
        air.stepUntil { c.member(a).lastFix == a.fix }
        val oldBeacon = a.sent.first { it[0].toInt() and 0x0F == 1 }
        assertEquals(Outcome.STALE, c.node.onHeard(oldBeacon))
        assertEquals(a.fix, c.member(a).lastFix)

        // Projection is rebuildable from the append-only sighting log.
        assertEquals(c.node.roster(), c.node.rebuildRoster())
    }

    @Test fun `J5b TTL - in a line of 8 the 7th phone sees the first at 5 hops, the 8th never does`() {
        val air = SimAir()
        val labels = (0..7).map { "P$it" }.toTypedArray()
        air.group(Templates.TRIP, *labels); air.line(*labels)
        val p0 = air["P0"]
        air.stepUntil(2000) { air["P6"].sees(p0) }
        air.step(400)
        assertEquals(5, air["P6"].member(p0).hops)
        assertFalse(air["P7"].sees(p0), "TTL 5: no 6th relay")
        assertTrue(air["P7"].sees(air["P2"]), "but P7 does see phones within 5 relays")
    }

    @Test fun `J6 separation alert - C walks out, A alerted once after template minutes with last-known and via`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C")
        air.warmUp("A", "B", "C")
        val a = air["A"]; val b = air["B"]; val c = air["C"]
        air.step(5)
        air.isolate("C")
        val sepS = Templates.TRIP.separationMin * 60
        air.step(sepS - 10)
        assertTrue(a.node.alerts().none { it is Alert.OutOfRange }, "no alert before ${Templates.TRIP.separationMin} min")
        assertEquals(Status.STALE, a.member(c).status)
        air.step(15)
        val out = a.node.alerts().filterIsInstance<Alert.OutOfRange>()
        assertEquals(1, out.size); val al = out.single()
        assertEquals(c.idx, al.idx); assertEquals(c.fix, al.lastFix); assertEquals(b.idx, al.viaIdx)
        assertEquals(Status.LOST, a.member(c).status)
        air.step(60)
        assertEquals(1, a.node.alerts().filterIsInstance<Alert.OutOfRange>().size, "alert fires once per transition")
        assertTrue(a.node.alerts().none { it is Alert.OutOfRange && it.idx == b.idx }, "B is still around")

        // Back in range → OK again (alert re-armed); the projection still rebuilds from the log.
        air.link("B", "C")
        air.stepUntil { a.member(c).status == Status.OK }
        assertEquals(a.node.roster(), a.node.rebuildRoster())
    }

    @Test fun `R8 deaf is not separation - no alert while my Bluetooth is off, and deaf time does not count`() {
        val air = SimAir()
        air.group(Templates.EVENT, "A", "B"); air.all("A", "B"); air.warmUp("A", "B")
        val a = air["A"]; val b = air["B"]
        val sepS = Templates.EVENT.separationMin * 60
        // A's Bluetooth goes off (airplane mode): A hears nothing, B is still right there.
        a.node.setListening(false); air.isolate("A")
        air.step(sepS * 2)
        assertFalse(a.node.listening())
        assertTrue(a.node.alerts().none { it is Alert.OutOfRange }, "silence from my own deafness is not B walking off")
        assertEquals(Status.OK, a.member(b).status, "B's silence clock is frozen while A is deaf")
        // Bluetooth back on, but B really is gone now: the full window must run on LISTENING time before any alert.
        a.node.setListening(true)
        air.step(sepS - 10)
        assertTrue(a.node.alerts().none { it is Alert.OutOfRange }, "deaf time was not counted toward B's window")
        air.step(15)
        assertEquals(1, a.node.alerts().filterIsInstance<Alert.OutOfRange>().count { it.idx == b.idx })
    }

    @Test fun `J7 paused is not lost - paused member shows PAUSED, never an out-of-range alert`() {
        val air = SimAir()
        air.group(Templates.EVENT, "A", "B", "C"); air.all("A", "B", "C"); air.warmUp("A", "B", "C")
        val a = air["A"]; val c = air["C"]
        c.node.pause(true).ok()
        air.stepUntil { a.member(c).status == Status.PAUSED }
        assertNull(a.member(c).lastFix, "paused = location not shared")
        air.isolate("C")
        air.step(Templates.EVENT.separationMin * 60 * 3)
        assertEquals(Status.PAUSED, a.member(c).status)
        assertTrue(a.node.alerts().none { it is Alert.OutOfRange })
    }

    @Test fun `J13 tamper - flipped byte fails the MAC, wrong tag fails LOCK 1, replay ignored by freshness`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B"); air.link("A", "B"); air.warmUp("A", "B")
        air.step(10)
        val a = air["A"]; val b = air["B"]
        val beacons = a.sent.filter { it[0].toInt() and 0x0F == 1 }
        val last = beacons.last()
        for (i in 3..17) assertEquals(Outcome.BAD_MAC, b.node.onHeard(last.copyOf().also { it[i] = (it[i].toInt() xor 0x01).toByte() }), "body byte $i")
        for (i in 20..23) assertEquals(Outcome.BAD_MAC, b.node.onHeard(last.copyOf().also { it[i] = (it[i].toInt() xor 0x80).toByte() }), "mac byte $i")
        assertEquals(Outcome.NOT_OUR_GROUP, b.node.onHeard(last.copyOf().also { it[1] = (it[1].toInt() xor 0xFF).toByte(); it[2] = (it[2].toInt() xor 0xFF).toByte() }))
        assertEquals(Outcome.MALFORMED, b.node.onHeard(last.copyOf(23)))
        assertEquals(Outcome.BAD_MAC, b.node.onHeard(last.copyOf().also { it[0] = 0x14 }), "type is under the MAC")
        assertEquals(Outcome.STALE, b.node.onHeard(beacons.first()), "replayed old seq")
        assertEquals(b.node.roster(), b.node.rebuildRoster())
    }

    @Test fun `J14 two groups one room - zero cross-visibility`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B")
        val x = air.phone("X").also { it.fix = BASE }
        val inv2 = x.node.createGroup("Other family", Templates.TRIP, "X").ok()
        air.phone("Y").also { it.fix = BASE }.node.joinByQr(inv2.qr, "Y").ok()
        air.all("A", "B", "X", "Y")
        air.warmUp("A", "B"); air.warmUp("X", "Y")
        air.step(60)
        for (l in listOf("A", "B", "X", "Y")) {
            val p = air[l]
            assertEquals(1, p.node.roster().size, "$l sees only its own partner")
            assertTrue((p.outcomes[Outcome.NOT_OUR_GROUP] ?: 0) > 0)
            assertEquals(0, p.outcomes[Outcome.BAD_MAC] ?: 0)
        }
        assertEquals("B", air["A"].node.roster().single().name)
        assertEquals("Y", air["X"].node.roster().single().name)
    }

    @Test fun `far-from-group alert when a member is beyond the template radius`() {
        val air = SimAir()
        air.group(Templates.EVENT, "A", "B"); air.link("A", "B"); air.warmUp("A", "B")
        air["B"].fix = Geo.offset(BASE, Templates.EVENT.radiusM + 50.0, 180.0)
        air.stepUntil { air["A"].node.alerts().any { it is Alert.FarFromGroup } }
        assertTrue(LostLinkNode.TTL == 5)
    }
}
