# Mana Ooru for Android

Open this directory as a standalone Android Studio project. Use JDK 17, Gradle 8.11.1 and Android SDK 36. With Gradle on PATH run `gradle assembleDebug bundleRelease`. The APK uses a separate .debug ID. Without the upload key the release bundle is unsigned. The manual "Android release" workflow (`.github/workflows/android-release.yml`) builds the signed one. Never commit keys, passwords or signed packages.

## Version 1.5.0 (6)

Android 8 and newer. The native directory fetches public towns, localities and nearby places. Searches and favourite flags stay on the device. Places are filtered by an explicit set of categories, within 5 km of the chosen centre, up to 1,000 results. Saved results apply to the selected area. Network access is required. Only /shops is an App Link. The old launcher shortcuts are retired on upgrade.

## Release checks



Run `python check_release.py` in this folder to check the package, version, HTTPS filter and app statement.
For a release, set PLAY_CERT_SHA256 to the public Play app signing certificate fingerprint from Play Console (colon-separated).
Run `python check_release.py --live --previous-code N` with N replaced by the highest version code already uploaded.
It also checks the live JSON, matching package, signing fingerprint and version increase. It never signs or uploads a build.
A successful check still needs the device tests below.


## Device tests

1. Test a fresh installation and upgrade from code 5. Launch from the home screen and a previously pinned shortcut. Confirm neither opens the website.
2. Check the /shops App Link. Try /clinic-token, /doctors, /owner and /app-review separately. They must stay outside this application.
3. Choose Pattikonda, Bengaluru and Vijayawada. Change neighbourhood, filter categories, search, clear search, save a place and reopen in the same area. Verify map handoff and a phone without a map handler.
4. Test airplane mode and refresh after reconnection, a narrow phone with large text, and English, Telugu and Kannada. Check the status bar, keyboard and navigation bar.
5. Run `python android/check_release.py --device` with one authorized Android 12+ device. Record the installed version and result. See [Play checklist](../docs/ANDROID_APP.md).
