package pk.lostlink.core.journeys

import pk.lostlink.core.domain.JoinQr
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.LostLinkNode
import pk.lostlink.core.services.Outcome
import pk.lostlink.core.services.Result
import pk.lostlink.core.sim.SimAir
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** J1–J3, J11, J12: group lifecycle through the services door. */
class GroupJourneysTest {

    @Test fun `J1 create group - random 128-bit key, template stored, expiry 24h, creator is member 0 and leader`() {
        val air = SimAir()
        val a = air.phone("A"); val b = air.phone("B")
        val inv = a.node.createGroup("Family", Templates.EVENT, "Ammi").ok()
        val inv2 = b.node.createGroup("Family", Templates.EVENT, "Abbu").ok()
        val qr = JoinQr.decode(inv.qr)!!
        assertEquals(16, qr.secret.size)
        assertFalse(qr.secret.contentEquals(JoinQr.decode(inv2.qr)!!.secret), "two groups never share a key")
        assertNull(inv.spokenCode, "QR-only by default: full 128-bit key")
        val g = a.node.group()!!
        assertEquals(Templates.EVENT, g.template)
        assertEquals(air.clock.nowMs + LostLinkNode.GROUP_LIFETIME_MS, g.expiresAtMs)
        assertEquals(0, g.myIdx); assertEquals(0, g.leaderIdx)
        assertEquals(Result.Refused("ALREADY_IN_GROUP"), a.node.createGroup("Again", Templates.TRIP, "x"))
    }

    @Test fun `J2 join by QR - payload round-trips, same keys, both appear in each other's roster`() {
        val air = SimAir()
        val inv = air.group(Templates.SCHOOL, "A", "B")
        val qr = JoinQr.decode(inv.qr)!!
        assertEquals(inv.qr, qr.encode())
        assertEquals(Templates.SCHOOL.id, qr.templateId)
        assertEquals(Templates.SCHOOL, air["B"].node.group()!!.template)
        assertEquals(Result.Refused("BAD_QR"), air.phone("Z").node.joinByQr("lostlink://join?v=9&g=x", "Z"))
        air.link("A", "B")
        air.warmUp("A", "B")
        assertTrue(air["A"].sees(air["B"]) && air["B"].sees(air["A"]))
        // Names travel in their own NAME packets, a few ticks after the first beacon.
        air.stepUntil(30) { air["A"].member(air["B"]).name == "B" && air["B"].member(air["A"]).name == "A" }
    }

    @Test fun `J3 join by spoken code - same keys from words, template learnt from INFO, wrong code refused or deaf`() {
        val air = SimAir()
        val a = air.phone("A").also { it.fix = BASE }
        val code = a.node.createGroup("Shah family", Templates.EVENT, "A", spokenJoin = true).ok().spokenCode!!
        assertTrue(Regex("[a-z]+ [a-z]+ [a-z]+ \\d{2}").matches(code), code)

        val b = air.phone("B")
        // Loudspeaker-style input: capitals, dots, extra spaces — and the group name typed with different case.
        val spoken = code.split(" ").let { "${it[0].uppercase()} · ${it[1]}  ${it[2]}-${it[3]}" }
        b.node.joinByCode(spoken, "shah FAMILY ", "B").ok()
        assertFalse(b.node.group()!!.templateKnown)

        assertEquals(Result.Refused("BAD_CODE"), air.phone("X").node.joinByCode("aasman chai 47", "Shah family", "X"))
        assertEquals(Result.Refused("BAD_CODE"), air.phone("X").node.joinByCode("aasman chai qwerty 47", "Shah family", "X"))
        // Well-formed but wrong code: accepted locally (can't be checked offline) — and hears nothing of the group.
        val wrong = if (code.endsWith("00")) code.dropLast(2) + "01" else code.dropLast(2) + "00"
        air["X"].node.joinByCode(wrong, "Shah family", "X").ok()

        air.all("A", "B", "X")
        air.warmUp("A", "B")
        air.stepUntil { b.node.group()!!.templateKnown }
        assertEquals(Templates.EVENT, b.node.group()!!.template, "template learnt from the leader's INFO")
        assertEquals(0, b.node.group()!!.leaderIdx)
        air.step(30)
        assertTrue(air["X"].node.roster().isEmpty(), "wrong code → zero visibility")
        assertTrue(a.node.roster().none { it.name == "X" })
        assertTrue((air["X"].outcomes[Outcome.NOT_OUR_GROUP] ?: 0) > 0)
    }

    @Test fun `J11 leave and wipe - key, rows and roster gone, old group's packets dropped`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B"); air.link("A", "B"); air.warmUp("A", "B")
        val b = air["B"]
        assertTrue(b.node.sightingLog().isNotEmpty())
        b.node.leave()
        assertNull(b.node.group()); assertNull(b.node.invite())
        assertTrue(b.node.roster().isEmpty() && b.node.sightingLog().isEmpty() && b.node.eventLog().isEmpty() && b.node.alerts().isEmpty())
        air.step(10)
        assertEquals(Outcome.NO_GROUP, b.node.onHeard(air["A"].sent.last()))
        assertNull(b.node.tick(), "a phone with no group is silent")
    }

    @Test fun `J12 auto-expiry - after 24h the group wipes itself`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B"); air.link("A", "B"); air.warmUp("A", "B")
        air.clock.advance(LostLinkNode.GROUP_LIFETIME_MS)
        air.step()
        assertNull(air["A"].node.group()); assertNull(air["B"].node.group())
        assertTrue(air["A"].node.sightingLog().isEmpty())
        // Joining with a QR after its expiry is refused.
        val late = air.phone("Late")
        val qr = JoinQr.decode(air.phone("C").also { it.node.createGroup("G", Templates.TRIP, "C").ok() }.node.invite()!!.qr)!!
        assertEquals(Result.Refused("EXPIRED"), late.node.joinByQr(qr.copy(expiresAtEpochMin = air.clock.nowMs / 60_000 - 1).encode(), "L"))
        assertNotNull(air["C"].node.group())
    }
}
