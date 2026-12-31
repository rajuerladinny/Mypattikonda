# Mana Ooru · Android closed test

Use the build installed through Google Play. Record version, Android version, language and result. Keep test identities, private URLs and screenshots containing personal data out of the repository.

## Before testing

- [ ] Run `python android/check_release.py --previous-code 5` for build 6 and `python android/play_upload.py --check`. The second command compares all three descriptions with the eight reviewed links in [play_upload.py](../android/play_upload.py). It does not check the network.
- [ ] Open each source in the [English listing](../android/store/en-IN/full.txt) on mobile data and Wi-Fi while signed out. Compare the page content and issuing authority with the app and demo. Record any block, challenge, wrong page or missing information. Follow [source checks](ANDROID_APP.md#government-source-checks) before changing a destination.
- [ ] Verify approval and availability on Closed testing → Alpha. Keep internal testers separate. Record the day Play shows 12 genuine users opted in and monitor continuity for 14 days. Group membership alone does not count.

## Device checks

Repeat on a Pixel 9 and a lower-cost Android phone. Use an approved test profile for private roles.

| Task | Expected result |
| --- | --- |
| Install, then reopen | The first launch offers a town. A saved town opens again, unless the phone is in another published town: then that one opens, with a way back. |
| Upgrade an existing installation | Preferences survive. Run `python android/check_release.py --device` with one authorised phone. |
| Travel to Bengaluru with Pattikonda saved | Keep Pattikonda. Offer a switch after a reliable location fix. Confirm Switch and Stay separately. |
| Deny location or go offline | Town picker remains usable without a GPS prompt. A previously saved page can be reopened offline. |
| Open a shared Hyderabad page and return from Maps | The named page opens and the saved home remains unchanged. |
| Open donor, clinic and doctor links | Android hides the forms. The regular website retains them. |
| Compare a local and a nearby market | Confirm the reporting market, date, unit and source before sharing. Compare against the same dated report. |
| Opt into a test alert, then stop it | One opted-in device receives the test. No further delivery after opting out. |

## Feedback record

Use a private sheet. Keep one row per attempt and record the retest after each fix.

| Day | Device and build | Language | Task | Expected | Observed | Severity | Fix or issue | Retest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

Summarise recurring issues, participation and improvements in [progress](PROGRESS.md). Check eligibility in Play Console before applying for production access. A public rollout requires a separate decision.
