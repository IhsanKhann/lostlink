package pk.lostlink.core.sim

import pk.lostlink.core.domain.Fix
import pk.lostlink.core.services.LostLinkNode
import pk.lostlink.core.services.Outcome
import pk.lostlink.core.services.Position
import java.util.Random

/** Test clock shared by every simulated phone. */
class FakeClock(var nowMs: Long = 1_796_000_000_000L) { fun advance(ms: Long) { nowMs += ms } }

/** One simulated phone: a real [LostLinkNode] with fake position / battery and its own seeded RNG. */
class SimPhone(val label: String, clock: FakeClock, seed: Long) {
    var fix: Fix? = null
    var battery = 80
    val node = LostLinkNode({ clock.nowMs }, { fix?.let { Position(it, clock.nowMs) } }, { battery }, Random(seed))
    val sent = ArrayList<ByteArray>()
    val outcomes = HashMap<Outcome, Int>()
    val idx: Int get() = node.group()!!.myIdx
}

/**
 * TEST ADAPTER ONLY (CLAUDE.md): N phones + a range graph (who hears whom).
 * Each [step]: the clock advances 1 s, every phone ticks once, and all bytes are delivered to the in-range phones.
 * Never used in the app, the demo or the video.
 */
class SimAir(val clock: FakeClock = FakeClock(), private val stepMs: Long = 1000) {
    val phones = LinkedHashMap<String, SimPhone>()
    private val links = HashSet<Set<String>>()
    private var seed = 1L

    fun phone(label: String): SimPhone = phones.getOrPut(label) { SimPhone(label, clock, seed++ * 7919) }
    operator fun get(label: String) = phones.getValue(label)

    fun link(a: String, b: String) { links += setOf(a, b) }
    fun unlink(a: String, b: String) { links -= setOf(a, b) }
    fun isolate(a: String) { links.removeAll { a in it } }
    /** a–b–c–… in a line, nobody else in range. */
    fun line(vararg labels: String) = labels.toList().zipWithNext().forEach { (a, b) -> link(a, b) }
    fun all(vararg labels: String) { for (i in labels.indices) for (j in i + 1 until labels.size) link(labels[i], labels[j]) }
    fun inRange(a: String, b: String) = setOf(a, b) in links

    fun step(n: Int = 1) = repeat(n) {
        clock.advance(stepMs)
        val out = phones.values.mapNotNull { p -> p.node.tick()?.let { p to it } }
        for ((from, bytes) in out) {
            from.sent += bytes
            for (to in phones.values) if (to !== from && inRange(from.label, to.label)) {
                val o = to.node.onHeard(bytes)
                to.outcomes.merge(o, 1, Int::plus)
            }
        }
    }

    /** Step until [cond] is true; returns the steps taken, or fails after [max]. */
    fun stepUntil(max: Int = 200, cond: () -> Boolean): Int {
        for (i in 1..max) { step(); if (cond()) return i }
        throw AssertionError("condition not met within $max steps")
    }
}
