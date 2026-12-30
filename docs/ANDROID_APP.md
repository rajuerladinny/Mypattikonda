# Mana Ooru on the Play Store

The app is a small launcher in [`android/`](../android/README.md) that opens mana-ooru.com full screen. Changes to the website show in the app without a new release. Its Play ID is `com.mana_ooru.app`, which can never change after the first upload.

**The app has no health parts.** Doctors, clinics, pharmacies, clinic tokens, blood donors, the Nipah page and health news are left out of the app (since version 1.5.0, code 6). Google lets only organisation accounts offer health services, and ours is a personal one; it turned version 5 down for that on 24 December 2026. The editors' screens (/admin) are left out too, as they list doctors and donors. The website keeps them all. `frontend/src/inApp.ts` does this and `frontend/e2e/in-app.spec.ts` opens every page as the app. A new page or list about health must go through `forApp` or carry its category, or that test fails. Emergency numbers, with 108, stay.

Store words and pictures: `android/store/`. This page has the steps and the answers for Play Console. Check the answers again whenever the site starts keeping something new.

## Steps

1. **The owner's part**, once: create the app, make the upload key, let GitHub send versions, upload the first version. Step by step in [PLAY_SETUP.md](PLAY_SETUP.md). Language English (India), app, free, Play App Signing.
2. **Store page.** GitHub → Actions → Android release → "store page" sends the words and pictures in `android/store/`.
3. **Forms.** The owner copies the answers below into Play Console.
4. **Internal test.** Run "signing certificate", then on Render set `ANDROID_PACKAGE=com.mana_ooru.app` and `ANDROID_CERT_SHA256` to what it prints. Then run `python android/check_release.py --live` and the device tests in `android/README.md`.
5. **Closed test.** A personal developer account made after 13 November 2023 needs at least 12 testers who stay opted in for 14 days in a row, for each app. Ask 15 to 20 people. ([Google's rule](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en))
6. **Production.** Apply for access, answer Google's questions about the test, then release.

## Before step 5

Google asks that people [accept the posting rules before they post, and can report and block](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en). Reporting, the editors' check before a post appears and hiding a post after several reports exist. Since 23 December 2026 the site also asks people to agree to the rules before a phone's first post, and each person's post has a "Hide this person's posts" button beside "Report" (undo on the spot or on /delete-my-data). Nothing is left to build here.

## Store settings

| Field | Answer |
| --- | --- |
| Category | Travel & Local |
| Website | https://mana-ooru.com |
| Privacy policy | https://mana-ooru.com/privacy |
| Delete data | https://mana-ooru.com/delete-my-data |
| Contact email | Shown publicly. The owner chooses it in Play Console; use a separate address, not a personal one |

## Government source checks

On 30 December 2026, Google flagged a broken or inaccessible source in the English (India) full description and in the app. The reviewer image shows HTTP 403 without an address. Check both old portal links. The rejection does not establish which host refused access.

1. After deployment, check the production site and the separate reviewer site. On both, open the pension and national scholarship pages from the app. Verify the visible source, disclaimer, destination and language. Check the other public information pages too, including market reports.
2. In a fresh signed-out phone browser, open every source in each localized full description over mobile data and Wi-Fi. Verify the relevant content loads without a login, blocked region, challenge or error page. A successful HTTP status alone is insufficient. Replace inaccessible links with accessible primary sources and test again.
3. Compare the three descriptions in Play Console with the drafts under `android/store`. Review the app access instructions, declarations, testing track and pending edits before sending for review. A Git merge does not submit a Play listing.

The startup seed updates individual fields only when they still match the original starter text. Custom edits and verification dates stay intact. Only the unmodified national scholarship guide is also corrected for scope if it inherited Andhra Pradesh. Verify it in Bengaluru and Hyderabad, and check that Andhra Pradesh pensions remain local. No schema change is required. Reverting code does not revert existing records. If necessary, correct the affected records in Editor → Schemes with newly checked sources.

## App content

| Question | Answer |
| --- | --- |
| App access | Select restricted access. Public browsing is open. See the reviewer access checks below before saving. |
| Ads | Yes. Local businesses' ads, marked "Sponsored" |
| Target audience | 18 and over. Not made for children |
| News app | No. Headlines link to the newspapers and are a small part. Do not choose the News & Magazines category |
| Government app | No. The store text says so and names official sources ([rule](https://support.google.com/googleplay/android-developer/answer/9514050?hl=en)) |
| Financial features | None. "Pay by UPI" opens the person's own UPI app |
| Health | "My app does not have any health features". True only from version 6: send the form together with that version, never with version 5 |
| Advertising ID | Not used |

Content rating: no violence, sexual content, drugs or gambling. Yes, people can post content others see. Yes, some features use location. No digital purchases.

## Reviewer access and submission order · 24 December 2026

Play Console requires Sign in details before Target audience, then Target audience before Data safety can be submitted. The saved Data safety draft has responses for all currently selected categories. Reconcile the preview with the running release before saving. It includes categories beyond the initial inventory below.

1. Prepare dedicated reviewer accounts or private links for each restricted role. Use an isolated copy with fictional records. Include approved merchant and association access (the app has no clinic or editor role). Confirm no route exposes live residents, sends a real notification or changes production listings. Never share a production administrator account.
2. From a clean session, verify every link and sign-in, including after logout. Confirm access works without personal devices, location checks or one-time codes. Record only the result here. Put reusable review details directly in Play Console, never in GitHub.
3. In Sign in details choose Yes and Add details. Give the entry point, exact steps and test data for each role. Confirm full access only after testing. Save, then complete Target audience using the intended 18+ audience above.
4. Review Data safety, including accounts provisioned outside the app, deletion, financial information, messages and diagnostics. Do not replace the existing draft with the shorter planning table below. Save once the disclosures match the release.
5. Keep production inactive during testing. Record the closed test start only once 12 people have opted in. Check continuity for 14 days.

## Data safety

Drafted from the code on 23 December 2026. All of it is optional except the daily counts, none is sold, and all is sent over HTTPS. People can ask for deletion.

| Google's data type | Collected | Why | Kept |
| --- | --- | --- | --- |
| Name, phone number, email, address | Yes, when someone posts, books, claims a shop or writes to us | App functionality | See the list on /privacy |
| Approximate and precise location | Yes, when someone taps "I'm here", adds a place, reports an issue or asks what is near. Readings from residents are rounded to about 11 m | App functionality | "I'm here" readings: at most 30 days |
| Photos | Yes, with a post | App functionality | With the post |
| Other content people write | Yes | App functionality | With the post |
| Health information | No. The blood donor pages are not in the app | | |
| App interactions | Yes, as daily totals | Analytics | No link to a person |
| Device or other IDs | Yes: the alert address, and one-way marks of a random number and the connection that stop double votes | App functionality, fraud prevention | Until alerts are off; one year |

**Shared:** a post shows the name and number its writer chose to show, and a booking or enquiry goes to the worker or shop it was sent to. The person starts both, which Google does not count as sharing. If AdSense is switched on, this table and "Advertising ID" must be done again first.
