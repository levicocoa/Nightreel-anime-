//
//  MainViewController.swift
//  Nightreel Anime
//
//  CAPBridgeViewController subclass that owns the native iOS chrome.
//
//  Three Capacitor 8 facts drive the shape of this file:
//
//  1. `CAPBridgeViewController.loadView()` is `final` — it must NOT be
//     overridden. It builds the web view, does `view = webView`, creates the
//     bridge and then calls `capacitorDidLoad()`. `capacitorDidLoad()` is the
//     earliest hook where both `view` and `bridge` exist, which makes it the
//     right place to register plugins (before the first document loads) and to
//     apply the dark shell appearance.
//
//  2. Because `view` *is* the web view, native chrome cannot live in `view` —
//     it would be inserted inside the WKWebView. `viewDidLoad` (after
//     `super.viewDidLoad()` has started the page load) re-parents the web view
//     into a plain container and assigns that container as `view`, so the
//     chrome can be added as a sibling that floats above the page.
//
//  3. The generated `SceneDelegate.swift` builds the window programmatically
//     (`window?.rootViewController = CAPBridgeViewController()`) and ignores
//     Main.storyboard. `scripts/ios-patch.py` rewrites it to use this class.
//

import UIKit
import WebKit
import Capacitor

final class MainViewController: CAPBridgeViewController {

    /// `jsName` from `NightreelGlassPlugin` as a plain constant: the protocol
    /// member (`CAPBridgedPlugin.jsName`) is an *instance* property, so it
    /// cannot be referenced on the type itself.
    private static let glassPluginName = "NightreelGlass"

    private let glassPlugin = NightreelGlassPlugin()
    private var chrome: NightreelChromeView?
    private var hasWrappedWebView = false

    // MARK: - Lifecycle

    /// Called by `loadView()` once the web view and the bridge exist, and
    /// before `loadWebView()` runs. Registering here guarantees the injected
    /// `window.Capacitor.Plugins.NightreelGlass` script is in place for the very
    /// first document load.
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        applyBaseAppearance()
        disableWebViewEdgeEffects()
        registerNightreelPlugins()
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // `super` already called `loadWebView()`; re-parenting now is safe.
        wrapWebViewIfNeeded()
        applyBaseAppearance()
        registerNightreelPlugins()   // idempotent safety net
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        wrapWebViewIfNeeded()
        installChromeIfNeeded()
        if let chrome = chrome, chrome.superview != nil {
            view.bringSubviewToFront(chrome)
        }
    }

    // MARK: - Dark, opaque app shell

    private func applyBaseAppearance() {
        overrideUserInterfaceStyle = .dark
        view.backgroundColor = .black

        guard let webView = webView else { return }
        webView.isOpaque = true
        webView.backgroundColor = .black
        webView.scrollView.backgroundColor = .black
        webView.scrollView.isOpaque = true
        if #available(iOS 16.0, *) {
            webView.underPageBackgroundColor = .black
        }
    }

    /// iOS 26 puts a scroll-edge effect on every scroll view, including the
    /// WKWebView's. Built with the Xcode 27 SDK those effects misbehave over
    /// web content: the top one paints a band above the page that ignores the
    /// black background, and the bottom one blurs the content behind the bar
    /// whether or not the page is scrolled. This app draws its own chrome, so
    /// both are switched off rather than fought with — the glass tab bar keeps
    /// its own material.
    private func disableWebViewEdgeEffects() {
        guard #available(iOS 26.0, *) else { return }
        guard let scrollView = webView?.scrollView else { return }
        scrollView.topEdgeEffect.isHidden = true
        scrollView.bottomEdgeEffect.isHidden = true
    }

    // MARK: - Container

    /// Moves the web view out of the controller's root position so native chrome
    /// can be layered above it instead of inside it.
    private func wrapWebViewIfNeeded() {
        guard !hasWrappedWebView else { return }
        guard let webView = webView else { return }
        guard view === webView else { return }

        let holder = UIView(frame: view.bounds)
        holder.backgroundColor = .black
        holder.overrideUserInterfaceStyle = .dark
        holder.autoresizingMask = [.flexibleWidth, .flexibleHeight]

        webView.removeFromSuperview()
        webView.frame = holder.bounds
        webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        holder.addSubview(webView)

        view = holder
        hasWrappedWebView = true
    }

    // MARK: - Plugin registration

    /// Registers the Liquid Glass plugin as an *instance* so `load()` runs now
    /// and `window.Capacitor.Plugins.NightreelGlass` exists before the page's
    /// first script executes.
    private func registerNightreelPlugins() {
        guard let bridge = bridge as? CapacitorBridge else { return }
        if bridge.plugin(withName: MainViewController.glassPluginName) != nil { return }
        bridge.registerPluginInstance(glassPlugin)
    }

    // MARK: - Native chrome

    private func installChromeIfNeeded() {
        guard chrome == nil, hasWrappedWebView, let webView = webView else { return }

        let bar = NightreelChromeView(plugin: glassPlugin, webView: webView)
        bar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(bar)
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            bar.topAnchor.constraint(equalTo: view.topAnchor),
            bar.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        chrome = bar
        glassPlugin.attach(bar)
        view.bringSubviewToFront(bar)
    }
}
