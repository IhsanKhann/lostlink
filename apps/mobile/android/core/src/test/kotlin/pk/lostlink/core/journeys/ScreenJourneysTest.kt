package pk.lostlink.core.journeys

import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.LostLinkNode.Companion.ANSWER_DELIVERED
import pk.lostlink.core.services.LostLinkNode.Companion.ANSWER_HERE
import pk.lostlink.core.services.Result
import pk.lostlink.core.sim.SimAir
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/**
 * What the screens of prototype v2 need from the services door, beyond J1–J14:
 * Ring (Call screen), the "I am here" prompt (roll call), a person's history/trail, distances to pinned points.
 */
class ScreenJourneysTest {

    @Test fun `Ring - reaches only the target across a hop, receipts show delivered then heard`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C"); air.warmUp("A", "B", "C")
        val a = air["A"]; val b = air["B"]; val c = air["C"]
        assertEquals(Result.Refused("UNKNOWN_MEMBER"), a.node.ring(200))
        val ring = a.node.ring(c.idx).ok()
        air.stepUntil { c.node.alerts().any { it is Alert.RingIn } }
        val al = c.node.alerts().filterIsInstance<Alert.RingIn>().single()
        assertEquals(a.idx, al.origin); assertEquals(ring, al.eventSeq)
        assertTrue(b.node.alerts().none { it is Alert.RingIn }, "the relay carries it but is not rung")
        val ev = c.node.events().single { it.type == PacketType.RING }
        assertEquals(c.idx, ev.target); assertEquals(b.idx, ev.viaIdx)

        air.stepUntil { a.node.receipts(a.idx, ring).keys.containsAll(listOf(b.idx, c.idx)) }
        assertEquals(ANSWER_DELIVERED, a.node.receipts(a.idx, ring)[c.idx])
        c.node.ack(a.idx, ring, ANSWER_HERE).ok()            // "I heard it"
        air.stepUntil { a.node.receipts(a.idx, ring)[c.idx] == ANSWER_HERE }
    }

    @Test fun `Roll call prompt - every member gets RollcallIn, the leader does not`() {
        val air = SimAir()
        air.group(Templates.SCHOOL, "A", "B", "C"); air.line("A", "B", "C"); air.warmUp("A", "B", "C")
        val rc = air["A"].node.startRollcall().ok()
        air.stepUntil { air["C"].node.alerts().any { it is Alert.RollcallIn } }
        assertTrue(air["B"].node.alerts().any { it is Alert.RollcallIn && it.eventSeq == rc })
        assertTrue(air["A"].node.alerts().none { it is Alert.RollcallIn })
    }

    @Test fun `History - trail is the sightings log of one member, newest first, with path and distance`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C"); air.warmUp("A", "B", "C")
        val a = air["A"]; val c = air["C"]
        air.step(20)
        val trail = a.node.trail(c.idx)
        assertTrue(trail.size >= 2)
        assertTrue(trail.zipWithNext().all { (n, o) -> n.rxAt >= o.rxAt }, "newest first")
        val p = trail.first()
        assertEquals(1, p.hops); assertEquals(air["B"].idx, p.viaIdx); assertEquals("B", p.viaName)
        assertEquals(40.0, p.distanceM!!, 1.0)                       // C stands 40 m east of A
        assertEquals(90.0, p.bearingDeg!!, 1.0)
        assertTrue(a.node.trail(250).isEmpty())
    }

    @Test fun `Pinned point - an action carries a point and the receiver gets distance and bearing to it`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B"); air.all("A", "B"); air.warmUp("A", "B")
        val a = air["A"]; val b = air["B"]
        a.node.sendAction(Templates.MEET.id).ok()
        air.stepUntil { b.node.events().any { it.type == PacketType.ACTION } }
        val ev = b.node.events().single { it.type == PacketType.ACTION }
        assertEquals(20.0, ev.distanceM!!, 1.0); assertEquals(270.0, ev.bearingDeg!!, 1.0)
        val mine = a.node.events().single { it.type == PacketType.ACTION }
        assertEquals(0.0, mine.distanceM!!, 0.5, "my own pin is where I stand")
    }

    @Test fun `Me and group view - own position and name for the screens, nothing without a group`() {
        val air = SimAir()
        val a = air.phone("A").also { it.fix = BASE }
        assertNull(a.node.me())
        a.node.createGroup("Family", Templates.EVENT, "Ahmed").ok()
        assertNotNull(a.node.me())
        assertEquals("Ahmed", a.node.group()!!.myName)
    }
}
