package pk.lostlink.app.air

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.util.Log

/**
 * L6 adapter for the Air port (ARCHITECTURE §2, door D4): BLE legacy advertising + scanning.
 * It moves sealed bytes in and out and knows nothing about groups, keys or packets.
 *
 * Advert layout: one Manufacturer Specific Data AD element = len(1) type(1) companyId(2) + 24 sealed bytes = 28 B.
 * Non-connectable, so Android adds no Flags AD (3 B), which leaves 3 B spare of the 31-byte legacy limit.
 * No device name, no TX power level: nothing that identifies the phone.
 */
@SuppressLint("MissingPermission") // the caller checks the runtime permissions before start()
class BleAir(
    context: Context,
    private val onHeard: (bytes: ByteArray, rssi: Int, address: String) -> Unit,
    private val onLog: (String) -> Unit = {},
) {
    companion object {
        const val TAG = "LostLink"
        /** 0xFFFF = Bluetooth SIG ID reserved for testing. Replace with an assigned ID before any real release. */
        const val COMPANY_ID = 0xFFFF
    }

    private val adapter = (context.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
    private var advertising = false
    private var scanning = false
    @Volatile var advFailures = 0; private set
    @Volatile var lastAdvError: Int? = null; private set

    val isEnabled: Boolean get() = adapter?.isEnabled == true

    private val advCallback = object : AdvertiseCallback() {
        override fun onStartSuccess(settingsInEffect: AdvertiseSettings) { lastAdvError = null }
        override fun onStartFailure(errorCode: Int) {
            advFailures++; lastAdvError = errorCode
            log("ADV_FAIL code=$errorCode (${advErrorName(errorCode)})")
        }
    }

    private val scanCallback = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) = deliver(result)
        override fun onBatchScanResults(results: MutableList<ScanResult>) = results.forEach(::deliver)
        override fun onScanFailed(errorCode: Int) { scanning = false; log("SCAN_FAIL code=$errorCode") }
    }

    private fun deliver(r: ScanResult) {
        val bytes = r.scanRecord?.getManufacturerSpecificData(COMPANY_ID) ?: return
        onHeard(bytes, r.rssi, r.device?.address ?: "?")
    }

    /** Replace what this phone is advertising (stop + start: works on every Android 8+ stack). */
    fun advertise(bytes: ByteArray) {
        val adv = adapter?.bluetoothLeAdvertiser ?: run { log("ADV_FAIL no advertiser (Bluetooth off or unsupported)"); return }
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
        adv.startAdvertising(settings, data, advCallback)
        advertising = true
    }

    fun startScan() {
        if (scanning) return
        val scanner = adapter?.bluetoothLeScanner ?: run { log("SCAN_FAIL no scanner (Bluetooth off?)"); return }
        val filter = ScanFilter.Builder().setManufacturerData(COMPANY_ID, ByteArray(0)).build()
        val settings = ScanSettings.Builder()
            .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY)
            .setCallbackType(ScanSettings.CALLBACK_TYPE_ALL_MATCHES)
            .setMatchMode(ScanSettings.MATCH_MODE_AGGRESSIVE)
            .setNumOfMatches(ScanSettings.MATCH_NUM_MAX_ADVERTISEMENT)
            .setReportDelay(0)
            .build()
        scanner.startScan(listOf(filter), settings, scanCallback)
        scanning = true
        log("scan started (company 0x%04X, low latency)".format(COMPANY_ID))
    }

    fun stop() {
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
