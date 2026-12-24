# Mana Ooru Android release · version 1.5.0 (6)

Google rejected Alpha 5 on developer account eligibility. Google did not identify an exact category. Do not resubmit the old bundle or change its declaration to describe the new build.

## Before another review

- Build a signed bundle using the existing upload key and package com.mana_ooru.app. Use the internal track first. Complete [device checks](../android/README.md) including upgrading and testing App Links.
- Confirm the service supplies only public listings. Check categories and sample real results. Audit network logs, retention, IP processing and map handoff before completing Data safety and privacy disclosures. The native UI does not sign in, handle money, collect GPS coordinates, run advertisements or manage healthcare.
- Replace old screenshots with 2–8 actual phone JPEGs in each android/store/{locale}/directory-v6/ folder. Inspect the feature graphic too. Verify the three translations and preview every locale before uploading. The old website screenshots are historical only.
- Check every active release and app-wide declaration together. Reconcile Health, App access, Ads, Financial features, Data safety, content rating, age targeting and the public privacy URL. The native directory needs no credentials. Keep the website's separate data practices clearly identified.
- Confirm Google Play accepts the account type for this distribution. If the restriction remains, request policy clarification or use a verified organization where required. [Requirements](https://support.google.com/googleplay/android-developer/answer/10788890) · [Health guidance](https://support.google.com/googleplay/android-developer/answer/14738291)
- Replace rejected Alpha 5 with the tested bundle. Recheck the India tester group and reviewer instructions. Submit only after the above checks. Verify an actual group member can install before starting the test count.

## Historical context

Version 5 used a browser launcher, with website logins, health services, notifications and private demo access. Website declarations and old screenshots do not describe the current native client.
