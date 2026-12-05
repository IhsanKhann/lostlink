package pk.lostlink.core.domain

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream

/**
 * "My groups": every group this phone belongs to, saved so a killed app comes back (Gate 4.2).
 * Only ONE group is live on the air at a time ([ShelfState.activeId]); the others wait on the shelf.
 *
 * Pure: the bytes go through the [ShelfStore] port. The Android adapter seals the whole shelf with a
 * Keystore-held key before it touches the disk, so no group secret is ever stored in plaintext (§7.4).
 */
/** Note: [secret] is a ByteArray, so compare records by [id], not with ==. */
data class GroupRecord(
    val id: String,
    val name: String,
    val secret: ByteArray,
    val templateId: Int,
    val templateKnown: Boolean,
    val expiresAtMs: Long,
    val myIdx: Int,
    val leaderIdx: Int,
    val myName: String,
    val spokenCode: String?,
    val canInvite: Boolean,
    val paused: Boolean,
    /** Last counters sent; on restore they jump ahead by [SEQ_RESUME_GAP] so others take our packets as new. */
    val beaconSeq: Int,
    val eventSeq: Int,
    val mySos: Int?,
    val lastOpenedAt: Long,
) {
    companion object {
        /** Seq numbers sent after the last save are lost; jump this far ahead (well inside the 32767 "newer" window). */
        const val SEQ_RESUME_GAP = 1024

        /** A stable, non-secret id for the shelf: the first 8 bytes of a keyed hash of the secret, in hex. */
        fun idFor(secret: ByteArray): String =
            Crypto.hmac(secret, "lostlink-shelf-id".toByteArray()).copyOf(8).joinToString("") { "%02x".format(it) }
    }
}

data class ShelfState(val groups: List<GroupRecord>, val activeId: String?)

/** Port: where the shelf bytes live. The adapter must seal them (Keystore) and write atomically. */
interface ShelfStore {
    fun load(): ByteArray?
    fun save(bytes: ByteArray)
}

class MemShelfStore : ShelfStore {
    var bytes: ByteArray? = null
    override fun load() = bytes
    override fun save(bytes: ByteArray) { this.bytes = bytes.copyOf() }
}

/** The shelf rules. Every change is saved at once (power cuts: "degrade gracefully, never lose data"). */
class GroupShelf(private val clock: () -> Long, private val store: ShelfStore) {
    private val raw = runCatching { store.load() }
    private val loaded = raw.mapCatching { it?.let { b -> ShelfCodec.decode(b) } }

    /** True once this phone has ever saved a group (a file exists, even if now empty or unreadable): not a first run. */
    var everSaved: Boolean = raw.getOrNull() != null || raw.isFailure
        private set
    private var st: ShelfState = loaded.getOrNull() ?: ShelfState(emptyList(), null)

    /** False when the saved bytes could not be read (corrupt file or a key the Keystore lost): say so, never pretend. */
    val loadedCleanly: Boolean = loaded.isSuccess

    /** Live groups, most recently opened first. Expired groups are dropped (and saved) on every read. */
    fun list(): List<GroupRecord> { purgeExpired(); return st.groups.sortedByDescending { it.lastOpenedAt } }

    fun mostRecent(): GroupRecord? = list().firstOrNull()

    fun active(): GroupRecord? { purgeExpired(); return st.activeId?.let { id -> st.groups.firstOrNull { it.id == id } } }

    fun get(id: String): GroupRecord? = list().firstOrNull { it.id == id }

    /** Save (insert or update) a group; [activate] makes it the one on the air and stamps lastOpenedAt. */
    fun put(rec: GroupRecord, activate: Boolean = true) {
        val stamped = if (activate) rec.copy(lastOpenedAt = clock()) else rec
        st = ShelfState(st.groups.filterNot { it.id == rec.id } + stamped, if (activate) rec.id else st.activeId)
        save()
    }

    /** Nothing on the air (the group stays on the shelf). */
    fun deactivate() { if (st.activeId != null) { st = st.copy(activeId = null); save() } }

    /** Leave = forget: the record and its secret are gone from the disk. */
    fun forget(id: String) {
        st = ShelfState(st.groups.filterNot { it.id == id }, st.activeId.takeIf { it != id })
        save()
    }

    private fun purgeExpired() {
        val now = clock()
        val keep = st.groups.filter { it.expiresAtMs > now }
        if (keep.size != st.groups.size) {
            st = ShelfState(keep, st.activeId.takeIf { id -> keep.any { it.id == id } })
            save()
        }
    }

    private fun save() { store.save(ShelfCodec.encode(st)); everSaved = true }
}

/** Versioned binary form; no JSON library (Lean Machine: no extra dependency). */
object ShelfCodec {
    private const val MAGIC = 0x4C4C5348   // "LLSH"
    private const val VERSION = 1

    fun encode(s: ShelfState): ByteArray = ByteArrayOutputStream().also { bo ->
        DataOutputStream(bo).use { o ->
            o.writeInt(MAGIC); o.writeByte(VERSION)
            o.writeUTF(s.activeId ?: "")
            o.writeShort(s.groups.size)
            for (g in s.groups) {
                o.writeUTF(g.id); o.writeUTF(g.name)
                o.writeShort(g.secret.size); o.write(g.secret)
                o.writeInt(g.templateId); o.writeBoolean(g.templateKnown); o.writeLong(g.expiresAtMs)
                o.writeShort(g.myIdx); o.writeShort(g.leaderIdx); o.writeUTF(g.myName)
                o.writeUTF(g.spokenCode ?: ""); o.writeBoolean(g.canInvite); o.writeBoolean(g.paused)
                o.writeInt(g.beaconSeq); o.writeInt(g.eventSeq); o.writeInt(g.mySos ?: -1); o.writeLong(g.lastOpenedAt)
            }
        }
    }.toByteArray()

    fun decode(b: ByteArray): ShelfState = DataInputStream(ByteArrayInputStream(b)).use { i ->
        require(i.readInt() == MAGIC) { "not a shelf" }
        require(i.readUnsignedByte() == VERSION) { "unknown shelf version" }
        val active = i.readUTF().ifEmpty { null }
        val n = i.readUnsignedShort()
        val groups = List(n) {
            GroupRecord(
                id = i.readUTF(), name = i.readUTF(),
                secret = ByteArray(i.readUnsignedShort()).also { i.readFully(it) },
                templateId = i.readInt(), templateKnown = i.readBoolean(), expiresAtMs = i.readLong(),
                myIdx = i.readUnsignedShort(), leaderIdx = i.readUnsignedShort(), myName = i.readUTF(),
                spokenCode = i.readUTF().ifEmpty { null }, canInvite = i.readBoolean(), paused = i.readBoolean(),
                beaconSeq = i.readInt(), eventSeq = i.readInt(), mySos = i.readInt().takeIf { it >= 0 }, lastOpenedAt = i.readLong(),
            )
        }
        ShelfState(groups, active)
    }
}
