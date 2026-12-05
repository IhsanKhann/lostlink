package pk.lostlink.core.domain

import org.junit.jupiter.api.Assertions.assertArrayEquals
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertFalse
import org.junit.jupiter.api.Assertions.assertNull
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test

/** Gate 4.2 + "My groups": saved groups survive a restart, the most recent comes first, leave and expiry forget. */
class ShelfTest {
    private var now = 1_000_000L
    private val hour = 3_600_000L

    private fun rec(name: String, secretByte: Int, expiresInH: Long = 24, sos: Int? = null): GroupRecord {
        val secret = ByteArray(16) { secretByte.toByte() }
        return GroupRecord(GroupRecord.idFor(secret), name, secret, Templates.EVENT.id, true, now + expiresInH * hour,
            myIdx = 7, leaderIdx = 0, myName = "Ayesha", spokenCode = if (secretByte == 1) "AASMAN CHAI PATANG 47" else null,
            canInvite = true, paused = false, beaconSeq = 65_500, eventSeq = 12, mySos = sos, lastOpenedAt = 0)
    }

    @Test fun `a saved group comes back after a restart, secret and counters intact`() {
        val store = MemShelfStore()
        val a = rec("Muharram family", 1, sos = 3)
        GroupShelf({ now }, store).put(a)

        val again = GroupShelf({ now }, store)          // the app was killed and reopened
        assertTrue(again.loadedCleanly)
        val back = again.active()!!
        assertEquals(a.id, back.id); assertEquals("Muharram family", back.name)
        assertArrayEquals(a.secret, back.secret)
        assertEquals("AASMAN CHAI PATANG 47", back.spokenCode)
        assertEquals(65_500, back.beaconSeq); assertEquals(3, back.mySos); assertEquals(now, back.lastOpenedAt)
    }

    @Test fun `my groups lists the most recently opened first and only one is active`() {
        val shelf = GroupShelf({ now }, MemShelfStore())
        val a = rec("Family", 1); val b = rec("School trip", 2)
        shelf.put(a); now += 1000; shelf.put(b); now += 1000; shelf.put(shelf.get(a.id)!!)
        assertEquals(listOf("Family", "School trip"), shelf.list().map { it.name })
        assertEquals(a.id, shelf.active()!!.id)
        assertEquals(a.id, shelf.mostRecent()!!.id)
        shelf.deactivate()
        assertNull(shelf.active()); assertEquals(2, shelf.list().size)
    }

    @Test fun `saving without activating keeps the current active group`() {
        val shelf = GroupShelf({ now }, MemShelfStore())
        val a = rec("Family", 1); val b = rec("School trip", 2)
        shelf.put(a); shelf.put(b, activate = false)
        assertEquals(a.id, shelf.active()!!.id)
    }

    @Test fun `leave forgets the group on disk too`() {
        val store = MemShelfStore()
        val shelf = GroupShelf({ now }, store)
        val a = rec("Family", 1); shelf.put(a); shelf.forget(a.id)
        assertNull(shelf.active())
        assertTrue(GroupShelf({ now }, store).list().isEmpty())
    }

    @Test fun `an expired group disappears from the shelf and the disk`() {
        val store = MemShelfStore()
        val shelf = GroupShelf({ now }, store)
        shelf.put(rec("Short", 1, expiresInH = 1)); shelf.put(rec("Long", 2, expiresInH = 24), activate = false)
        now += 2 * hour
        assertEquals(listOf("Long"), shelf.list().map { it.name })
        assertNull(shelf.active())                       // the active one expired: nothing on the air
        assertEquals(listOf("Long"), GroupShelf({ now }, store).list().map { it.name })
    }

    @Test fun `unreadable bytes are reported, never shown as an empty but healthy shelf`() {
        val store = MemShelfStore().apply { bytes = byteArrayOf(1, 2, 3) }
        val shelf = GroupShelf({ now }, store)
        assertFalse(shelf.loadedCleanly)
        assertTrue(shelf.list().isEmpty())
    }

    @Test fun `the shelf id is stable and does not reveal the secret`() {
        val s = ByteArray(16) { 9 }
        assertEquals(GroupRecord.idFor(s), GroupRecord.idFor(s.copyOf()))
        assertEquals(16, GroupRecord.idFor(s).length)
        assertFalse(GroupRecord.idFor(s).contains("0909"))
    }
}
