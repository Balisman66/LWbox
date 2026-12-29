import UIKit
import WebKit

/// Landscape-only fullscreen WKWebView controller hosting LWbox over the local HTTP server.
final class GameViewController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var webView: WKWebView!
    private var server: LocalWebServer?
    private weak var popupController: UIViewController?
    private var errorOverlay: UIView?
    private let serverPort: UInt16 = {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "GameServerPort") as? NSNumber {
            let value = raw.intValue
            if value > 0 && value <= 65535 {
                return UInt16(value)
            }
        }
        return 4173
    }()

    // Match the game's bright sky-blue theme (#5fb4ee)
    private let skyColor = UIColor(red: 95 / 255, green: 180 / 255, blue: 238 / 255, alpha: 1)

    override var prefersStatusBarHidden: Bool { true }
    override var prefersHomeIndicatorAutoHidden: Bool { true }
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
    override var shouldAutorotate: Bool { true }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .landscape }
    override var preferredInterfaceOrientationForPresentation: UIInterfaceOrientation { .landscapeRight }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = skyColor
        setupWebView()
        observeLifecycle()
        startServerAndLoad()
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        server?.stop()
    }

    private func setupWebView() {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = true
        config.websiteDataStore = .default()

        let disableSelectionJS = """
        (function() {
          var style = document.createElement('style');
          style.textContent = 'html, body, *, *::before, *::after { -webkit-user-select: none !important; user-select: none !important; -webkit-touch-callout: none !important; -webkit-tap-highlight-color: transparent !important; } input, textarea, select { -webkit-user-select: text !important; user-select: text !important; -webkit-touch-callout: default !important; } img { -webkit-user-drag: none !important; }';
          document.documentElement.appendChild(style);
          function isEditable(el) {
            if (!el) return false;
            var tag = (el.tagName || '').toLowerCase();
            return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
          }
          document.addEventListener('contextmenu', function(e) {
            if (!isEditable(e.target)) e.preventDefault();
          }, { capture: true, passive: false });
          document.addEventListener('selectstart', function(e) {
            if (!isEditable(e.target)) e.preventDefault();
          }, { capture: true, passive: false });
          document.addEventListener('dragstart', function(e) {
            if (!isEditable(e.target)) e.preventDefault();
          }, { capture: true, passive: false });
        })();
        """
        let userScript = WKUserScript(source: disableSelectionJS, injectionTime: .atDocumentStart, forMainFrameOnly: false)
        config.userContentController.addUserScript(userScript)

        let wv = WKWebView(frame: .zero, configuration: config)
        wv.translatesAutoresizingMaskIntoConstraints = false
        wv.navigationDelegate = self
        wv.uiDelegate = self
        wv.backgroundColor = skyColor
        wv.isOpaque = true
        wv.scrollView.backgroundColor = skyColor
        wv.scrollView.bounces = false
        wv.scrollView.isScrollEnabled = false
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.scrollView.showsHorizontalScrollIndicator = false
        wv.scrollView.showsVerticalScrollIndicator = false
        if #available(iOS 16.4, *) {
            wv.isInspectable = false
        }

        view.addSubview(wv)
        NSLayoutConstraint.activate([
            wv.topAnchor.constraint(equalTo: view.topAnchor),
            wv.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            wv.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            wv.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
        webView = wv
    }

    private func observeLifecycle() {
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleWillEnterForeground),
            name: UIApplication.willEnterForegroundNotification,
            object: nil
        )
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(handleDidEnterBackground),
            name: UIApplication.didEnterBackgroundNotification,
            object: nil
        )
    }

    @objc private func handleDidEnterBackground() {
        server?.stop()
    }

    @objc private func handleWillEnterForeground() {
        guard let webRoot = Bundle.main.url(forResource: "web", withExtension: nil) else { return }
        if server == nil {
            server = LocalWebServer(rootURL: webRoot, port: serverPort)
        }
        server?.start(onReady: {}, onError: { _ in })
    }

    private func startServerAndLoad() {
        hideError()
        guard let webRoot = Bundle.main.url(forResource: "web", withExtension: nil) else {
            showError("No se encontraron los archivos del juego dentro de la app.")
            return
        }

        let srv = LocalWebServer(rootURL: webRoot, port: serverPort)
        server = srv
        srv.start(
            onReady: { [weak self] in
                guard let self = self else { return }
                let request = URLRequest(url: srv.baseURL, cachePolicy: .reloadIgnoringLocalCacheData)
                self.webView.load(request)
            },
            onError: { [weak self] error in
                self?.showError("Error iniciando servidor local (puerto \(self?.serverPort ?? 4173)): \(error.localizedDescription)")
            }
        )
    }

    // MARK: - Error UI

    private func showError(_ message: String) {
        hideError()
        let overlay = UIView()
        overlay.translatesAutoresizingMaskIntoConstraints = false
        overlay.backgroundColor = skyColor

        let stack = UIStackView()
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 14
        stack.translatesAutoresizingMaskIntoConstraints = false

        let label = UILabel()
        label.text = message
        label.textColor = UIColor(red: 27 / 255, green: 37 / 255, blue: 54 / 255, alpha: 1)
        label.font = .systemFont(ofSize: 16, weight: .bold)
        label.textAlignment = .center
        label.numberOfLines = 0

        let button = UIButton(type: .system)
        button.setTitle("Reintentar", for: .normal)
        button.titleLabel?.font = .systemFont(ofSize: 16, weight: .heavy)
        button.setTitleColor(.white, for: .normal)
        button.backgroundColor = UIColor(red: 46 / 255, green: 139 / 255, blue: 230 / 255, alpha: 1)
        button.layer.cornerRadius = 12
        button.contentEdgeInsets = UIEdgeInsets(top: 10, left: 22, bottom: 10, right: 22)
        button.addTarget(self, action: #selector(handleRetry), for: .touchUpInside)

        stack.addArrangedSubview(label)
        stack.addArrangedSubview(button)
        overlay.addSubview(stack)
        view.addSubview(overlay)

        NSLayoutConstraint.activate([
            overlay.topAnchor.constraint(equalTo: view.topAnchor),
            overlay.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            overlay.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            overlay.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            stack.centerXAnchor.constraint(equalTo: overlay.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: overlay.centerYAnchor),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: overlay.leadingAnchor, constant: 28),
            stack.trailingAnchor.constraint(lessThanOrEqualTo: overlay.trailingAnchor, constant: -28),
        ])
        errorOverlay = overlay
    }

    private func hideError() {
        errorOverlay?.removeFromSuperview()
        errorOverlay = nil
    }

    @objc private func handleRetry() {
        startServerAndLoad()
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsError = error as NSError
        if nsError.code == NSURLErrorCancelled { return }
        showError("No se pudo cargar el juego: \(error.localizedDescription)")
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    // MARK: - WKUIDelegate (Firebase Google Sign-In popup support)

    func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = true
        configuration.websiteDataStore = .default()

        let popupWebView = WKWebView(frame: .zero, configuration: configuration)
        popupWebView.translatesAutoresizingMaskIntoConstraints = false
        popupWebView.navigationDelegate = self
        popupWebView.uiDelegate = self
        // Use a standard mobile Safari UA for OAuth popup flows
        popupWebView.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"

        let modalVC = UIViewController()
        modalVC.modalPresentationStyle = .pageSheet
        modalVC.view.backgroundColor = .systemBackground

        let closeButton = UIBarButtonItem(barButtonSystemItem: .close, target: self, action: #selector(dismissPopup))
        modalVC.navigationItem.title = "Iniciar sesión"
        modalVC.navigationItem.rightBarButtonItem = closeButton

        modalVC.view.addSubview(popupWebView)
        NSLayoutConstraint.activate([
            popupWebView.topAnchor.constraint(equalTo: modalVC.view.safeAreaLayoutGuide.topAnchor),
            popupWebView.bottomAnchor.constraint(equalTo: modalVC.view.bottomAnchor),
            popupWebView.leadingAnchor.constraint(equalTo: modalVC.view.leadingAnchor),
            popupWebView.trailingAnchor.constraint(equalTo: modalVC.view.trailingAnchor),
        ])

        let nav = UINavigationController(rootViewController: modalVC)
        nav.modalPresentationStyle = .pageSheet
        popupController = nav
        present(nav, animated: true)

        return popupWebView
    }

    func webViewDidClose(_ webView: WKWebView) {
        if webView != self.webView {
            dismissPopup()
        }
    }

    @objc private func dismissPopup() {
        popupController?.dismiss(animated: true)
        popupController = nil
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        (presentedViewController ?? self).present(alert, animated: true)
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancelar", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        (presentedViewController ?? self).present(alert, animated: true)
    }
}
