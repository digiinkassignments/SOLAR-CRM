package cloud.solops.solar_crm_app

import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel
import android.app.Activity
import android.content.Intent

class MainActivity : FlutterActivity() {
    private var pendingExport: MethodChannel.Result? = null
    private var exportBytes: ByteArray? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "solops/customer_exports")
            .setMethodCallHandler { call, result ->
                if (call.method != "save") { result.notImplemented(); return@setMethodCallHandler }
                if (pendingExport != null) { result.error("BUSY", "Finish the current export first.", null); return@setMethodCallHandler }
                val bytes = call.argument<ByteArray>("bytes")
                if (bytes == null) { result.error("EMPTY", "Export content missing.", null); return@setMethodCallHandler }
                exportBytes = bytes
                pendingExport = result
                try {
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = call.argument<String>("mime") ?: "application/octet-stream"
                        putExtra(Intent.EXTRA_TITLE, call.argument<String>("name") ?: "customer-export.zip")
                    }
                    startActivityForResult(intent, 4312)
                } catch (e: Exception) {
                    exportBytes = null; pendingExport = null
                    result.error("EXPORT_FAILED", e.message, null)
                }
            }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != 4312) return
        val result = pendingExport ?: return
        val bytes = exportBytes
        pendingExport = null; exportBytes = null
        if (resultCode != Activity.RESULT_OK || data?.data == null || bytes == null) {
            result.error("CANCELLED", "Export cancelled.", null); return
        }
        try {
            val output = contentResolver.openOutputStream(data.data!!)
                ?: throw IllegalStateException("Could not open selected destination.")
            output.use { it.write(bytes) }
            result.success(true)
        } catch (e: Exception) { result.error("EXPORT_FAILED", e.message, null) }
    }
}
