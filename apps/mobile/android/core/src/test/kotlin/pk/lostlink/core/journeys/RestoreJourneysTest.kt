package pk.lostlink.core.journeys

import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import pk.lostlink.core.domain.GroupRecord
import pk.lostlink.core.domain.GroupShelf
import pk.lostlink.core.domain.MemShelfStore
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Alert
import pk.lostlink.core.services.Result
import pk.lostlink.core.sim.SimAir

/** Gate 4.2: the app is killed and reopened; the group comes back and the others never notice a gap. */
class RestoreJourneysTest {

    @Test fun `J18 killed and reopened - the group comes back from the shelf and the others keep seeing me`() {
        val air = SimAir()
        air.group(Templates.EVENT, "A", "B"); air.all("A", "B"); air.warmUp("A", "B")
        val a = air["A"]; val b = air["B"]
        val disk = MemShelfStore()
        GroupShelf({ air.clock.nowMs }, disk).put(a.node.record()!!)

        // Kill: everything in memory is gone (keys, logs, counters). Reopen: the shelf puts the group back.
        a.node.leave()
        assertNull(a.node.group())
        val back = GroupShelf({ air.clock.nowMs }, disk).active()!!
        a.node.restore(back).ok()
        assertEquals("Family", a.node.group()!!.name)

        // A's counters jumped ahead, so B takes A's new beacons as NEW: no out-of-range for A, ever.
        air.step(Templates.EVENT.separationMin * 60 + 30)
        assertTrue(b.node.alerts().none { it is Alert.OutOfRange && it.idx == a.idx }, "B must keep hearing A after the restart")
        assertTrue(a.sees(b), "A's roster refilled from B's beacons")
    }

    @Test fun `restore refuses an expired group and a phone already in a group`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B")
        val a = air["A"]
        val rec = a.node.record()!!
        assertEquals("ALREADY_IN_GROUP", (a.node.restore(rec) as Result.Refused).code)
        a.node.leave()
        val expired = rec.copy(expiresAtMs = air.clock.nowMs - 1)
        assertEquals("EXPIRED", (a.node.restore(expired) as Result.Refused).code)
    }

    @Test fun `the record carries the pause and the seq jump stays inside the freshness window`() {
        val air = SimAir()
        air.group(Templates.TRIP, "A", "B")
        val a = air["A"]
        a.node.pause(true).ok()
        val rec = a.node.record()!!
        assertTrue(rec.paused)
        a.node.leave(); a.node.restore(rec).ok()
        assertTrue(a.node.group()!!.paused, "a paused member stays paused after a restart (consent)")
        assertTrue(GroupRecord.SEQ_RESUME_GAP in 1..32767)
    }
}
