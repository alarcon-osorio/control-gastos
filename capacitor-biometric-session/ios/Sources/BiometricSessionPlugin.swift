import Capacitor
import LocalAuthentication
import Security

@objc(BiometricSessionPlugin)
public final class BiometricSessionPlugin: CAPPlugin, CAPBridgedPlugin {
    private struct Tokens: Codable {
        let accessToken: String
        let refreshToken: String
    }

    private let service = "com.alarconosorio.gastos.sesion"
    private let account = "usuario"
    private let enabledKey = "gastos:sesionBiometrica"
    private let motivo = "Desbloquea Gastos con Face ID"

    public let identifier = "BiometricSessionPlugin"
    public let jsName = "BiometricSession"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hasSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSession", returnType: CAPPluginReturnPromise),
    ]

    private var consultaBase: [CFString: Any] {
        [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: account,
        ]
    }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["value": Self.biometriaDisponible()])
    }

    @objc func hasSession(_ call: CAPPluginCall) {
        call.resolve(["value": UserDefaults.standard.bool(forKey: enabledKey)])
    }

    @objc func saveSession(_ call: CAPPluginCall) {
        guard let accessToken = call.getString("accessToken"), !accessToken.isEmpty,
              let refreshToken = call.getString("refreshToken"), !refreshToken.isEmpty else {
            call.reject("Faltan tokens para guardar la sesión biométrica.")
            return
        }
        guard Self.biometriaDisponible() else {
            call.reject("Face ID no está disponible en este dispositivo.")
            return
        }
        guard let datos = try? JSONEncoder().encode(Tokens(accessToken: accessToken, refreshToken: refreshToken)),
              let control = SecAccessControlCreateWithFlags(
                nil,
                kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
                [.biometryCurrentSet],
                nil
              ) else {
            call.reject("No se pudo preparar la sesión biométrica.")
            return
        }

        limpiar()
        var consulta = consultaBase
        consulta[kSecValueData] = datos
        consulta[kSecAttrAccessControl] = control
        guard SecItemAdd(consulta as CFDictionary, nil) == errSecSuccess else {
            call.reject("No se pudo guardar la sesión biométrica.")
            return
        }
        UserDefaults.standard.set(true, forKey: enabledKey)
        call.resolve(["value": true])
    }

    @objc func readSession(_ call: CAPPluginCall) {
        guard UserDefaults.standard.bool(forKey: enabledKey) else {
            call.reject("No hay una sesión biométrica guardada.")
            return
        }

        let contexto = LAContext()
        contexto.localizedFallbackTitle = "Usar contraseña"
        var error: NSError?
        guard contexto.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error) else {
            call.reject(error?.localizedDescription ?? "Face ID no está disponible.")
            return
        }

        contexto.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: motivo) { autenticado, error in
            DispatchQueue.main.async {
                guard autenticado else {
                    call.reject(error?.localizedDescription ?? "Face ID no se pudo completar.")
                    return
                }
                var consulta = self.consultaBase
                consulta[kSecReturnData] = true
                consulta[kSecMatchLimit] = kSecMatchLimitOne
                consulta[kSecUseAuthenticationContext] = contexto
                consulta[kSecUseAuthenticationUI] = kSecUseAuthenticationUISkip

                var resultado: CFTypeRef?
                guard SecItemCopyMatching(consulta as CFDictionary, &resultado) == errSecSuccess,
                      let datos = resultado as? Data,
                      let tokens = try? JSONDecoder().decode(Tokens.self, from: datos) else {
                    self.limpiar()
                    call.reject("La sesión biométrica dejó de ser válida. Vuelve a iniciar sesión.")
                    return
                }
                call.resolve([
                    "accessToken": tokens.accessToken,
                    "refreshToken": tokens.refreshToken,
                ])
            }
        }
    }

    @objc func clearSession(_ call: CAPPluginCall) {
        limpiar()
        call.resolve(["value": true])
    }

    private func limpiar() {
        SecItemDelete(consultaBase as CFDictionary)
        UserDefaults.standard.removeObject(forKey: enabledKey)
    }

    private static func biometriaDisponible() -> Bool {
        var error: NSError?
        return LAContext().canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
    }
}
