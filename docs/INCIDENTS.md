# When something goes wrong

For the site's admins. Start with the first line of the section that fits. Write down the time and what you did as you go.

Keep names, numbers and passwords out of GitHub, screenshots and chat groups. This file is public: record real incidents privately.

## Who does what

- **Admin:** can do every step in the site itself (Editor → Users, Activity, Delete requests).
- **Owner:** also has the Render, Cloudflare and GitHub accounts, which the steps marked **(owner)** need.
- **Town editor:** tells an admin at once, and changes nothing.

## The site is down

1. Open https://mana-ooru.com/api/health on another network, such as mobile data. `{"ok":true}` means the site and its database work, and the problem is your connection or one page.
2. **(owner)** Render → the website → **Events**. If it broke right after a deploy, choose the last good deploy → **Rollback**.
3. **(owner)** No recent deploy: Render → the website → **Logs**, then the database's page. If the database is up and the website is not, **Restart** the website.
4. **(owner)** Both look fine: check https://status.render.com and https://www.cloudflarestatus.com. If one of them is down, wait. Changing settings makes it worse.
5. The database is damaged or gone: go to "Bringing the data back".

## An editor's account was stolen

Signs: changes nobody made, or an editor whose phone or email was taken.

1. **Editor → Users → that person → Deactivate.** This signs the account out everywhere at once.
2. **Editor → Activity → "Changes made by"** and choose the person. Go through the list. **Undo** what they didn't do.
3. Look for phone numbers, UPI IDs and links that changed on shops. Those cost people money. Call the shop if unsure.
4. Was it an admin account? Check **Users** for accounts you don't know and deactivate them. An admin can also see private numbers, so read "Private details got out".
5. Call the person. Set a new password and ask them to turn two-step sign-in on again before you activate the account.
6. **(owner)** If you can't tell which account it was: Render → the website → Environment → change `SECRET_KEY`. Everyone has to sign in again. **Never change `DATA_KEY`.**

## Private details got out

Private details are phone numbers, names with an address, messages, donor and member entries.

1. **Stop it first.** Hide the post, deactivate the account, or roll back the deploy.
2. Write down when it started, when you noticed, what kind of details, and about how many people.
3. **Report it.** These are the rules as we understand them on 22 December 2026. This is not legal advice, so ask a lawyer if people's details really got out.
   - **CERT-In** asks website operators to report listed kinds of security incident **within 6 hours** of noticing. The form and address are on https://www.cert-in.org.in.
   - **The Data Protection Board:** from **13 May 2027**, tell the Board and the people affected without delay, and send the Board the details within 72 hours.
4. **Tell the people affected,** also before 2027. Call them, or use the text below.
5. If a password or key was in it, change it: "Which key does what".

> Mana Ooru: on [date] a mistake on our site let others see your [phone number]. We fixed it on [date]. Please be careful with calls or messages asking for money or an OTP. Questions: [grievance officer's name and number]. We are sorry.

## Something bad was published

1. Hide it from its editor tab, or **Undo** it in Activity.
2. If a phone alert went out with it, send a short correction from **Alerts**. An alert that was sent can't be called back.
3. For a complaint about a person, a child or a photo: hide first, decide after.

## Bringing the data back

Choose the way that loses least.

| Way | You lose | When |
| --- | --- | --- |
| **Undo** in Activity | nothing | a few wrong changes |
| **Render's own recovery (owner)** | a few minutes | the last 3 days, while Render's database page still works |
| **Our nightly backup (owner)** | up to a day | older damage (30 days), or Render's recovery is not available |

**Before you start (owner):** suspend the website in Render, so nobody writes to a database you are about to leave. Don't delete the old database until a week later.

**Render's own recovery (owner)**
1. Render → the database → **Recovery** → choose a time just before the damage. It must be at least 10 minutes ago. Render makes a new database next to the old one.
2. Put the new database's **Internal Database URL** in `DATABASE_URL` on the website **and** on the backup job.
3. Change `SECRET_KEY` on the website. Without this, a stolen sign-in that was cancelled later works again.
4. Resume the website, then do "Afterwards".

**Our nightly backup (owner)**
1. Render → New → PostgreSQL 17, same region (Singapore). It must be empty. A second database costs money while it exists.
2. On the **backup job**, set `DATABASE_URL` to the new database and `RESTORE_LATEST` to `1`. For an older backup also set `RESTORE_NAME` to its file name, for example `pattikonda-2026-12-20-2031.dump`. A wrong name stops the job and lists the right ones.
3. **Trigger run**. The log must end with `restored … tables`. It refuses a database that already has tables. Every editor is signed out.
4. **Remove `RESTORE_LATEST` and `RESTORE_NAME`**, or tonight there is no backup.
5. Set `DATABASE_URL` on the website to the new database and resume it. Leave `DATA_KEY` as it is.

**Afterwards, both ways**
- Open the home page of each town, sign in, and open **Blood**: a donor's number you can read means `DATA_KEY` is right.
- Passwords are the old ones again. If an account was stolen, reset it once more.
- **Delete requests** that were finished after the backup are open again. Do them again. A request that was both sent and finished in the lost hours is gone, with the person's data back: if you remember one, call the person.
- Accounts closed after the backup are open again: close them.
- Tell editors which hours were lost, so they can enter them again.
- The next morning, check that Stats → System health shows a new backup.

## Which key does what

| Setting in Render | If it leaks |
| --- | --- |
| `SECRET_KEY` | Change it. Everyone signs in again, nothing is lost. |
| Database password | New credentials in Render, then the new URL in `DATABASE_URL` on the website and the backup job. |
| Storage keys (`AWS_…`) | New token in Cloudflare R2, change it on both, delete the old token. The backups hold people's details, so treat this as "Private details got out". |
| `DATA_KEY` | **Don't just change it:** donors' and members' numbers would become unreadable. Ask for help first. Keep a copy in your password manager. |

## After every incident

Write down privately: when it started, when we noticed and how, who was affected, what we did, when it was over, and one thing that would have stopped it. Then do that one thing.

## Recovery exercises

`backend/recovery_exercise.py` loses a throwaway database holding the site's real public lists and made-up people, brings it back from the backup, and times it. GitHub runs it on every pull request (the "recovery" check) on PostgreSQL 17, the version the live site uses. It checks that every table has the same number of rows, encrypted numbers can be read, a cancelled sign-in stays cancelled, a finished delete request is open again, and the next backup works.

| Date | What | Result |
| --- | --- | --- |
| 22 Dec 2026 | Throwaway data, PostgreSQL 16, on a development machine | Passed. 121 tables, 110,917 rows, 5.2 MB backup. Restored in 2.3 s, site answering after 11.5 s in all. |
| 22 Dec 2026 | Throwaway data, PostgreSQL 17, on GitHub | Passed. The same tables and rows. Restored in 1.1 s, site answering after 7.7 s in all. |

These times are for the computer's part only. The steps in Render, making a database and copying two settings, take a person longer, and the live server is slower. Not yet tried: a restore of a real nightly backup into a spare database, and Render's own recovery.

Repeat after a change to backups or hosting, and otherwise every six months.
