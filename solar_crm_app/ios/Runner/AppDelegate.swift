import Flutter
import UIKit

@main
@objc class AppDelegate: FlutterAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)
    if let controller = window?.rootViewController as? FlutterViewController {
      let channel = FlutterMethodChannel(name: "solops/customer_exports", binaryMessenger: controller.binaryMessenger)
      channel.setMethodCallHandler { call, result in
        guard call.method == "save", let args = call.arguments as? [String: Any],
              let bytes = args["bytes"] as? FlutterStandardTypedData,
              let name = args["name"] as? String else {
          result(FlutterMethodNotImplemented); return
        }
        do {
          let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + "-" + URL(fileURLWithPath: name).lastPathComponent)
          try bytes.data.write(to: file, options: .atomic)
          let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
          share.popoverPresentationController?.sourceView = controller.view
          share.popoverPresentationController?.sourceRect = CGRect(x: controller.view.bounds.midX, y: controller.view.bounds.midY, width: 1, height: 1)
          share.completionWithItemsHandler = { _, completed, _, error in
            try? FileManager.default.removeItem(at: file)
            if let error = error { result(FlutterError(code: "EXPORT_FAILED", message: error.localizedDescription, details: nil)) }
            else if completed { result(true) }
            else { result(FlutterError(code: "CANCELLED", message: "Export cancelled.", details: nil)) }
          }
          controller.present(share, animated: true)
        } catch { result(FlutterError(code: "EXPORT_FAILED", message: error.localizedDescription, details: nil)) }
      }
    }
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}
