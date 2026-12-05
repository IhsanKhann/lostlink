package pk.lostlink.app.node

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Log
import pk.lostlink.core.domain.ShelfStore
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * L6 adapter for the [ShelfStore] port (Gate 4.1 + 4.2).
 *
 * The whole shelf, group secrets included, is sealed with AES-256-GCM under a key that lives in the Android Keystore
 * and never leaves it, so no secret is ever on disk in plaintext. File = 12-byte IV ‖ ciphertext+tag.
 * [AtomicFile] keeps the old copy until the new one is complete: a power cut mid-write loses nothing.
 * If the Keystore key is gone (app data cleared, device reset), [load] throws and the shelf reports it honestly.
 */
class KeystoreShelfStore(context: Context) : ShelfStore {
    private val file = AtomicFile(File(context.filesDir, "shelf.bin"))

    override fun load(): ByteArray? {
        if (!file.baseFile.exists()) return null
        val blob = file.readFully()
        require(blob.size > IV_LEN) { "shelf file too short" }
        val c = Cipher.getInstance(TRANSFORM)
        c.init(Cipher.DECRYPT_MODE, key(create = false) ?: error("shelf key missing"), GCMParameterSpec(128, blob, 0, IV_LEN))
        return c.doFinal(blob, IV_LEN, blob.size - IV_LEN)
    }

    override fun save(bytes: ByteArray) {
        val c = Cipher.getInstance(TRANSFORM)
        c.init(Cipher.ENCRYPT_MODE, key(create = true)!!)          // the Keystore picks a fresh random IV
        val sealed = c.iv + c.doFinal(bytes)
        val out = file.startWrite()
        try { out.write(sealed); file.finishWrite(out) }
        catch (e: Exception) { file.failWrite(out); Log.e(TAG, "shelf save failed: ${e.message}"); throw e }
    }

    private fun key(create: Boolean): SecretKey? {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getEntry(ALIAS, null) as? KeyStore.SecretKeyEntry)?.let { return it.secretKey }
        if (!create) return null
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build())
        }.generateKey()
    }

    private companion object {
        const val TAG = "LostLink"
        const val ALIAS = "lostlink-shelf-v1"
        const val TRANSFORM = "AES/GCM/NoPadding"
        const val IV_LEN = 12
    }
}
