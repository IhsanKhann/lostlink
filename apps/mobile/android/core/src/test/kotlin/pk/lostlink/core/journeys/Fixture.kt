package pk.lostlink.core.journeys

import pk.lostlink.core.domain.Fix
import pk.lostlink.core.domain.Geo
import pk.lostlink.core.domain.Template
import pk.lostlink.core.domain.Templates
import pk.lostlink.core.services.Invite
import pk.lostlink.core.services.Result
import pk.lostlink.core.sim.SimAir
import pk.lostlink.core.sim.SimPhone

/** Faisal Mosque lawn — a fixed origin for simulated (test-only) positions. */
val BASE: Fix = Fix.of(33.7295, 73.0372, 5)

fun <T> Result<T>.ok(): T = when (this) {
    is Result.Ok -> value
    is Result.Refused -> throw AssertionError("refused: $code")
}

/** First label creates the group; the rest join by QR. Each phone stands 20 m further east. */
fun SimAir.group(template: Template = Templates.TRIP, vararg labels: String): Invite {
    val creator = phone(labels[0]).also { it.fix = BASE }
    val invite = creator.node.createGroup("Family", template, labels[0]).ok()
    labels.drop(1).forEachIndexed { i, l ->
        val p = phone(l)
        p.fix = Geo.offset(BASE, 20.0 * (i + 1), 90.0)
        p.node.joinByQr(invite.qr, l).ok()
    }
    return invite
}

fun SimPhone.sees(other: SimPhone) = node.roster().any { it.idx == other.idx }
fun SimPhone.member(other: SimPhone) = node.roster().first { it.idx == other.idx }

/** Run until every listed phone has every other in its roster. */
fun SimAir.warmUp(vararg labels: String, max: Int = 300) =
    stepUntil(max) { labels.all { a -> labels.all { b -> a == b || this[a].sees(this[b]) } } }
