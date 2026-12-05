package pk.lostlink.core.journeys

import pk.lostlink.core.domain.PacketType
import pk.lostlink.core.domain.Priority
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.LostLinkNode.Companion.ANSWER_COMING
import pk.lostlink.core.services.LostLinkNode.Companion.ANSWER_DELIVERED
import pk.lostlink.core.services.LostLinkNode.Companion.ANSWER_HERE
import pk.lostlink.core.services.Result
import pk.lostlink.core.services.RollcallAnswer
import pk.lostlink.core.sim.SimAir
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** J8–J10: SOS with receipts, roll call, template actions. */
class EventJourneysTest {

    @Test fun `J8 SOS with receipts - reaches A via B first, A's coming reaches C, CANCEL stops it`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C"); air.warmUp("A", "B", "C")
        val a = air["A"]; val b = air["B"]; val c = air["C"]
        val sos = c.node.raiseSos().ok()
        val steps = air.stepUntil { a.node.alerts().any { it is Alert.SosIn } }
        assertEquals(2, steps, "urgent first: C sends, B relays — no beacon in between")
        val al = a.node.alerts().filterIsInstance<Alert.SosIn>().single()
        assertEquals(c.idx, al.origin); assertEquals(c.fix, al.point?.copy(accuracyM = c.fix!!.accuracyM))
        assertEquals(0, al.point!!.accuracyM, "accuracy not invented")
        val ev = a.node.events().single { it.type == PacketType.SOS }
        assertEquals(b.idx, ev.viaIdx); assertEquals(1, ev.hops)

        // Receipts: delivered automatically by A and B, then A says "coming".
        air.stepUntil { c.node.receipts(c.idx, sos).keys.containsAll(listOf(a.idx, b.idx)) }
        assertEquals(ANSWER_DELIVERED, c.node.receipts(c.idx, sos)[a.idx])
        a.node.ack(c.idx, sos, ANSWER_COMING).ok()
        air.stepUntil { c.node.receipts(c.idx, sos)[a.idx] == ANSWER_COMING }
        air.stepUntil { a.member(c).sos }                  // C's own beacon carries the SOS flag while active

        // Cancel: spreads to A; a phone that arrives later next to B never gets the SOS.
        c.node.cancelSos().ok()
        air.stepUntil { a.node.events().single { it.type == PacketType.SOS }.cancelled }
        assertTrue(a.node.alerts().any { it is Alert.SosCancelled && it.origin == c.idx && it.eventSeq == sos })
        val d = air.phone("D").also { it.fix = BASE }
        d.node.joinByQr(c.node.invite()!!.qr, "D").ok()
        air.link("B", "D")
        air.step(120)
        assertTrue(d.sees(c))
        assertTrue(d.node.alerts().none { it is Alert.SosIn }, "cancelled SOS is not relayed any more")
        assertEquals(Result.Refused("NO_SOS"), c.node.cancelSos())
        assertEquals(a.node.events(), a.node.rebuildEvents())
    }

    @Test fun `J9 roll call - here, delivered-no-reply and not-reached match the graph`() {
        val air = SimAir()
        air.group(Templates.SCHOOL, "A", "B", "C", "D")
        air.link("A", "B"); air.link("B", "C"); air.link("B", "D")
        air.warmUp("A", "B", "C", "D")
        air.isolate("D")                                   // D wandered off before the roll call
        val a = air["A"]; val b = air["B"]; val c = air["C"]; val d = air["D"]
        val rc = a.node.startRollcall().ok()
        air.stepUntil { b.node.events().any { it.type == PacketType.ROLLCALL } }
        b.node.ack(a.idx, rc, ANSWER_HERE).ok()            // B taps "I'm here"; C's phone only auto-receipts
        air.stepUntil { a.node.rollcall(rc).ok().let { it[b.idx] == RollcallAnswer.HERE && it[c.idx] == RollcallAnswer.DELIVERED } }
        air.step(30)
        val r = a.node.rollcall(rc).ok()
        assertEquals(mapOf(b.idx to RollcallAnswer.HERE, c.idx to RollcallAnswer.DELIVERED, d.idx to RollcallAnswer.NOT_REACHED), r)
        assertEquals(Result.Refused("UNKNOWN_EVENT"), a.node.rollcall(rc + 100))
    }

    @Test fun `J10 template action - Trip leaving-in-15 reaches all with receipts, procession child-missing is urgent`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B", "C"); air.line("A", "B", "C"); air.warmUp("A", "B", "C")
        val a = air["A"]; val b = air["B"]; val c = air["C"]
        val leaving = a.node.sendAction(Templates.LEAVING.id, 15).ok()
        air.stepUntil { c.node.alerts().any { it is Alert.ActionIn } }
        val got = c.node.alerts().filterIsInstance<Alert.ActionIn>().single()
        assertEquals(Templates.LEAVING.id, got.actionId); assertEquals(15, got.param); assertEquals(Priority.NEEDS_REPLY, got.priority)
        assertTrue(b.node.alerts().any { it is Alert.ActionIn && it.param == 15 })
        air.stepUntil { a.node.receipts(a.idx, leaving).keys == setOf(b.idx, c.idx) }
        assertEquals(Result.Refused("UNKNOWN_ACTION"), a.node.sendAction(99))

        // Procession ("event" template): "child missing" is URGENT → crosses two links in two ticks.
        val air2 = SimAir()
        air2.group(Templates.EVENT, "A", "B", "C"); air2.line("A", "B", "C"); air2.warmUp("A", "B", "C")
        air2["C"].node.sendAction(22, 0).ok()
        assertEquals(2, air2.stepUntil { air2["A"].node.alerts().any { it is Alert.ActionIn && it.priority == Priority.URGENT } })
    }
}
