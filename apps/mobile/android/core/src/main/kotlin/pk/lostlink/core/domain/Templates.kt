package pk.lostlink.core.domain

/**
 * Templates are DATA (POS "units as data" rule): one engine, many journeys.
 * Labels live in the UI catalogues (ur / en / roman-ur) keyed by [Action.key] — no UI text here.
 */
enum class Priority { INFO, NEEDS_REPLY, URGENT }
enum class ActionKind { STATUS, POINT, TIME, ROLLCALL, ASK, SOS }

data class Action(val id: Int, val key: String, val kind: ActionKind, val priority: Priority)

data class Template(
    val id: Int,
    val key: String,
    val separationMin: Int,      // alert when a member is unheard this long
    val radiusM: Int,            // alert when a member is farther than this (0 = off)
    val actions: List<Action>,
) {
    fun action(id: Int): Action? = actions.firstOrNull { it.id == id }
}

object Templates {
    // Shared actions keep the same id in every template so ACKs and logs read the same everywhere.
    val SOS = Action(1, "sos", ActionKind.SOS, Priority.URGENT)
    val HEADCOUNT = Action(2, "headcount", ActionKind.ROLLCALL, Priority.NEEDS_REPLY)
    val MEET = Action(3, "meetup", ActionKind.POINT, Priority.NEEDS_REPLY)
    val SAFE = Action(4, "safe", ActionKind.STATUS, Priority.INFO)
    val LEAVING = Action(5, "leaving", ActionKind.TIME, Priority.NEEDS_REPLY)

    val TRIP = Template(1, "trip", separationMin = 5, radiusM = 500, actions = listOf(
        LEAVING, MEET, Action(10, "gather", ActionKind.POINT, Priority.NEEDS_REPLY), HEADCOUNT,
        Action(11, "rest", ActionKind.TIME, Priority.INFO), Action(12, "wait", ActionKind.STATUS, Priority.INFO),
        Action(13, "late", ActionKind.STATUS, Priority.INFO), SOS))

    val EVENT = Template(2, "event", separationMin = 3, radiusM = 150, actions = listOf(
        Action(20, "together", ActionKind.STATUS, Priority.NEEDS_REPLY), Action(21, "landmark", ActionKind.POINT, Priority.NEEDS_REPLY),
        Action(22, "child", ActionKind.ASK, Priority.URGENT), SAFE, Action(23, "water", ActionKind.POINT, Priority.INFO),
        Action(24, "home", ActionKind.TIME, Priority.NEEDS_REPLY), HEADCOUNT, SOS))

    val SCHOOL = Template(3, "school", separationMin = 3, radiusM = 200, actions = listOf(
        Action(30, "lineup", ActionKind.POINT, Priority.NEEDS_REPLY), HEADCOUNT,
        Action(31, "buddy", ActionKind.ROLLCALL, Priority.NEEDS_REPLY), LEAVING, Action(32, "teacher", ActionKind.POINT, Priority.INFO), SOS))

    val RESCUE = Template(4, "rescue", separationMin = 5, radiusM = 0, actions = listOf(
        SOS, SAFE, Action(40, "medical", ActionKind.ASK, Priority.URGENT), Action(41, "trapped", ActionKind.ASK, Priority.URGENT),
        Action(42, "hazard", ActionKind.POINT, Priority.NEEDS_REPLY), Action(43, "evac", ActionKind.POINT, Priority.URGENT),
        Action(44, "supplies", ActionKind.ASK, Priority.NEEDS_REPLY), Action(45, "coming", ActionKind.STATUS, Priority.NEEDS_REPLY)))

    val CONVOY = Template(5, "convoy", separationMin = 4, radiusM = 2000, actions = listOf(
        Action(50, "stop", ActionKind.POINT, Priority.NEEDS_REPLY), Action(51, "fuel", ActionKind.POINT, Priority.INFO),
        Action(52, "slow", ActionKind.STATUS, Priority.NEEDS_REPLY), Action(53, "breakdown", ActionKind.POINT, Priority.URGENT),
        Action(54, "waiting", ActionKind.POINT, Priority.INFO), SOS))

    val ALL = listOf(TRIP, EVENT, SCHOOL, RESCUE, CONVOY)
    fun byId(id: Int): Template = ALL.firstOrNull { it.id == id } ?: TRIP
    fun byKey(key: String): Template = ALL.firstOrNull { it.key == key } ?: TRIP
}
