package pk.lostlink.app.air

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * L6 adapter for the Air port (ARCHITECTURE §2, door D4): BLE legacy advertising + scanning.
 * It moves sealed bytes in and out and knows nothing about groups, keys or packets.
 *
 * Advert layout: one Manufacturer Specific Data AD element = len(1) type(1) companyId(2) + 24 sealed bytes = 28 B.
 * Non-connectable, so Android adds no Flags AD (3 B), which leaves 3 B spare of the 31-byte legacy limit.
 * No device name, no TX power level: nothing that identifies the phone.
 *
 * Bluetooth off/on (field test R1/R3): Android drops our scanner and advertiser when Bluetooth goes off and never gives
 * them back. [watchBluetooth] resets both flags on OFF and restarts the scan on ON; [keepListening] (called every tick)
 * is the safety net, rate-limited under Android's 5-scan-starts-per-30-s rule. While Bluetooth is off [advertise]
 * skips quietly (counted, logged once per state change, not once a second).
 */
@SuppressLint("MissingPermission") // the caller checks the runtime permissions before start()
class BleAir(
    context: Context,
    private val onHeard: (bytes: ByteArray, rssi: Int, address: String) -> Unit,
    /** Called with the new Bluetooth state (true = on) after each change, on the [watchBluetooth] handler's thread. */
    private val onBluetooth: (Boolean) -> Unit = {},
    private val onLog: (String) -> Unit = {},
) {
    companion object {
        const val TAG = "LostLink"
        /** 0xFFFF = Bluetooth SIG ID reserved for testing. Replace with an assigned ID before any real release. */
        const val COMPANY_ID = 0xFFFF
        /** ≥ 7 s between scan starts keeps us at ≤ 5 per 30 s (Android silently ignores the 6th). */
        const val SCAN_RETRY_MS = 7_000L
        /** Some stacks downgrade a scan running > 30 min to "opportunistic"; restart before that. */
        const val SCAN_REFRESH_MS = 25 * 60_000L
    }

    private val appContext = context.applicationContext

    private val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
    private var advertising = false
    @Volatile var scanning = false; private set
    @Volatile var advFailures = 0; private set
    @Volatile var advStarts = 0; private set
    @Volatile var advOk = 0; private set
    /** Ticks with something to send while Bluetooth was off: nothing went on air. */
    @Volatile var advSkippedOff = 0; private set
    @Volatile var scanStarts = 0; private set
    @Volatile var lastAdvError: Int? = null; private set
    private var lastScanAttempt = 0L
    private var scanStartedAt = 0L
    private var receiver: BroadcastReceiver? = null

    val isEnabled: Boolean get() = adapter?.isEnabled == true

    private val advCallback = object : AdvertiseCallback() {
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings) { advOk++; lastAdvError = null }
        override fun onStartFailure(errorCode: Int) {
            advFailures++; lastAdvError = errorCode
            log("ADV_FAIL code=$errorCode (${advErrorName(errorCode)})")
        }
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) = deliver(result)
        override fun onBatchScanResults(results: MutableList<ScanResult>) = results.forEach(::deliver)
        override fun onScanFailed(errorCode: Int) {
            // 1 = SCAN_FAILED_ALREADY_STARTED: the stack still holds our callback, so we ARE listening.
            scanning = errorCode == SCAN_FAILED_ALREADY_STARTED
            log("SCAN_FAIL code=$errorCode${if (scanning) " (already started: still listening)" else ""}")
        }
    }

    private fun deliver(r: ScanResult) {
        val bytes = r.scanRecord?.getManufacturerSpecificData(COMPANY_ID) ?: return
        onHeard(bytes, r.rssi, r.device?.address ?: "?")
    }

    /** Replace what this phone is advertising (stop + start: works on every Android 8+ stack). */
    fun advertise(bytes: ByteArray) {
        if (!isEnabled) { advertising = false; advSkippedOff++; return }   // logged once by the state receiver
        val adv = adapter?.bluetoothLeAdvertiser ?: run { advFailures++; log("ADV_FAIL no advertiser (Bluetooth unsupported?)"); return }
        if (advertising) adv.stopAdvertising(advCallback)
        val settings = AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
            .setConnectable(false)
            .setTimeout(0)
            .build()
        val data = AdvertiseData.Builder()
            .setIncludeDeviceName(false)
            .setIncludeTxPowerLevel(false)
            .addManufacturerData(COMPANY_ID, bytes)
            .build()
        advStarts++
        adv.startAdvertising(settings, data, advCallback)
        advertising = true
    }

    fun startScan() {
        if (scanning) return
        lastScanAttempt = SystemClock.elapsedRealtime()
        if (!isEnabled) return
        val scanner = adapter?.bluetoothLeScanner ?: run { log("SCAN_FAIL no scanner"); return }
        val filter = ScanFilter.Builder().setManufacturerData(COMPANY_ID, ByteArray(0)).build()
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES)
            .setMatchMode(ScanSettings.MATCH_MODE_AGGRESSIVE)
            .setNumOfMatches(ScanSettings.MATCH_NUM_MAX_ADVERTISEMENT)
            .setReportDelay(0)
            .build()
        val r = runCatching { scanner.startScan(listOf(filter), settings, scanCallback) }
        if (r.isFailure) { log("SCAN_FAIL ${r.exceptionOrNull()}"); return }
        scanning = true; scanStarts++; scanStartedAt = lastScanAttempt
        log("scan started (company 0x%04X, low latency, start #$scanStarts)".format(COMPANY_ID))
    }

    /**
     * Safety net, call every tick: Bluetooth on but not listening → start the scan again (at most every
     * [SCAN_RETRY_MS]); listening for [SCAN_REFRESH_MS] → stop + start so no stack quietly downgrades it.
     */
    fun keepListening() {
        if (!isEnabled) return
        val now = SystemClock.elapsedRealtime()
        if (scanning && now - scanStartedAt >= SCAN_REFRESH_MS && now - lastScanAttempt >= SCAN_RETRY_MS) {
            runCatching { adapter?.bluetoothLeScanner?.stopScan(scanCallback) }
            scanning = false
            log("scan refresh after ${(now - scanStartedAt) / 60_000} min")
        }
        if (!scanning && now - lastScanAttempt >= SCAN_RETRY_MS) startScan()
    }

    /** Listen for Bluetooth on/off; callbacks run on [handler] (the core thread for the node). */
    fun watchBluetooth(handler: Handler) {
        if (receiver != null) return
        val r = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                when (i.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1)) {
                    BluetoothAdapter.STATE_TURNING_OFF -> { scanning = false; advertising = false }
                    BluetoothAdapter.STATE_OFF -> {
                        scanning = false; advertising = false   // Android dropped both; nothing to stop
                        log("Bluetooth OFF: not broadcasting, not listening"); onBluetooth(false)
                    }
                    BluetoothAdapter.STATE_ON -> {
                        log("Bluetooth ON: listening again")
                        scanning = false; lastScanAttempt = 0L   // a fresh adapter: start now, not after the retry wait
                        startScan(); onBluetooth(true)
                    }
                }
            }
        }
        ContextCompat.registerReceiver(appContext, r, IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), null, handler,
            ContextCompat.RECEIVER_NOT_EXPORTED)   // system broadcasts still arrive
        receiver = r
    }

    fun stop() {
        receiver?.let { runCatching { appContext.unregisterReceiver(it) } }; receiver = null
        runCatching { if (advertising) adapter?.bluetoothLeAdvertiser?.stopAdvertising(advCallback) }
        runCatching { if (scanning) adapter?.bluetoothLeScanner?.stopScan(scanCallback) }
        advertising = false; scanning = false
        log("stopped")
    }

    private fun log(msg: String) { Log.i(TAG, msg); onLog(msg) }

    private fun advErrorName(code: Int) = when (code) {
        AdvertiseCallback.ADVERTISE_FAILED_DATA_TOO_LARGE -> "DATA_TOO_LARGE"
        AdvertiseCallback.ADVERTISE_FAILED_TOO_MANY_ADVERTISERS -> "TOO_MANY_ADVERTISERS"
        AdvertiseCallback.ADVERTISE_FAILED_ALREADY_STARTED -> "ALREADY_STARTED"
        AdvertiseCallback.ADVERTISE_FAILED_INTERNAL_ERROR -> "INTERNAL_ERROR"
        AdvertiseCallback.ADVERTISE_FAILED_FEATURE_UNSUPPORTED -> "FEATURE_UNSUPPORTED"
        else -> "?"
    }
}
