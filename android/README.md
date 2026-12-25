# Mana Ooru for Android

Open this directory as a standalone Android Studio project. Use JDK 17, Gradle 8.11.1 and Android SDK 36. With Gradle on PATH run `gradle assembleDebug bundleRelease`. The APK uses a separate .debug ID. Without the upload key the release bundle is unsigned. The manual "Android release" workflow (`.github/workflows/android-release.yml`) builds the signed one. Never commit keys, passwords or signed packages.

The launcher targets Android 8 and above. It shares the production site, browser login, offline cache and language controls. A supported browser uses a Trusted Web Activity. Other browsers may display their controls. Native notification delegation and billing are not included. Shortcuts are installed on the first successful shortcut registration.

## Release checks

Run `python check_release.py` in this folder to check the package, version, HTTPS filter and app statement.
For a release, set PLAY_CERT_SHA256 to the public Play app signing certificate fingerprint from Play Console (colon-separated).
Run `python check_release.py --live --previous-code N` with N replaced by the highest version code already uploaded.
It also checks the live JSON, matching package, signing fingerprint and version increase. It never signs or uploads a build.
A successful check still needs the device tests below.


1. Confirm the package ID before the first Play upload. Increase versionCode for every subsequent upload. Use Play App Signing and keep an encrypted backup of the upload key.
2. Set ANDROID_PACKAGE to the release application ID and ANDROID_CERT_SHA256 to the Play app signing certificate fingerprint on the server. Confirm https://mana-ooru.com/.well-known/assetlinks.json includes both. Keep debug keys out of production.
3. Install from the internal test track. Verify the home screen, Telugu and English, long-press shortcuts for shops, buses and this week, Back, offline reload after a visit, and the HTTPS browser fallback. Confirm the Play-signed build opens without the address bar in a supported browser.
4. Check the privacy notice, website data collection, user submissions, ads, app access, news content, audience and rating with the account owner before submitting declarations. Use actual phone screenshots.

## Store page

The words are in `store/<language>/` (title, short and full text) and the pictures are in `store/`. The answers for Play Console are in [docs/ANDROID_APP.md](../docs/ANDROID_APP.md).

## Versions

The proposed Play ID is `com.mana_ooru.app`. Verify it in Play Console before release. Deploy the web shortcut handler first. Select a city in the app and check all long-press shortcuts after switching cities. Only advertise cities that have launched.

Version 1.2.0 (code 3) adds a fourth launcher shortcut for the Bengaluru resident dashboard. Test on a launcher that permits four shortcuts. Check the other three still follow the selected city.

Version 1.3.0 (code 4) opens links to mana-ooru.com in the app. Android allows this only after step 2 above; until then the links open in the browser. GitHub builds the app and runs its tests whenever this folder changes (`.github/workflows/android.yml`).

Version 1.4.0 (code 5) uses the Mana Ooru pin as its icon, in place of Pattikonda's tomato. The four shortcuts are Shops, Doctors, Buses and This week, and all follow the town the phone remembers. "My apartment" was for Bengaluru only. The first opening asks for the town (`/?source=android-app`, `frontend/src/components/FirstTown.tsx`).

Version 1.5.0 (code 6) has no health parts, so no Doctors shortcut; one kept on the home screen from an older version is turned off. Links opened in the app carry `source=android-link`, which tells the site it is in the app. The site takes the mark out of the address again.

## Device tests

Run these on a real phone with the Play-signed build before a release. They can't be done on a build machine.

| Test | What should happen |
| --- | --- |
| Fresh install | Asks "Which is your town?", without an address bar. The next opening goes straight to that town. The shortcuts work. |
| Upgrade from the version before | The town, language and saved pages are kept. |
| Tap a mana-ooru.com link in WhatsApp | The same page opens in the app. Back returns to WhatsApp or the app's home page. |
| No default browser, or Chrome disabled | The page opens in another browser. The app doesn't keep restarting. |
| Airplane mode after a visit | Pages seen before open, with the time they were saved. |
| Very weak signal | A saved page appears within about 15 seconds, marked "Weak signal". |
| Site updated while the app is open | The page being read stays. The next page opens in the new version. |
| Alerts blocked, then allowed in phone settings | The Alerts page says how to allow them, then shows the choices without a reload. |
| "Show a test alert" on the Alerts page | A notification appears. If not, the phone itself is blocking the browser's notifications. |

Alerts come from the browser that shows the app (usually Chrome), so its notification permission counts, not the app's own.

### Verify a test phone

Install the current internal-track build on one authorized Android 12+ device. After Android has checked the domain, run `python android/check_release.py --device` from the repository root with adb on PATH. This reads the installed version code and [Android domain status](https://developer.android.com/training/app-links/verify-applinks). It does not change defaults. Combine with `--live` to also compare the website with the Play certificate.

Tap https://mana-ooru.com/journey/hyderabad?day=4&lang=te from a message. Confirm the app opens day four in Telugu, then try a second link for day two. Check the user's supported-link settings if the browser opens. Confirm location denial still allows manual visits.
