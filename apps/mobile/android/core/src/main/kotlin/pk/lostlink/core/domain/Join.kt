package pk.lostlink.core.domain

import java.net.URLDecoder
import java.net.URLEncoder
import java.util.Random
import java.util.Base64

/**
 * Two ways in, both offline (BRIEF D7):
 *  - QR: carries the full 128-bit secret (strongest; families).
 *  - Spoken code: 3 words + 2 digits, turned into the secret with PBKDF2 salted by the group name (announcements).
 *    128 words → 3×7 bits + ~6.6 bits ≈ 27.6 bits. Overheard codes let anyone join — but every joiner is visible to all
 *    (symmetric roster) and the leader can close joining. Disclosed on the limits slide.
 */
object SpokenCode {
    /** 128 short Roman-Urdu words, easy to say on a loudspeaker. Reviewed for offensive words: none intended. */
    val WORDS: List<String> = """
        aasman chai patang chand suraj tara badal barish hawa pani dariya pahar jungle phool patta
        darakht seb aam kela anaar angoor tarbooz gajar aloo tamatar piyaz roti chawal daal doodh
        lassi shehad cheeni namak mirch haldi kitab qalam kaghaz basta kursi mez darwaza khirki
        chabi taala ghari chashma topi joota mozay chadar takia kambal diya chiragh lalten rassi
        balti lota kashti gaari cycle rail jahaz pul sarak gali bazaar masjid school bagh maidan
        shehar gaon nehar kuan khet bakri gaaye bhains ghora oont hiran sher cheetah bandar
        tota maina bulbul kabootar morni machli titli makhi chiri baaz uqaab hathi khargosh billi
        kutta lomri bhalu sona chandi lohay heera moti neela peela laal hara safaid kaala gulabi
        ek do teen char paanch chay saat aath nau das sau hazar
    """.trim().split(Regex("\\s+"))

    init { require(WORDS.size == 128 && WORDS.toSet().size == 128) { "word list must be 128 unique words, is ${WORDS.size}" } }

    /** 3 words + 2 digits 00..99: 128³ × 100 ≈ 2.1e8 codes ≈ 27.6 bits. [rng] is injected. */
    fun generate(rng: Random): String =
        (List(3) { WORDS[rng.nextInt(WORDS.size)] } + "%02d".format(rng.nextInt(100))).joinToString(" ")

    /** Lower-case, single spaces, separators removed. Returns null if it is not 3 known words + 2 digits. */
    fun normalize(input: String): String? {
        val parts = input.lowercase().replace(Regex("[·.,\\-_/]"), " ").trim().split(Regex("\\s+"))
        if (parts.size != 4) return null
        if (parts.take(3).any { it !in WORDS }) return null
        if (!parts[3].matches(Regex("\\d{2}"))) return null
        return parts.joinToString(" ")
    }

    /**
     * Field test R7: a one-letter typo ("goan" for "gaon") must get a hint, not a bare BAD_CODE.
     * The closest list word within 2 edits, or null when none is that close or two words tie (never guess).
     */
    fun nearest(word: String): String? {
        val w = word.lowercase().trim()
        if (w in WORDS) return w
        val scored = WORDS.map { it to editDistance(w, it) }.filter { it.second <= 2 }.sortedBy { it.second }
        if (scored.isEmpty()) return null
        return if (scored.size > 1 && scored[1].second == scored[0].second) null else scored[0].first
    }

    /** The first three words that are NOT list words, each with its hint (null = no close word). */
    fun unknownWords(input: String): List<Pair<String, String?>> =
        input.lowercase().replace(Regex("[·.,\\-_/]"), " ").trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.take(3)
            .filter { it !in WORDS }.map { it to nearest(it) }

    /** Levenshtein with adjacent transposition (optimal string alignment): "goan" → "gaon" is 1 edit. */
    internal fun editDistance(a: String, b: String): Int {
        val d = Array(a.length + 1) { IntArray(b.length + 1) }
        for (i in 0..a.length) d[i][0] = i
        for (j in 0..b.length) d[0][j] = j
        for (i in 1..a.length) for (j in 1..b.length) {
            val cost = if (a[i - 1] == b[j - 1]) 0 else 1
            d[i][j] = minOf(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
            if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1]) d[i][j] = minOf(d[i][j], d[i - 2][j - 2] + 1)
        }
        return d[a.length][b.length]
    }
}

/** QR payload: lostlink://join?v=1&g=<group name>&k=<secret b64url>&t=<template id>&x=<expires epoch min> */
data class JoinQr(val groupName: String, val secret: ByteArray, val templateId: Int, val expiresAtEpochMin: Long) {
    fun encode(): String = "lostlink://join?v=1&g=" + URLEncoder.encode(groupName, "UTF-8") +
        "&k=" + Base64.getUrlEncoder().withoutPadding().encodeToString(secret) + "&t=$templateId&x=$expiresAtEpochMin"

    override fun equals(other: Any?) = other is JoinQr && other.groupName == groupName && other.secret.contentEquals(secret) &&
        other.templateId == templateId && other.expiresAtEpochMin == expiresAtEpochMin
    override fun hashCode() = groupName.hashCode()

    companion object {
        fun decode(uri: String): JoinQr? = runCatching {
            if (!uri.startsWith("lostlink://join?")) return null
            val q = uri.substringAfter('?').split('&').associate { it.substringBefore('=') to it.substringAfter('=') }
            if (q["v"] != "1") return null
            JoinQr(URLDecoder.decode(q.getValue("g"), "UTF-8"), Base64.getUrlDecoder().decode(q.getValue("k")),
                q.getValue("t").toInt(), q.getValue("x").toLong()).takeIf { it.secret.size == GroupKeys.SECRET_BYTES }
        }.getOrNull()
    }
}
