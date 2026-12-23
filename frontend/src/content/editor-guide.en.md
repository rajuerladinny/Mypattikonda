# Editor guide

Sign in at **/admin** with the email and password an admin gave you. Everything you change is recorded in **Activity**, and an admin can undo it.

## Every day
- **Market prices** (Prices tab): the quickest way is **Import from Agmarknet**: download the Pattikonda market's daily report as CSV from the Agmarknet portal and upload it. Or pick a crop and type the day's minimum, most common and maximum price (tomato and onion per kg, other crops per quintal) and the source. Re-entering a date replaces it. The first tomato price of the day is sent as a phone alert to people who asked for it.
- **Inbox**: read new messages, contributed photos and event submissions. Mark each as *In review*, *Resolved* or *Rejected*. A message never changes the site by itself.
- **Notices**: add power cuts, water timings or road closures with a start and end time. They disappear automatically when they end.

## Every week
- **Jobs**: call the employer before publishing. Never publish a post that asks applicants for money.
- **Events**: publish submitted events after checking them with the organiser. For a weekly event (such as the market day), choose "Repeats weekly on".
- **Re-check**: open the Re-check tab and confirm the oldest listings, timings and doctors. Press **Checked today** once you've confirmed them by phone or visit.

## Listings and temples
1. **Listings → New listing** saves a draft. Fill in the name in English and Telugu, the category, nearby landmark, phone and **opening hours** (for example `Mon-Sat 09:30-13:00, 16:00-20:30; Sun closed`). Add the **latitude and longitude** from Google Maps so it appears on the map.
2. For temples and places to visit, use **Manage → Temple and visit details**: deity, daily pujas, festivals, and the **timings source** with the date you checked. Tick *From the temple itself* only when the temple confirmed them.
3. Press **Mark checked today** after confirming with a local source, then **Publish**.

## Bus timetable
- Editor → **Bus routes** → **Timetable**. Type one bus per line, starting with the time: `05:30 PV via Tuggali #4521 Mon-Sat`. Press **Check** to see how it's read, then **Save timetable**.
- Get the times from the timetable board at Pattikonda bus station (take a photo) or the depot enquiry counter. Never guess a time.
- Residents' "Report a timing" messages arrive in the Inbox. Confirm with a second person or the enquiry counter before changing the timetable.
- Re-check each route every 3 months; saving records today as the check date.

## Doctors
Add each doctor with their speciality, clinic, OPD timings (same format as opening hours) and the clinic phone. Call the clinic to confirm, then press **Verify** and **Publish**. Never add a doctor's personal mobile number without their permission.

The **Timings** tab does this with less typing: send a clinic or a temple the ready WhatsApp message, call the number that comes back with the answer, then press **I called: show it on the site**.

## Photos
- **Photos with permission only.** Write how permission was given and when.
- Uploads (Photos & slides tab) start as drafts: record permission, then publish. To show a photo on the Home slider, use **Make slide**.
- **Then and now**: on an old photo, choose a present-day photo of the same spot (upload it first). About Us shows the pair as a slider.
- Photos marked **From repository** are kept in the code (`frontend/public/assets/photos`). Ask the site's developer to change them.

## Shop pages and ads
- **An owner asks for their page** (Pilot tab): call them, press **I called: approve**, write the phone number and hours they give you, and approve. The page goes on the site and you can send their private link by WhatsApp. Show their number only if they agree.
- **How the shops are doing** (Pilot tab) lists every shop with an owner and the one thing to do next, for example helping them turn on phone alerts.
- A shop page goes live only after you have **verified the business phone**, **checked photo permissions**, the **owner has approved** their draft, and you have **recorded the payment reference**.
- **Ads**: upload the banner, choose where it shows and its dates, and publish once the advertiser has paid. Ads never appear on the Emergency page.

## Phone alerts
- Publishing a **notice** sends it as a phone alert to people who turned alerts on (at `/alerts`). Check it carefully before publishing: an alert can't be taken back.
- For anything else (a festival reminder, for example) use the **Alerts** tab. Only send what matters to the whole town.

## Keeping your account safe
- Turn on **two-step sign in** under **Account**: you'll need a code from an app on your phone as well as your password.
- Save the **recovery codes** somewhere safe. If you lose your phone and the codes, ask an admin to reset two-step for you.
- Never share your password, and sign out on shared computers.

## If something goes wrong
- Made a mistake? An admin can undo it from **Activity**.
- Someone reports wrong information? Correct it, press **Mark checked today**, and resolve the message.
- Unsure whether something is accurate? Leave it as a draft and ask.
