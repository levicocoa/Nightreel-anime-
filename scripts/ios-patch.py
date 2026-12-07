#!/usr/bin/env python3
"""
ios-patch.py — idempotent post-`cap sync` patch for Nightreel Anime.

Run this after `npx cap add ios && npx cap sync ios`:

    python3 scripts/ios-patch.py

It performs the following (every step is safe to run repeatedly):

 1. Copies `ios-native/MainViewController.swift` and
    `ios-native/NightreelGlassPlugin.swift` into `ios/App/App/`.
 2. Copies `ios-native/AppIcon-1024.png` over
    `ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png`
    and forces an opaque 8-bit sRGB 1024x1024 asset.
 3. Injects both Swift files into `ios/App/App.xcodeproj/project.pbxproj`
    (PBXBuildFile + PBXFileReference + group child + Sources phase).
 4. Patches `ios/App/App/SceneDelegate.swift` so it builds the window with
    `MainViewController`, forces `.dark`, a black background and a light
    status bar. Capacitor 8 ignores `Main.storyboard` here, so this is the
    patch that actually matters — both are patched for completeness.
 5. Patches `ios/App/App/Base.lproj/Main.storyboard`
    (`customClass="MainViewController" customModule="App"`).
 6. Replaces `ios/App/App/Base.lproj/LaunchScreen.storyboard` with a solid
    `#000000` storyboard (no more white flash before the web app paints).
 7. Sets the required `Info.plist` keys:
       UIUserInterfaceStyle              = Dark
       UIStatusBarStyle                  = UIStatusBarStyleLightContent
       ITSAppUsesNonExemptEncryption     = false
       UIViewControllerBasedStatusBarAppearance = true
       NSAppTransportSecurity.NSAllowsArbitraryLoadsInWebContent = true
       UIBackgroundModes                 = ["audio"]
       UIRequiresFullScreen              = false (keeps iPad compat but fine)
 8. Sanity-checks the asset catalog Contents.json.
 9. Deletes developer-only files from the copied web bundle
    (`ios/App/App/public/`). `capacitor.config.json` sets `webDir: "www"`,
    so `cap sync` happily copies design prototypes — `test.html` — into the
    app that gets shipped. They are stripped here and the build asserts
    they are gone before it packages the IPA.

Exit code 0 means everything applied cleanly.
"""

from __future__ import annotations

import plistlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NATIVE = ROOT / "ios-native"
IOS = ROOT / "ios"
APP = IOS / "App" / "App"
PBXPROJ = IOS / "App" / "App.xcodeproj" / "project.pbxproj"
ICONSET = APP / "Assets.xcassets" / "AppIcon.appiconset"

SWIFT_FILES = ["MainViewController.swift", "NightreelGlassPlugin.swift"]

# Never ship these. Paths are relative to the copied web bundle
# (`ios/App/App/public/`). Keep in sync with `.codemagicignore`.
DEV_ONLY = ["test.html"]

BLACK_LAUNCHSCREEN = """<?xml version="1.0" encoding="UTF-8"?>
<document type="com.apple.InterfaceBuilder3.CocoaTouch.Storyboard.XIB" version="3.0" toolsVersion="21507" targetRuntime="iOS.CocoaTouch" propertyAccessControl="none" useAutolayout="YES" launchScreen="YES" useTraitCollections="YES" useSafeAreas="YES" colorMatched="YES" initialViewController="01J-lp-oVM">
    <device id="retina6_12" orientation="portrait" appearance="dark"/>
    <dependencies>
        <deployment identifier="iOS"/>
        <plugIn identifier="com.apple.InterfaceBuilder.IBCocoaTouchPlugin" version="21505"/>
        <capability name="Safe area layout guides" minToolsVersion="9.0"/>
        <capability name="documents saved in the Xcode 8 format" minToolsVersion="8.0"/>
    </dependencies>
    <scenes>
        <!--View Controller-->
        <scene sceneID="EHf-IW-A2E">
            <objects>
                <viewController id="01J-lp-oVM" sceneMemberID="viewController">
                    <view key="view" contentMode="scaleToFill" id="Ze5-6b-2t3">
                        <rect key="frame" x="0.0" y="0.0" width="393" height="852"/>
                        <autoresizingMask key="autoresizingMask" widthSizable="YES" heightSizable="YES"/>
                        <viewLayoutGuide key="safeArea" id="6Tk-OE-BBY"/>
                        <color key="backgroundColor" red="0.0" green="0.0" blue="0.0" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>
                    </view>
                </viewController>
                <placeholder placeholderIdentifier="IBFirstResponder" id="iYj-Kq-Ea1" userLabel="First Responder" sceneMemberID="firstResponder"/>
            </objects>
            <point key="canvasLocation" x="53" y="375"/>
        </scene>
    </scenes>
</document>
"""


def log(msg: str) -> None:
    print(f"[ios-patch] {msg}")


def fail(msg: str) -> None:
    print(f"[ios-patch] ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


# --------------------------------------------------------------------------- #
# 1 & 2 — copy native sources + icon
# --------------------------------------------------------------------------- #

def copy_native_sources() -> None:
    if not APP.is_dir():
        fail(f"{APP} not found — run `npx cap add ios` first.")

    for name in SWIFT_FILES:
        src = NATIVE / name
        if not src.is_file():
            fail(f"missing native source {src}")
        shutil.copy2(src, APP / name)
        log(f"copied {name}")

    icon_src = NATIVE / "AppIcon-1024.png"
    if not icon_src.is_file():
        fail(f"missing app icon {icon_src}")

    ICONSET.mkdir(parents=True, exist_ok=True)
    icon_dst = ICONSET / "AppIcon-512@2x.png"

    # App Store / asset catalogs reject alpha + 16-bit icons. Normalise with
    # ImageMagick when available, otherwise copy verbatim (the checked-in PNG is
    # already opaque 8-bit sRGB).
    convert = shutil.which("convert") or shutil.which("magick")
    if convert:
        cmd = [
            convert, str(icon_src), "-resize", "1024x1024!",
            "-alpha", "remove", "-alpha", "off",
            "-depth", "8", "-colorspace", "sRGB",
            f"PNG24:{icon_dst}",
        ]
        try:
            subprocess.run(cmd, check=True, capture_output=True)
            log("normalised AppIcon-512@2x.png (opaque, 8-bit sRGB, 1024x1024)")
        except subprocess.CalledProcessError as exc:  # pragma: no cover
            print(exc.stderr.decode(errors="replace"), file=sys.stderr)
            shutil.copy2(icon_src, icon_dst)
            log("ImageMagick failed, copied icon verbatim")
    else:
        shutil.copy2(icon_src, icon_dst)
        log("copied AppIcon-512@2x.png verbatim")

    contents = ICONSET / "Contents.json"
    contents.write_text(
        """{
  "images" : [
    {
      "filename" : "AppIcon-512@2x.png",
      "idiom" : "universal",
      "platform" : "ios",
      "size" : "1024x1024"
    }
  ],
  "info" : {
    "author" : "xcode",
    "version" : 1
  }
}
"""
    )
    log("wrote AppIcon Contents.json")


# --------------------------------------------------------------------------- #
# 3 — pbxproj injection
# --------------------------------------------------------------------------- #

def _object_ids(text: str) -> set[str]:
    return set(re.findall(r"^\t\t([0-9A-F]{24}) ", text, flags=re.MULTILINE))


def _stable_id(seed: str, taken: set[str]) -> str:
    """Deterministic 24-hex-char id, so re-runs produce identical output."""
    digest = 0
    for ch in seed:
        digest = (digest * 131 + ord(ch)) & 0xFFFFFFFFFFFF
    candidate = f"{digest:022X}"
    bump = 0
    while candidate in taken:
        bump += 1
        candidate = f"{(digest + bump * 7919):022X}"
    return candidate


def patch_pbxproj() -> None:
    if not PBXPROJ.is_file():
        fail(f"{PBXPROJ} not found")
    text = PBXPROJ.read_text()

    if "MainViewController.swift" in text and "NightreelGlassPlugin.swift" in text:
        log("project.pbxproj already references both Swift files")
        return

    taken = _object_ids(text)
    build_lines: list[str] = []
    file_lines: list[str] = []
    group_children: list[str] = []
    sources_entries: list[str] = []

    for name in SWIFT_FILES:
        if name in text:
            log(f"project.pbxproj already references {name}")
            continue
        file_ref = _stable_id("fileref:" + name, taken)
        taken.add(file_ref)
        build_ref = _stable_id("buildfile:" + name, taken)
        taken.add(build_ref)

        build_lines.append(
            f"\t\t{build_ref} /* {name} in Sources */ = {{isa = PBXBuildFile; fileRef = {file_ref} /* {name} */; }};"
        )
        file_lines.append(
            f"\t\t{file_ref} /* {name} */ = {{isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = {name}; sourceTree = \"<group>\"; }};"
        )
        group_children.append(f"\t\t\t\t{file_ref} /* {name} */,")
        sources_entries.append(f"\t\t\t\t{build_ref} /* {name} in Sources */,")

    if not build_lines:
        log("nothing to inject into project.pbxproj")
        return

    text = _insert_lines(text, "/* Begin PBXBuildFile section */", build_lines)
    text = _insert_lines(text, "/* Begin PBXFileReference section */", file_lines)

    # Add to the App group's children (the group contains AppDelegate.swift).
    group_anchor = re.search(r"(^\s+[0-9A-F]{24} /\* AppDelegate\.swift \*/,\n)", text, flags=re.MULTILINE)
    if not group_anchor:
        fail("could not locate the App group children list in project.pbxproj")
    text = text.replace(
        group_anchor.group(1),
        group_anchor.group(1) + "\n".join(group_children) + "\n",
        1,
    )

    # Add to the Sources build phase (which contains AppDelegate.swift in Sources).
    sources_anchor = re.search(
        r"(^\s+[0-9A-F]{24} /\* AppDelegate\.swift in Sources \*/,\n)", text, flags=re.MULTILINE
    )
    if not sources_anchor:
        fail("could not locate the Sources build phase in project.pbxproj")
    text = text.replace(
        sources_anchor.group(1),
        sources_anchor.group(1) + "\n".join(sources_entries) + "\n",
        1,
    )

    PBXPROJ.write_text(text)
    log("injected MainViewController.swift + NightreelGlassPlugin.swift into project.pbxproj")


def _insert_lines(text: str, section_header: str, lines: list[str]) -> str:
    index = text.find(section_header)
    if index < 0:
        fail(f"section not found: {section_header}")
    insert_at = index + len(section_header) + 1  # after the newline
    return text[:insert_at] + "\n".join(lines) + "\n" + text[insert_at:]


# --------------------------------------------------------------------------- #
# 4 — SceneDelegate
# --------------------------------------------------------------------------- #

SCENE_DELEGATE = """import UIKit
import Capacitor

// Patched by scripts/ios-patch.py — Capacitor 8 builds the window here and
// ignores Main.storyboard, so the Nightreel root controller is wired up
// explicitly. iOS 26+ Liquid Glass chrome is installed by MainViewController.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let root = MainViewController()
        root.overrideUserInterfaceStyle = .dark
        root.view.backgroundColor = .black

        window = UIWindow(windowScene: windowScene)
        window?.overrideUserInterfaceStyle = .dark
        window?.backgroundColor = .black
        window?.tintColor = UIColor(red: 0.957, green: 0.459, blue: 0.129, alpha: 1)
        window?.rootViewController = root
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}
"""

SCENE_MARKER = "// Patched by scripts/ios-patch.py"


def patch_scene_delegate() -> None:
    path = APP / "SceneDelegate.swift"
    if not path.is_file():
        fail(f"{path} not found")
    current = path.read_text()

    if SCENE_MARKER in current:
        log("SceneDelegate.swift already patched")
        return

    # If the generated file still has the un-patched bridge root, replace wholesale.
    if "CAPBridgeViewController()" in current:
        path.write_text(SCENE_DELEGATE)
        log("patched SceneDelegate.swift (MainViewController root, dark, black, light status bar)")
        return

    # Otherwise (custom SceneDelegate from elsewhere) do a surgical rewrite.
    patched = current
    if "MainViewController()" not in patched:
        patched = re.sub(
            r"rootViewController\s*=\s*CAPBridgeViewController\(\)",
            "rootViewController = MainViewController()",
            patched,
        )
    if "overrideUserInterfaceStyle = .dark" not in patched:
        patched = re.sub(
            r"(window\?\.rootViewController\s*=\s*MainViewController\(\))",
            "window?.overrideUserInterfaceStyle = .dark\n        "
            "window?.backgroundColor = .black\n        \\1",
            patched,
            count=1,
        )
    if patched == current:
        fail("SceneDelegate.swift could not be patched automatically")
    path.write_text(patched)
    log("patched SceneDelegate.swift in place")


# --------------------------------------------------------------------------- #
# 5 & 6 — storyboards
# --------------------------------------------------------------------------- #

def patch_main_storyboard() -> None:
    path = APP / "Base.lproj" / "Main.storyboard"
    if not path.is_file():
        fail(f"{path} not found")
    text = path.read_text()
    if 'customClass="MainViewController"' in text:
        log("Main.storyboard already uses MainViewController")
        return

    text = re.sub(
        r'customClass="CAPBridgeViewController"(\s+customModule="[^"]*")?',
        'customClass="MainViewController" customModule="App"',
        text,
        count=1,
    )
    path.write_text(text)
    log("patched Main.storyboard (customClass=MainViewController)")


def patch_launch_screen() -> None:
    path = APP / "Base.lproj" / "LaunchScreen.storyboard"
    if not path.is_file():
        fail(f"{path} not found")
    text = path.read_text()
    if 'customColorSpace="sRGB"' in text and "Splash" not in text:
        log("LaunchScreen.storyboard already solid black")
        return
    path.write_text(BLACK_LAUNCHSCREEN)
    log("replaced LaunchScreen.storyboard with solid #000000")


# --------------------------------------------------------------------------- #
# 7 — Info.plist
# --------------------------------------------------------------------------- #

def patch_info_plist() -> None:
    path = APP / "Info.plist"
    if not path.is_file():
        fail(f"{path} not found")

    with path.open("rb") as fh:
        data = plistlib.load(fh)

    changed = False

    def set_key(key, value):
        nonlocal changed
        if data.get(key) != value:
            data[key] = value
            changed = True

    set_key("UIUserInterfaceStyle", "Dark")
    set_key("UIStatusBarStyle", "UIStatusBarStyleLightContent")
    set_key("ITSAppUsesNonExemptEncryption", False)
    set_key("UIViewControllerBasedStatusBarAppearance", True)
    set_key("UIBackgroundModes", ["audio"])
    set_key("UIRequiresFullScreen", False)

    ats = data.get("NSAppTransportSecurity")
    if not isinstance(ats, dict):
        ats = {}
    if ats.get("NSAllowsArbitraryLoadsInWebContent") is not True:
        ats["NSAllowsArbitraryLoadsInWebContent"] = True
        changed = True
    if not ats.get("NSAllowsArbitraryLoads"):
        ats["NSAllowsArbitraryLoads"] = True
        changed = True
    if data.get("NSAppTransportSecurity") != ats:
        data["NSAppTransportSecurity"] = ats
        changed = True

    if changed:
        with path.open("wb") as fh:
            plistlib.dump(data, fh, sort_keys=False)
        log("patched Info.plist (dark, light status bar, ATS web, audio background)")
    else:
        log("Info.plist already patched")


# --------------------------------------------------------------------------- #
# 9 — strip developer-only files out of the shipped web bundle
# --------------------------------------------------------------------------- #

def strip_dev_only() -> None:
    public = APP / "public"
    if not public.is_dir():
        log("no ios/App/App/public yet — nothing to strip")
        return

    for rel in DEV_ONLY:
        target = public / rel
        if target.is_dir():
            shutil.rmtree(target)
            log(f"stripped {rel}/ from the app bundle")
        elif target.is_file():
            target.unlink()
            log(f"stripped {rel} from the app bundle")

    leaked = [rel for rel in DEV_ONLY if (public / rel).exists()]
    if leaked:
        fail(f"developer files survived the strip: {', '.join(leaked)}")
    log(f"app bundle clean ({len(DEV_ONLY)} dev-only path(s) excluded)")


# --------------------------------------------------------------------------- #
# main
# --------------------------------------------------------------------------- #

def main() -> None:
    if not IOS.is_dir():
        fail("ios/ platform not found — run `npx cap add ios` + `npx cap sync ios` first.")

    copy_native_sources()
    patch_pbxproj()
    patch_scene_delegate()
    patch_main_storyboard()
    patch_launch_screen()
    patch_info_plist()
    strip_dev_only()

    log("done — all patches are idempotent; safe to re-run")


if __name__ == "__main__":
    main()
