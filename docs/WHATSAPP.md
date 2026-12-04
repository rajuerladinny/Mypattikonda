# WhatsApp channel and bot

## 1. WhatsApp channel (free, 5 minutes)
1. In WhatsApp: **Updates → + → New channel**. Name it "Pattikonda · పత్తికొండ", add the logo.
2. Copy the channel link (Channel info → Share → Copy link).
3. In the site: **Editor → WhatsApp → Channel link**, paste, Save. A green "Follow on WhatsApp"
   button appears in the footer of every page.
4. Every morning, open **Market prices → Price card for WhatsApp** on your phone and share the
   picture to the channel, with today's notices.

## 2. WhatsApp bot (answers automatically)
People send "price", "tomato", "price adoni", "bus", "bus gooty", "spray", "offers", "wishes", "wedding",
"weather", "notices", "exams", "blood" or "doctor" (or the
Telugu words: ధర, టమాటా, వాతావరణం, ప్రకటనలు, పరీక్షలు, రక్తం, డాక్టర్) and get an instant answer.
Spelling mistakes and Telugu typed in English letters are understood: "bus kurnol", "wether", "doctr",
"tamata dhara", "pathi dhara" (the server's text engine, wasm/textkit; built into the Docker image).

Needs a phone number that is **not** already on WhatsApp, and a Meta Business account.
1. Go to developers.facebook.com → My Apps → Create app → "Business" → add **WhatsApp**.
2. Add and verify your phone number under WhatsApp → API Setup. Note the **Phone number ID**.
3. Create a **permanent access token** (Business settings → System users → Generate token with
   `whatsapp_business_messaging`). Copy the **App secret** from App settings → Basic.
4. Set on the server: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_APP_SECRET`, and
   `WHATSAPP_VERIFY_TOKEN` (any long random text you choose). Restart.
5. In Meta: WhatsApp → Configuration → Webhook: URL `https://<your-domain>/api/whatsapp/webhook`,
   verify token = your `WHATSAPP_VERIFY_TOKEN`. Subscribe to **messages**.
6. In the site: Editor → WhatsApp → Bot number (with 91), Save. A "Ask our WhatsApp bot" button appears.

Costs: replying to people who message you first is free within Meta's customer-service window
(check Meta's current pricing). The bot never sends messages people didn't ask for.
