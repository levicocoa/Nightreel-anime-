//
//  NightreelGlassPlugin.swift
//  Nightreel Anime
//
//  Real Apple Liquid Glass (iOS 26+) chrome for the Capacitor web app:
//
//   • an unstyled native UITabBar (system Liquid Glass material) pinned to the
//     bottom edge of the controller view — never inside the web view,
//   • interactive floating `UIGlassEffect` capsule buttons (search / detail
//     close / detail share),
//  No `UIScrollEdgeElementContainerInteraction`: it draws its material inside
//  the view that carries it, and the chrome has to be a full-screen overlay, so
//  it ended up blurring and dimming the entire app. The `UITabBar` renders the
//  system Liquid Glass material by itself.
//
//  Everything modern is guarded with `if #available`.
//  No `@available` stored properties (they would break the iOS 15 deployment
//  target), no private API. Older iOS and plain web keep the CSS glass.
//

import UIKit
import WebKit
import Capacitor

// MARK: - Plugin

@objc(NightreelGlassPlugin)
public final class NightreelGlassPlugin: CAPPlugin, CAPBridgedPlugin {

    public let identifier = "NightreelGlassPlugin"
    public let jsName = "NightreelGlass"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "selectTab", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setChrome", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBadge", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise)
    ]

    private var chrome: NightreelChromeView?

    /// Called by `MainViewController` once the chrome view is on screen.
    func attach(_ view: NightreelChromeView) {
        chrome = view
    }

    // MARK: - Bridge methods

    @objc func configure(_ call: CAPPluginCall) {
        guard let chrome = chrome else {
            call.resolve(Self.unsupportedPayload())
            return
        }
        // Each element of a JS array of objects arrives as a dictionary whose
        // values are foundation classes (NSString, NSNumber, …). Those class
        // clusters cannot be cast to `JSValue` — Capacitor's own `JSTypes`
        // notes such a cast "will always fail" — so read the fields through a
        // plain dictionary instead of `getString(_:)`.
        let rawItems = call.getArray("items") ?? []
        let items = rawItems.compactMap { raw -> NightreelChromeView.Item? in
            guard let entry = raw as? [String: Any] else { return nil }
            let id = entry["id"] as? String ?? ""
            guard !id.isEmpty else { return nil }
            let title = entry["title"] as? String ?? id
            let symbol = entry["symbol"] as? String ?? Self.defaultSymbol(for: id)
            return NightreelChromeView.Item(id: id, title: title, symbol: symbol)
        }
        let mode = call.getString("mode") ?? "main"
        let style = call.getString("style") ?? "regular"
        let selected = call.getString("selected")

        DispatchQueue.main.async {
            chrome.apply(items: items, selected: selected, mode: mode, style: style)
            call.resolve(chrome.statePayload(style: style))
        }
    }

    @objc func selectTab(_ call: CAPPluginCall) {
        guard let chrome = chrome else {
            call.resolve(Self.unsupportedPayload())
            return
        }
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async {
            chrome.select(id: id)
            call.resolve(chrome.statePayload(style: chrome.currentStyle))
        }
    }

    @objc func setChrome(_ call: CAPPluginCall) {
        guard let chrome = chrome else {
            call.resolve(Self.unsupportedPayload())
            return
        }
        let mode = call.getString("mode") ?? "main"
        let animated = call.getBool("animated", true)
        DispatchQueue.main.async {
            chrome.applyChrome(mode: mode, animated: animated)
            call.resolve(chrome.statePayload(style: chrome.currentStyle))
        }
    }

    @objc func setStyle(_ call: CAPPluginCall) {
        guard let chrome = chrome else {
            call.resolve(Self.unsupportedPayload())
            return
        }
        let style = call.getString("style") ?? "regular"
        DispatchQueue.main.async {
            chrome.applyStyle(style: style)
            call.resolve(chrome.statePayload(style: style))
        }
    }

    @objc func setBadge(_ call: CAPPluginCall) {
        guard let chrome = chrome else {
            call.resolve(["ok": false])
            return
        }
        let id = call.getString("id") ?? ""
        let raw = call.getString("value")
        DispatchQueue.main.async {
            chrome.setBadge(id: id, value: raw)
            call.resolve(["ok": true])
        }
    }

    @objc func haptic(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? "light"
        DispatchQueue.main.async {
            NightreelGlassPlugin.playHaptic(style)
            call.resolve()
        }
    }

    // MARK: - Helpers

    static func unsupportedPayload() -> [String: Any] {
        ["native": false, "ios26": false, "tabBarHeight": 0, "style": "regular"]
    }

    static func defaultSymbol(for id: String) -> String {
        switch id {
        case "search": return "magnifyingglass"
        case "detailClose": return "xmark"
        case "detailShare": return "square.and.arrow.up"
        default: return "circle"
        }
    }

    static func playHaptic(_ style: String) {
        guard #available(iOS 15.0, *) else { return }
        switch style {
        case "heavy", "rigid":
            UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        case "medium":
            UIImpactFeedbackGenerator(style: .medium).impactOccurred()
        case "soft":
            UIImpactFeedbackGenerator(style: .soft).impactOccurred()
        case "select", "selection":
            UISelectionFeedbackGenerator().selectionChanged()
        case "success":
            UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning":
            UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error":
            UINotificationFeedbackGenerator().notificationOccurred(.error)
        default:
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}

// MARK: - Chrome view

/// Owns the native tab bar + floating glass capsules. Lives beside the web view.
final class NightreelChromeView: UIView {

    struct Item {
        let id: String
        let title: String
        let symbol: String
    }

    private weak var plugin: NightreelGlassPlugin?
    private weak var webView: WKWebView?

    private(set) var ios26GlassAvailable = false
    private(set) var currentStyle = "regular"

    private var items: [Item] = []
    private var tabBarHeightValue: CGFloat = 0
    private var selectedIndex = 0
    private var layoutPublished = false

    // MARK: Tab bar
    private let tabBar = UITabBar()

    // MARK: Floating capsules
    private let searchButton = NightreelChromeView.makeCapsule(symbol: "magnifyingglass")
    private let detailCloseButton = NightreelChromeView.makeCapsule(symbol: "xmark")
    private let detailShareButton = NightreelChromeView.makeCapsule(symbol: "square.and.arrow.up")

    // Required by UIKit for reliable Auto Layout.
    override class var requiresConstraintBasedLayout: Bool { true }

    init(plugin: NightreelGlassPlugin, webView: WKWebView) {
        self.plugin = plugin
        self.webView = webView
        super.init(frame: .zero)
        backgroundColor = .clear
        isOpaque = false
        if #available(iOS 26.0, *) {
            ios26GlassAvailable = true
        }
        build()
        // Hidden until `configure` arrives from the page. The web app keeps its
        // own dock visible until the plugin answers `native: true`, so showing
        // this bar before then would paint two tab bars stacked on each other.
        alpha = 0
        isHidden = false
        applyChrome(mode: "main", animated: false)
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) {
        fatalError("NightreelChromeView is created in code only")
    }

    // MARK: - Construction

    private func build() {
        tabBar.delegate = self
        tabBar.isTranslucent = true
        let appearance = Self.transparentTabBarAppearance()
        tabBar.standardAppearance = appearance
        tabBar.scrollEdgeAppearance = appearance
        // Frame-driven: the bar is positioned in `layoutSubviews` off
        // `sizeThatFits`.
        //
        // Deliberately NO `UIScrollEdgeElementContainerInteraction` here. It
        // draws its material inside whichever view carries it, and on a
        // full-screen overlay (which this view has to be, to host the floating
        // buttons) that means blurring and dimming the entire app. The
        // `UITabBar` already renders the system Liquid Glass material on its
        // own, which is the part that matters.
        tabBar.translatesAutoresizingMaskIntoConstraints = true
        tabBar.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(tabBar)

        searchButton.accessibilityLabel = "Search"
        detailCloseButton.accessibilityLabel = "Close"
        detailShareButton.accessibilityLabel = "Share"

        for (container, handler) in [
            (searchButton, #selector(searchTapped)),
            (detailCloseButton, #selector(closeTapped)),
            (detailShareButton, #selector(shareTapped))
        ] {
            container.tapButton?.addTarget(self, action: handler, for: .touchUpInside)
            addSubview(container)
        }

        NSLayoutConstraint.activate([
            searchButton.widthAnchor.constraint(equalToConstant: 46),
            searchButton.heightAnchor.constraint(equalToConstant: 46),
            searchButton.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 6),
            searchButton.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -18),

            detailCloseButton.widthAnchor.constraint(equalToConstant: 46),
            detailCloseButton.heightAnchor.constraint(equalToConstant: 46),
            detailCloseButton.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 6),
            detailCloseButton.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 18),

            detailShareButton.widthAnchor.constraint(equalToConstant: 46),
            detailShareButton.heightAnchor.constraint(equalToConstant: 46),
            detailShareButton.topAnchor.constraint(equalTo: safeAreaLayoutGuide.topAnchor, constant: 6),
            detailShareButton.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -18)
        ])
    }

    private static func transparentTabBarAppearance() -> UITabBarAppearance {
        let appearance = UITabBarAppearance()
        // Clear background so the system Liquid Glass material (iOS 26+) shows
        // through and the bar floats above the web content. On older iOS the
        // CSS glass in the web app is hidden by `body.ios-glass` anyway, so a
        // transparent bar + hairline separator is what we want there too.
        appearance.configureWithTransparentBackground()
        appearance.backgroundColor = .clear
        appearance.shadowColor = UIColor(white: 1, alpha: 0.12)
        for layout in [appearance.stackedLayoutAppearance,
                       appearance.inlineLayoutAppearance,
                       appearance.compactInlineLayoutAppearance] {
            layout.normal.iconColor = UIColor(white: 1, alpha: 0.62)
            layout.normal.titleTextAttributes = [
                .foregroundColor: UIColor(white: 1, alpha: 0.62),
                .font: UIFont.systemFont(ofSize: 10, weight: .semibold)
            ]
            layout.selected.iconColor = UIColor(red: 0.957, green: 0.459, blue: 0.129, alpha: 1) // #f47521
            layout.selected.titleTextAttributes = [
                .foregroundColor: UIColor.white,
                .font: UIFont.systemFont(ofSize: 10, weight: .bold)
            ]
        }
        return appearance
    }

    /// Builds a 46pt Liquid Glass capsule with a centered SF Symbol + tappable surface.
    fileprivate static func makeCapsule(symbol: String) -> NightreelCapsuleView {
        let container = NightreelCapsuleView()
        container.translatesAutoresizingMaskIntoConstraints = false
        container.backgroundColor = .clear
        container.isUserInteractionEnabled = true

        let effectView = UIVisualEffectView()
        effectView.translatesAutoresizingMaskIntoConstraints = false
        effectView.isUserInteractionEnabled = false
        effectView.clipsToBounds = true
        container.addSubview(effectView)
        container.effectView = effectView

        // The effect view is a fixed 46pt square, so the capsule radius is known
        // up front. Clipping to it is what gives the glass its round silhouette:
        // clipping to a square bounds (radius 0) turns the material into a grey
        // box, which is exactly how this looked on device.
        effectView.clipsToBounds = true
        effectView.layer.cornerRadius = 23
        effectView.layer.cornerCurve = .continuous

        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect(style: .regular)
            glass.isInteractive = true
            effectView.effect = glass
        } else {
            effectView.effect = UIBlurEffect(style: .systemUltraThinMaterialDark)
            effectView.layer.borderWidth = 0.5
            effectView.layer.borderColor = UIColor(white: 1, alpha: 0.25).cgColor
        }

        let icon = UIImageView(image: UIImage(systemName: symbol))
        icon.translatesAutoresizingMaskIntoConstraints = false
        icon.contentMode = .scaleAspectFit
        icon.tintColor = .white
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 17, weight: .semibold)
        container.addSubview(icon)

        let tap = UIButton(type: .custom)
        tap.translatesAutoresizingMaskIntoConstraints = false
        tap.backgroundColor = .clear
        container.addSubview(tap)
        container.tapButton = tap

        NSLayoutConstraint.activate([
            effectView.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            effectView.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            effectView.topAnchor.constraint(equalTo: container.topAnchor),
            effectView.bottomAnchor.constraint(equalTo: container.bottomAnchor),
            icon.centerXAnchor.constraint(equalTo: container.centerXAnchor),
            icon.centerYAnchor.constraint(equalTo: container.centerYAnchor),
            icon.widthAnchor.constraint(equalToConstant: 21),
            icon.heightAnchor.constraint(equalToConstant: 21),
            tap.leadingAnchor.constraint(equalTo: container.leadingAnchor),
            tap.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            tap.topAnchor.constraint(equalTo: container.topAnchor),
            tap.bottomAnchor.constraint(equalTo: container.bottomAnchor)
        ])
        return container
    }

    // MARK: - Hit testing

    /// The chrome view is a full-bleed transparent overlay. Only the tab bar and
    /// the three capsules may intercept touches — everything else falls through
    /// to the web view underneath.
    override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
        hitTargets.contains { target in
            guard !target.isHidden, target.alpha > 0.01, target.isUserInteractionEnabled else { return false }
            return target.point(inside: convert(point, to: target), with: event)
        }
    }

    private var hitTargets: [UIView] { [tabBar, searchButton, detailCloseButton, detailShareButton] }

    // MARK: - Layout

    override func didMoveToWindow() {
        super.didMoveToWindow()
        layoutPublished = false
        setNeedsLayout()
    }

    private var resolvedSafeBottom: CGFloat {
        if let win = window { return win.safeAreaInsets.bottom }
        return safeAreaInsets.bottom
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let safeBottom = resolvedSafeBottom
        let barHeight = max(tabBar.sizeThatFits(CGSize(width: bounds.width, height: .greatestFiniteMagnitude)).height, 49) + safeBottom

        tabBar.frame = CGRect(x: 0, y: bounds.height - barHeight, width: bounds.width, height: barHeight)
        tabBar.insetsLayoutMarginsFromSafeArea = false
        let visibleHeight = tabBar.isHidden ? 0 : barHeight
        if layoutPublished && abs(tabBarHeightValue - visibleHeight) > 0.5 {
            layoutPublished = false
        }
        if !layoutPublished && visibleHeight > 0 {
            tabBarHeightValue = visibleHeight
            layoutPublished = true
            publishLayout(with: visibleHeight)
        }

        bringSubviewToFront(tabBar)
        bringSubviewToFront(searchButton)
        bringSubviewToFront(detailCloseButton)
        bringSubviewToFront(detailShareButton)
    }

    private func publishLayout(with height: CGFloat) {
        guard window != nil else { return }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.window != nil else { return }
            self.tabBarHeightValue = height
            self.plugin?.notifyListeners("layoutChanged", data: ["tabBarHeight": Double(height)])
        }
    }

    // MARK: - State application

    func apply(items newItems: [Item], selected: String?, mode newMode: String, style: String) {
        // The page has taken over: reveal the native chrome.
        if alpha < 1 {
            UIView.animate(withDuration: 0.2) { self.alpha = 1 }
        }
        items = newItems
        if let selected = selected, let index = items.firstIndex(where: { $0.id == selected }) {
            selectedIndex = index
        }
        if !items.isEmpty {
            selectedIndex = max(0, min(selectedIndex, items.count - 1))
        } else {
            selectedIndex = 0
        }
        rebuildTabItems()
        applyStyle(style: style)
        applyChrome(mode: newMode, animated: false)
        setNeedsLayout()
    }

    private func rebuildTabItems() {
        guard !items.isEmpty else {
            tabBar.setItems([], animated: false)
            return
        }
        let tabItems: [UITabBarItem] = items.enumerated().map { index, item in
            let symbol = item.symbol.isEmpty ? "circle" : item.symbol
            let filled = UIImage(systemName: symbol + ".fill") ?? UIImage(systemName: symbol)
            let tabItem = UITabBarItem(title: item.title, image: UIImage(systemName: symbol), selectedImage: filled)
            tabItem.tag = index
            return tabItem
        }
        tabBar.setItems(tabItems, animated: false)
        tabBar.selectedItem = tabItems[min(selectedIndex, tabItems.count - 1)]
    }

    func select(id: String) {
        guard let index = items.firstIndex(where: { $0.id == id }) else { return }
        selectedIndex = index
        guard let tabItems = tabBar.items, index < tabItems.count else { return }
        tabBar.selectedItem = tabItems[index]
    }

    func applyStyle(style: String) {
        currentStyle = style
        guard #available(iOS 26.0, *) else { return }
        let glassStyle: UIGlassEffect.Style = (style == "clear") ? .clear : .regular
        for container in [searchButton, detailCloseButton, detailShareButton] {
            guard let effectView = container.effectView else { continue }
            let glass = UIGlassEffect(style: glassStyle)
            glass.isInteractive = true
            // Animating the assignment runs UIKit's glass materialise animation.
            UIView.animate(withDuration: 0.35) { effectView.effect = glass }
        }
    }

    func applyChrome(mode newMode: String, animated: Bool) {
        let detail = newMode == "detail"
        let none = newMode == "none"
        let main = !detail && !none

        // The tab bar hides on the detail page too. Detail is a full-screen
        // article with its own close/share buttons and a pinned "Play Episode"
        // bar at the bottom; leaving the tab bar up covered that bar and a
        // quarter of the page.
        let showTabBar = main
        tabBar.alpha = showTabBar ? 1 : 0
        tabBar.isUserInteractionEnabled = showTabBar
        searchButton.alpha = detail || none ? 0 : 1
        searchButton.isUserInteractionEnabled = main
        detailCloseButton.alpha = detail ? 1 : 0
        detailCloseButton.isUserInteractionEnabled = detail
        detailShareButton.alpha = detail ? 1 : 0
        detailShareButton.isUserInteractionEnabled = detail

        let target = {
            self.searchButton.transform = (detail || none) ? CGAffineTransform(scaleX: 0.9, y: 0.9) : .identity
            self.detailCloseButton.transform = detail ? .identity : CGAffineTransform(scaleX: 0.86, y: 0.86)
            self.detailShareButton.transform = detail ? .identity : CGAffineTransform(scaleX: 0.86, y: 0.86)
        }
        if animated {
            UIView.animate(withDuration: 0.28, delay: 0, options: [.beginFromCurrentState, .curveEaseOut]) { target() }
        } else {
            target()
        }
    }

    func setBadge(id: String, value: String?) {
        guard let index = items.firstIndex(where: { $0.id == id }),
              let tabItems = tabBar.items, index < tabItems.count else { return }
        let badge = (value?.isEmpty == false) ? value : nil
        tabItems[index].badgeValue = badge
        tabItems[index].badgeColor = UIColor(red: 0.957, green: 0.459, blue: 0.129, alpha: 1)
    }

    // MARK: - Events

    @objc private func searchTapped() { emitButton("search") }
    @objc private func closeTapped() { emitButton("detailClose") }
    @objc private func shareTapped() { emitButton("detailShare") }

    private func emitButton(_ id: String) {
        NightreelGlassPlugin.playHaptic("light")
        plugin?.notifyListeners("buttonTapped", data: ["id": id])
    }

    private func emitTabSelected(_ id: String) {
        NightreelGlassPlugin.playHaptic("select")
        plugin?.notifyListeners("tabSelected", data: ["id": id])
    }

    // MARK: - Payloads

    func statePayload(style: String) -> [String: Any] {
        [
            "native": true,
            "ios26": ios26GlassAvailable,
            "tabBarHeight": Double(tabBarHeightValue),
            "style": style
        ]
    }
}

// MARK: - UITabBarDelegate

extension NightreelChromeView: UITabBarDelegate {
    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard item.tag >= 0 && item.tag < items.count else { return }
        selectedIndex = item.tag
        emitTabSelected(items[item.tag].id)
    }
}

// MARK: - Capsule view

/// Tiny UIView subclass holding the glass effect view + button surface.
final class NightreelCapsuleView: UIView {
    var effectView: UIVisualEffectView?
    var tapButton: UIButton?
}
