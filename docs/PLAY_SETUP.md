# Google Play: the owner's part

About five short jobs, each done once. After them, new versions and store-page changes are sent from GitHub. Making the app public always stays a button the owner presses.

**Never send anyone the Google password, a code from your phone, or the file from job 2. Don't paste them in a chat.**

Button names in Google's pages change now and then. If one looks different, stop and send a screenshot (without passwords).

## 1. Create the app

1. Open https://play.google.com/console and choose **Create app**.
2. App name: `Mana Ooru: Your Town Guide`. Package name: `com.mana_ooru.app` (with the underscore; it can never change). Default language: **English (India) – en-IN**. Choose **App** and **Free**.
3. Read and tick the declarations, then **Create app**.

## 2. Run the setup script

It needs no installing: it runs in Google's own Cloud Shell, in the browser. It needs no payment card.

1. Sign in with the **same Google account** and open https://shell.cloud.google.com. If Google asks you to accept its terms or to **Authorize**, do so.
2. Paste this and press Enter:

   ```
   rm -rf mana && git clone -q --depth 1 https://github.com/rajuerladinny/Mypattikonda mana && bash mana/android/play_setup.sh
   ```

   If it stops with "terms of service 'universal' must be accepted", open https://console.developers.google.com/terms/universal, accept, and run the line again.
3. After a minute or two the browser downloads **mana-ooru-github-secrets.txt**. The screen also shows an address that starts with `play-upload@`. Copy the address.
4. Keep the file in your password manager. If it is ever lost, Google can replace the upload key, so the app is not lost.

If it stops with an error, run the same line again. It keeps what it already made.

## 3. Put three values in GitHub

1. Open https://github.com/rajuerladinny/Mypattikonda/settings/secrets/actions.
2. The file has three parts, each with a **Name** and a **Value**. For each: **New repository secret**, paste the name, paste the value, **Add secret**.
3. Delete the file from Downloads once it is in your password manager.

## 4. Let the helper account send versions

1. In Play Console, on **All apps** (not inside an app): **Users and permissions**, **Invite new users**.
2. Email: the `play-upload@…` address from job 2.
3. **App permissions**, **Add app**, Mana Ooru. Tick only:
   - View app information (read-only)
   - Release apps to testing tracks
   - Manage testing tracks and edit tester lists
   - Manage store presence
4. **Don't** tick "Release to production", anything about money, or "Admin". Then **Invite user**.

## 5. Upload the first version by hand

Google takes the very first one only from a person. The signed file comes from GitHub: Actions, Android release, the latest run, `mana-ooru-android-…` (a zip; the file inside ends in `.aab`).

1. Play Console: Mana Ooru, **Test and release**, **Testing**, **Internal testing**, **Create new release**.
2. If asked about signing, accept **Play App Signing** with a Google-generated key.
3. Upload the `.aab`, press **Next**, **Save**. Start the rollout if Play allows it now.

## What happens then (not the owner's work)

From GitHub: Actions, Android release, Run workflow, on `main`:

| Choice | What it does |
| --- | --- |
| build only | Builds and signs. Sends nothing |
| internal test, closed test | Builds, signs and sends to that test. Raise `versionCode` first |
| saved version to closed test | Puts a version Play Console already has (box "version") on the closed test, in place of the one there |
| store page | Sends the words and pictures in `android/store/` |
| signing certificate | Prints Google's signing certificate, for `ANDROID_CERT_SHA256` on Render |

After Google turns a version down, it doesn't take changes for review from here. The run then says "SAVED, NOT SENT": the owner checks the forms and sends them from Play Console, Publishing overview.

How it signs in: GitHub vouches for the run and Google gives a pass that lasts 30 minutes. Google accepts only this repository's `main` branch, and no Google key is stored. To switch it off, remove the user in Play Console.
