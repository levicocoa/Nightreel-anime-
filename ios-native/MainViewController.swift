//
//  MainViewController.swift
//  Nightreel Anime
//
//  CAPBridgeViewController subclass that owns the native iOS chrome.
//
//  Two Capacitor 8 details matter here:
//
//  1. `CAPBridgeViewController.loadView()` is `final` and does `view = webView`,
//     so the web view *is* the controller's view. To overlay native UI without
//     inserting subviews INSIDE the web view, `viewDidLoad` wraps it in a plain
//     container and the chrome is added to that container.
//
//  2. The generated `SceneDelegate.swift` builds the window programmatically
//     (`window?.rootViewController = CAPBridgeViewController()`) and ignores
//     Main.storyboard. `scripts/ios-patch.py` rewrites it to use this class.
//

import UIKit
import WebKit
import Capacitor

final class MainViewController: CAPBridgeViewController {

    private let glassPlugin = NightreelGlassPlugin()
    private var chrome: NightreelChromeView?
    private var hasWrappedWebView = false

    // MARK: - Lifecycle

    override func loadView() {
        super.loadView()
        applyBaseAppearance()
    }

    /// Called from `loadView()` *after* the bridge exists but *before*
    /// `loadWebView()`. Registering here guarantees the injected
    /// `window.Capacitor.Plugins.NightreelGlass` script is in place for the very
    /// first document load.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        registerNightreelPlugins()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        applyBaseAppearance()
        wrapWebViewIfNeeded()
        registerNightreelPlugins()   // idempotent safety net
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        wrapWebViewIfNeeded()
        installChromeIfNeeded()
        if let chrome = chrome, chrome.superview != nil {
            container.bringSubviewToFront(chrome)
        }
    }

    // MARK: - Dark, opaque app shell

    private func applyBaseAppearance() {
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = .black

        guard let wv = webView else { return }
        wv.isOpaque = true
        wv.backgroundColor = .black
        wv.scrollView.backgroundColor = .black
        wv.scrollView.isOpaque = true
        if #available(iOS 16.0, *) {
            wv.underPageBackgroundColor = .black
        }
        if #available(iOS 26.0, *) {
            // The Liquid Glass tab bar owns the bottom edge effect.
            wv.scrollView.bottomEdgeEffect.isHidden = true
        }
    }

    // MARK: - Container

    /// Host view for everything that is NOT part of the web page.
    private var container: UIView {
        hasWrappedWebView ? view : (webView ?? view)
    }

    private func wrapWebViewIfNeeded() {
        guard !hasWrappedWebView, let wv = webView, wv.superview == nil, view === wv else { return }
        let holder = UIView(frame: view.bounds)
        holder.backgroundColor = .black
        holder.overrideUserInterfaceStyle = .dark
        holder.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        wv.removeFromSuperview()
        wv.frame = holder.bounds
        wv.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        holder.addSubview(wv)

        view = holder
        hasWrappedWebView = true
    }

    // MARK: - Plugin registration

    /// Register the Liquid Glass plugin as an *instance* so `load()` runs now and
    /// `window.Capacitor.Plugins.NightreelGlass` exists before the page's first
    /// script executes.
    private func registerNightreelPlugins() {
        guard let bridge = bridge as? CapacitorBridge else { return }
        if bridge.plugin(withName: NightreelGlassPlugin.jsName) != nil { return }
        bridge.registerPluginInstance(glassPlugin)
    }

    // MARK: - Native chrome

    private func installChromeIfNeeded() {
        guard chrome == nil,
              hasWrappedWebView,
              let wv = webView,
              view === container,
              wv.window != nil || wv.superview != nil else { return }

        let bar = NightreelChromeView(plugin: glassPlugin, webView: wv)
        bar.translatesAutoresizingMaskIntoConstraints = false
        container.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            bar.topAnchor.constraint(equalTo: container.topAnchor),
            bar.bottomAnchor.constraint(equalTo: container.bottomAnchor)
        ])
        chrome = bar
        glassPlugin.attach(bar)
        container.bringSubviewToFront(bar)
    }

    // MARK: - Status bar / home indicator

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var preferredStatusBarUpdateAnimation: UIStatusBarAnimation { .fade }
    override var prefersHomeIndicatorAutoHidden: Bool { false }

    override var shouldAutorotate: Bool { true }
}
