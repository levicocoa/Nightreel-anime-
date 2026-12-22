# Nightreel Anime — unsigned iOS app (Capacitor 8.6.3)

A single-file web app (`www/index.html`, ~3k lines) wrapped in a Capacitor iOS shell
and built as an **unsigned `.ipa`** by Codemagic on a free-tier `mac_mini_m2`.
No Mac, no paid Apple Developer account.

Web stack: TMDB v3 (catalogue), a Railway stream/proxy API (direct HLS/MP4),
OpenSubtitles v3 (captions), embed mirrors (vidfast / vidqueen / vidsrc) and
`hls.js@1.5.15`.

## Repo layout

```
www/index.html          the phone app (CSS + HTML + JS in one file)
www/tv.html             the TV app — D-pad only, separate codebase
capacitor.config.json   appId com.nightreel.anime, background #000000
package.json            @capacitor/{core,ios,cli} pinned to 8.6.3
codemagic.yaml          unsigned IPA workflow (mac_mini_m2, xcode: latest)
ios-native/             Swift sources + 1024² app icon copied in after `cap sync`
  MainViewController.swift
  NightreelGlassPlugin.swift
  AppIcon-1024.png
scripts/ios-patch.py    idempotent post-sync patcher (run after every `cap sync`)
scripts/smoke-test.mjs  jsdom smoke test of the web app (dev only)
```

`ios/`, `node_modules/`, `build/`, `Payload/`, `*.ipa` and `app-ipa.zip` are git-ignored —
Capacitor regenerates `ios/` from scratch on every Codemagic run.

## Codemagic

Workflow id: **`ios-unsigned-ipa`** (workflow name "iOS Unsigned IPA").

1. `npm install`
2. `npx cap add ios`
3. `npx cap sync ios`
4. `python3 scripts/ios-patch.py`
5. `xcodebuild -project ios/App/App.xcodeproj -scheme App -sdk iphoneos -configuration Release`
   with `CODE_SIGN_IDENTITY="" CODE_SIGNING_REQUIRED=NO CODE_SIGNING_ALLOWED=NO`
   (`2>&1 | tee xcodebuild.log` so a red build keeps its full log)
6. `Payload/App.app` → `app.ipa`, plus `zip -q0 app-ipa.zip app.ipa`
7. Artifacts: `*.ipa`, `app-ipa.zip`, `xcodebuild.log`

Verified toolchain (Codemagic `xcode: latest`, 2026-12): **Xcode 27.2**, iPhoneOS 27.2 SDK,
Swift 5 language mode, deployment target iOS 15.0.

> **Must be verified on Codemagic / a device:** `xcodebuild` itself (no macOS in this
> environment) and the on-device iOS 26+ Liquid Glass rendering.

## Native Apple Liquid Glass (iOS 26+)

`ios-native/NightreelGlassPlugin.swift` (`jsName = "NightreelGlass"`) is a
`CAPPlugin + CAPBridgedPlugin` that adds, **outside the web view**:

* an un-styled native `UITabBar` (system Liquid Glass material) pinned to
  `leading`/`trailing`/`bottom` of the controller view, with a
  `UIScrollEdgeElementContainerInteraction` (`edge = .bottom`,
  `scrollView = webView.scrollView`) so content dissolves under the bar,
* three interactive floating `UIGlassEffect` buttons (`isInteractive = true`)
  for search, detail-close and detail-share — `UIGlassEffect` is capsule-shaped by
  default, and the 46pt square containers make them perfect circles.

Bridge methods: `configure`, `selectTab`, `setChrome`, `setStyle`, `setBadge`, `haptic`.
Events: `tabSelected`, `buttonTapped`, `layoutChanged`.

The chrome is hidden until the page answers `configure` with `native: true`, so
the web dock and the native bar can never both be visible. The tab bar renders
only in `main` mode — on the detail page it hides completely and the native
close/share capsules take over, because detail is a full-screen article with its
own pinned Play bar. iOS 26 scroll-edge effects on the WKWebView are both
disabled: on Xcode 27 they paint over web content regardless of the page.

Everything modern sits behind `if #available(iOS 26.0, *)`; older iOS gets a
`systemUltraThinMaterialDark` fallback, and the web app keeps its CSS glass dock
(`body.ios-glass` hides the duplicate web chrome only when the native plugin reports
`native: true`).

### Three Capacitor 8 / Xcode 27 pitfalls encoded in the patched sources

1. `CAPBridgeViewController.loadView()` is **`final`** — it cannot be overridden. It is
   also the place where `view = webView`, the bridge is created and `capacitorDidLoad()`
   fires, so `MainViewController` does its plugin registration and shell appearance in
   `capacitorDidLoad()` and its container swap in `viewDidLoad()`.
2. `CAPBridgedPlugin.jsName` is an **instance** member, so it cannot be referenced on the
   type (`NightreelGlassPlugin.jsName` does not compile). `MainViewController` keeps its
   own `glassPluginName` constant.
3. A JS array of objects arrives as dictionaries of foundation classes, and Capacitor's
   own `JSTypes` notes such values "cannot be cast to `JSValue`". `configure` reads each
   entry through `[String: Any]` instead of `getString(_:)`/`getArray(_:ofType:)`.

### Capacitor 8 gotcha the patch script handles

`ios/App/App/SceneDelegate.swift` is generated with

```swift
window?.rootViewController = CAPBridgeViewController()
```

and **ignores `Main.storyboard`**. `scripts/ios-patch.py` therefore patches **both**:

* `SceneDelegate.swift` → `MainViewController()`, `.dark`, black window, orange tint,
  light status bar,
* `Main.storyboard` → `customClass="MainViewController" customModule="App"`.

It also replaces `LaunchScreen.storyboard` with solid `#000000` (no white flash),
installs the opaque 8-bit sRGB `AppIcon-512@2x.png`, injects both Swift files into
`project.pbxproj`, and sets the `Info.plist` keys (`UIUserInterfaceStyle=Dark`,
`UIStatusBarStyle=UIStatusBarStyleLightContent`, `ITSAppUsesNonExemptEncryption=false`,
`NSAllowsArbitraryLoadsInWebContent=true`, `UIBackgroundModes=["audio"]`).

Run it twice any time to prove idempotency — the second run reports "already patched"
for every step and produces a byte-identical project.

## Web app feature notes

**Startup / performance**
* Seamless `#000000` splash that waits for hero slide 0 to decode (clamped 600–2400 ms)
  instead of a fixed 1450 ms timer.
* Hero art uses `w1280`/`w780` (never `original`) and non-active slides are created lazily;
  the carousel is swipeable.
* The first three home rows paint eagerly; later rows use a `450px` IntersectionObserver
  root margin. Images handle both `onload` and already-`complete` sources, plus `onerror`.
* `timeoutSignal(ms)` (AbortController) replaces `AbortSignal.timeout()` for iOS 15.

**Detail page**
* Rendered once from the list payload and then patched in place — no `#dbody` replacement,
  no flash, no scroll jump.
* `#dbm` shows the filled bookmark (was always the plus icon).
* Trailer modal from TMDB `videos`, More Details drawer, watched `✓` toggle, Oldest/Newest
  sort, `20`-episode chunk filter, dimmed unaired episodes.
* Scroll lock is reference counted (`openOverlay`/`closeOverlay`), so closing Search or the
  player while Detail is still open no longer unlocks the page.

**Multi-season anime (e.g. Jujutsu Kaisen `95479`)**
* Detail fetch appends `content_ratings,episode_groups,videos,recommendations,similar,keywords`.
* Episode groups are scored (Production `6` / TV `7` / Story arc `5` preferred,
  Absolute `2` penalised) and used when they reveal more seasons/arcs than TMDB defaults.
* Freshly-aired canonical episodes missing from a group are appended.
* Single-season shows with `>= 30` episodes and no usable group are split on `>= 90`-day
  hiatus gaps in `air_date`.
* Canonical `season_number` / `episode_number` are always preserved for stream requests;
  the display numbering is registered as an alias and tried second.
* Season picker bottom sheet with `Seasons` / `Story Arcs` / `TMDB Default`.

**Streaming**
* `fetchStreams`: 6 attempts, 1200→5000 ms backoff, 20 s per attempt, dual episode-number
  fallback, inline "Use Embed" escape hatch, pass-2 uncached refetch before giving up.
* `probeMaxHeight`: 6 s budget with `Range: bytes=0-2047`; unverified streams are **kept**
  (slow cold-start proxies) rather than dropped.
* Single `play()` call, `vd.muted` reset each load, "Tap to Unmute" pill when iOS forces
  autoplay-muted, 15 s startup watchdog, hls.js network/media fatal recovery.
* `pickQuality()` does real ABR when `S.quality === "auto"`.
* **Native playback only** — the embed mirrors (vidfast/vidqueen/vidsrc) and the
  `#emb` iframe are gone. An embed iframe was what escaped into the fullscreen
  player; now playback always starts inline and the fullscreen button is the only
  way into fullscreen.
* Gear menu lists every direct server plus every embed mirror, quality, subtitles,
  Fit/Fill aspect and speed.

**Casting (AirPlay only)**

The Philips 65PUS7810 runs **Titan OS**: no Google Cast / "Chromecast built-in"
and no DIAL or RAMP endpoint, so there is no Chromecast target to discover. It
**does** support **AirPlay 2**. iOS has no Google Cast sender either, so AirPlay is
the single protocol both ends of this app support — that is what the cast buttons
drive, via `webkitShowPlaybackTargetPicker()`.

For a cast to work the receiver must fetch the stream itself, which is why the
player now prefers **native HLS** on iOS: with hls.js the element's `src` is a
`blob:` URL that means nothing to a TV. `castable()` refuses to open the picker
for a blob source instead of failing silently on the TV. Volume stays at 0 until
the TV's own volume is raised.

**Player**
* Per-episode progress in `localStorage` (`nra:epprog`) — no more hardcoded 45%.
* Skip Intro (+85 s), Prev/Next episode, Episodes drawer, touch lock, Fit/Fill, Next Up
  countdown overlay (last 30 s).

## TV build (Titan OS)

`www/tv.html` is a separate app for Philips Titan OS sets — the 65PUS7810/12
included. It is deliberately not a responsive restyle of the phone app: a TV
has no pointer, so the whole navigation model is different.

- **D-pad spatial navigation.** One `.f` element carries `.focused` at a time;
  arrows pick the nearest neighbour by centre distance with a lateral-drift
  penalty. Focus auto-scrolls the rail and card tracks.
- **Number-pad fallback.** Titan's TV browser turns the D-pad into a 4 px
  pointer nudge and never delivers arrow keydowns, so `2/4/6/8` are remapped to
  up/left/right/down and `5` to OK, and `0` to Back. The pointer is *also*
  honoured: whatever it lands on becomes focused, so the remote's own pointer
  and the focus ring never disagree. OK on empty space falls back to the
  focused element instead of being swallowed.
- The app does **not** hijack `mousemove`. Scrolling the page under a
  stationary cursor makes the two highlights fight each other.
- **Back is trapped.** A spare `history` entry absorbs the browser's own Back so
  the app never falls out to the TV home screen.
- **Native HLS through hls.js.** Chromium 112 has MSE, so no AirPlay handoff is
  needed — unlike on iOS, where MSE cannot be cast.
- **Tabs:** Home, Browse, Search, My List, Settings. Home is a Crunchyroll-style
  hero plus horizontal card rails.
- Sharing the `nra:*` storage keys keeps the format identical to the phone app,
  but the two run on different origins, so progress does **not** actually sync
  between them.

### Getting it onto the TV

1. Publish `www/` somewhere over HTTPS. GitHub Pages is the obvious fit: enable
   **Settings → Pages → Deploy from a branch**, then pick the branch and the
   **`/docs`** folder — Pages only serves the repo root or `/docs`, so `www/`
   is not directly selectable. Either move `tv.html` into `docs/`, or turn on
   Pages for `/` and open `/www/tv.html`.
   The URL looks like `https://<user>.github.io/<repo>/www/tv.html`.
2. On the TV, open the **Internet Browser** app and load that URL. This works
   immediately, with no account — the D-pad arrives as a mouse pointer, and the
   number pad is mapped.
3. For native key handling, use DevView: register at
   <https://partners.titanos.tv>, request DevView access, add the URL to the
   sandbox, then pair the TV by entering the code DevView shows under
   *Device Management*.

Titan OS does not support sideloading of any kind. A home-screen tile means
submitting to the App Gallery (intake + QA, 2–4 weeks). See
<https://docs.titanos.tv/devviewinstall>.

## Local checks

```bash
python3 -c "import re,subprocess,tempfile,os,pathlib; s=pathlib.Path('www/index.html').read_text(); [subprocess.run(['node','--check',(lambda f:(f.write(b),f.close(),f.name)[2])(tempfile.NamedTemporaryFile('w',suffix='.js',delete=False))],check=True) for b in re.findall(r'<script(?![^>]*src=)[^>]*>(.*?)</script>', s, re.S)]"
npm install --no-save jsdom js-yaml && node scripts/smoke-test.mjs
node scripts/tv-test.mjs          # 44 checks for www/tv.html
npx --yes js-yaml codemagic.yaml
npm install && npx cap add ios && npx cap sync ios
python3 scripts/ios-patch.py && python3 scripts/ios-patch.py   # idempotency
```

Then delete `node_modules/`, `ios/` and `package-lock.json` before committing.
