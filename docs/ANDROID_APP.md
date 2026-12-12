# Pattikonda app in the Google Play Store

The maintained Android project is now in [android](../android/README.md). Use it for release builds. The Bubblewrap walkthrough below is an alternative. Do not create a second listing or reuse the example declarations without checking the live service.


The website already works like an app (it can be installed from the browser, works offline for
recent pages and sends alerts). To put it **in the Play Store** we wrap it as a
*Trusted Web Activity* (TWA): a small Android app that opens the website full-screen, without the
browser's address bar. Every change to the website shows in the app straight away. There is no
separate app code to maintain.

**Cost:** a Google Play developer account, US$25 once (about ₹2,100). Nothing per month.
**Time:** about an hour of your time, then Google's review (usually 1–7 days; new personal accounts
must first run a closed test with 12 testers for 14 days).

---

## Before you start

- The site is live on its real domain with HTTPS (for example `https://pattikonda.in`).
- `https://YOUR-DOMAIN/manifest.webmanifest` opens and shows the app name and icons.
- A computer with **Node.js 18+** (Windows, Mac or Linux). Bubblewrap downloads the Android tools it
  needs (JDK and Android SDK) the first time; allow about 2 GB.

## 1. Create the Play developer account

1. Go to <https://play.google.com/console> and sign in with the Google account that will own the app.
   Use a shared/organisation account rather than a personal one if several people run the site.
2. Pay the US$25 registration fee and verify your identity (Aadhaar/PAN and phone).

## 2. Build the app with Bubblewrap

```bash
npm install -g @bubblewrap/cli
mkdir pattikonda-app && cd pattikonda-app
bubblewrap init --manifest https://YOUR-DOMAIN/manifest.webmanifest
```

Answer the questions like this (press Enter to accept a suggestion):

| Question | Answer |
| --- | --- |
| Domain | your domain, e.g. `pattikonda.in` |
| Application name | `Pattikonda · పత్తికొండ` |
| Short name | `Pattikonda` |
| Application ID (package) | `in.pattikonda.app` (or `com.yourname.pattikonda`; it can never change later) |
| Display mode | `standalone` |
| Status bar colour | `#145A3E` |
| Splash screen colour | `#FBF6EE` |
| Notification delegation | **Yes** (alerts then appear as the app's own notifications) |
| Location delegation | No |
| Play Billing | No |
| Signing key | create a new one; **keep the `.keystore` file and both passwords safe** (back them up). |

Then build:

```bash
bubblewrap build
```

This makes `app-release-bundle.aab` (for the Play Store) and `app-release-signed.apk` (to try on a
phone: copy it over and open it).

## 3. Prove the app and the website belong together

Android only hides the browser bar if the website says the app is its own. The site serves this at
`https://YOUR-DOMAIN/.well-known/assetlinks.json`, built from two settings:

1. Get the fingerprint. In **Play Console → your app → Test and release → App integrity → App
   signing**, copy the **SHA-256 certificate fingerprint** of the *app signing key* (Google signs
   the app it delivers). For the APK you built yourself, also run
   `bubblewrap fingerprint` and copy that one.
2. On Render (Dashboard → your web service → Environment), set:
   - `ANDROID_PACKAGE` = `in.pattikonda.app` (the Application ID from step 2)
   - `ANDROID_CERT_SHA256` = the fingerprint(s), separated by commas, e.g.
     `AB:CD:…:12, 34:56:…:EF`
3. Save (Render redeploys), then open `https://YOUR-DOMAIN/.well-known/assetlinks.json`: it should show
   your package name and fingerprints.

If the app shows a browser bar at the top, the fingerprint is wrong or missing.

## 4. Store listing (copy and adapt)

- **App name:** Pattikonda · పత్తికొండ
- **Short description (80 chars):** Tomato prices, buses, notices and shops of Pattikonda, in Telugu & English
- **Full description:**

  > Pattikonda in your pocket. Today's tomato and groundnut prices at the market, bus timings to
  > Gooty, Anantapur, Kurnool and Adoni, power and water notices, doctors' OPD timings, emergency
  > numbers, shops and function halls, local news, wishes, cricket and kabaddi scores, and daily
  > farm advice from the weather forecast. In Telugu and English. Free, no sign-up.
  >
  > పత్తికొండ మీ చేతిలో: మార్కెట్ ధరలు, బస్సు సమయాలు, కరెంట్/నీటి ప్రకటనలు, వైద్యులు, దుకాణాలు,
  > ఫంక్షన్ హాళ్లు, స్థానిక వార్తలు, రైతు సలహాలు — తెలుగు, ఇంగ్లీషులో. ఉచితం.

- **Category:** News & Magazines (or Lifestyle). **Contact email:** a shared one.
- **Privacy policy URL:** `https://YOUR-DOMAIN/privacy`
- **Screenshots:** at least 2 phone screenshots (Home, prices, buses, morning card). Take them on a phone.
- **Feature graphic:** 1024×500 image; the market painting from the home page works well.

### Data safety form (what the site actually does)

- Data collected: **Name and phone number** only when someone *chooses* to post (board, wishes,
  local news, enquiries, blood requests); used for that post and for editors to check it.
  Not shared with third parties, except the business a wedding enquiry is sent to.
- Approximate location: **No** (the "near me" button uses location only in the browser and does not
  send it to us).
- Analytics: daily page counts only, no personal identifiers, no cookies.
- Data is encrypted in transit (HTTPS). People can ask for deletion through the Contact page.
- No ads SDK in the app (AdSense, if switched on, runs only on the website pages after consent).

## 5. Upload and publish

1. Play Console → **Create app** → name, language (English, with Telugu listing added later), free.
2. Fill in **App content** (privacy policy, ads, content rating questionnaire, target audience 13+,
   data safety as above).
3. **Testing → Closed testing**: upload `app-release-bundle.aab`, add at least 12 testers'
   Gmail addresses (editors, friends, shop owners), keep it running 14 days.
4. Then **Production → Create new release** → upload the same `.aab` → roll out.

## Updating the app

You almost never need to: website changes appear in the app immediately. Rebuild only to change the
app's name, icon or colours: change the version in `twa-manifest.json`, then `bubblewrap update`,
`bubblewrap build`, and upload the new `.aab`.
