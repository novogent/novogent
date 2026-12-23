import EXUpdates
import ExpoModulesCore

private let addressKey = "com.novogent.update.address"
private let settledKey = "com.novogent.update.settled"
/// One name for every server, so that the app finds the code it has whichever server it follows.
private let scopeKey = "com.novogent.bot"
private let firstWaitMs = 8_000

public final class UpdateAddressModule: Module {
  public func definition() -> ModuleDefinition {
    Name("UpdateAddress")

    Function("get") { () -> String? in
      UserDefaults.standard.string(forKey: addressKey)
    }

    Function("set") { (address: String) in
      UserDefaults.standard.set(false, forKey: settledKey)
      UserDefaults.standard.set(address, forKey: addressKey)
    }

    Function("settle") {
      UserDefaults.standard.set(true, forKey: settledKey)
    }
  }
}

/// Runs before React Native starts, which is when expo-updates takes its configuration.
public final class UpdateAddressSubscriber: ExpoAppDelegateSubscriber {
  public func subscriberDidRegister() {
#if !DEBUG
    guard let address = UserDefaults.standard.string(forKey: addressKey) else { return }
    AppController.overrideConfiguration(configuration: [
      UpdatesConfig.EXUpdatesConfigUpdateUrlKey: address,
      UpdatesConfig.EXUpdatesConfigScopeKeyKey: scopeKey,
      UpdatesConfig.EXUpdatesConfigLaunchWaitMsKey:
        UserDefaults.standard.bool(forKey: settledKey) ? 0 : firstWaitMs
    ])
#endif
  }
}
