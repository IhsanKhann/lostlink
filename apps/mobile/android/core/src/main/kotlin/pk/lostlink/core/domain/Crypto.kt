package pk.lostlink.core.domain

import java.util.Random
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.IvParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Group keys, all derived from one 16-byte group secret (QR) or from a spoken code (PBKDF2).
 * Only javax.crypto — no extra dependency (Lean Machine).
 */
class GroupKeys private constructor(val secret: ByteArray) {
    val kEnc: ByteArray = Crypto.hkdf(secret, "lostlink/enc", 16)
    val kMac: ByteArray = Crypto.hkdf(secret, "lostlink/mac", 32)
    val kTag: ByteArray = Crypto.hkdf(secret, "lostlink/tag", 32)
    val kIv: ByteArray = Crypto.hkdf(secret, "lostlink/iv", 32)

    companion object {
        const val SECRET_BYTES = 16
        fun fromSecret(secret: ByteArray): GroupKeys {
            require(secret.size == SECRET_BYTES) { "group secret must be $SECRET_BYTES bytes" }
            return GroupKeys(secret.copyOf())
        }
        /** [rng] is injected (SecureRandom in production, seeded Random in tests) — the domain never creates one. */
        fun random(rng: Random): GroupKeys =
            fromSecret(ByteArray(SECRET_BYTES).also(rng::nextBytes))
    }
}

object Crypto {
    fun hmac(key: ByteArray, vararg parts: ByteArray): ByteArray {
        val mac = Mac.getInstance("HmacSHA256")
        mac.init(SecretKeySpec(key, "HmacSHA256"))
        parts.forEach(mac::update)
        return mac.doFinal()
    }

    /** HKDF-SHA256 with an all-zero salt; one block is enough for ≤ 32 bytes. */
    fun hkdf(ikm: ByteArray, info: String, len: Int): ByteArray {
        require(len <= 32)
        val prk = hmac(ByteArray(32), ikm)
        return hmac(prk, info.toByteArray(), byteArrayOf(1)).copyOf(len)
    }

    fun aesCtr(key: ByteArray, iv16: ByteArray, data: ByteArray): ByteArray {
        val c = Cipher.getInstance("AES/CTR/NoPadding")
        c.init(Cipher.ENCRYPT_MODE, SecretKeySpec(key, "AES"), IvParameterSpec(iv16))
        return c.doFinal(data)
    }

    /** Spoken code → 16-byte group secret. Salted with the group name so one code can't be reused across groups. */
    fun secretFromCode(normalizedCode: String, groupName: String, iterations: Int = 120_000): ByteArray {
        val spec = PBEKeySpec(normalizedCode.toCharArray(), "lostlink|${groupName.trim().lowercase()}".toByteArray(), iterations, 128)
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    }

    fun constantTimeEquals(a: ByteArray, b: ByteArray): Boolean {
        if (a.size != b.size) return false
        var r = 0
        for (i in a.indices) r = r or (a[i].toInt() xor b[i].toInt())
        return r == 0
    }
}
