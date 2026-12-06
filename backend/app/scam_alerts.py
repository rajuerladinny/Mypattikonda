"""Scam alert of the week: one common trick, how to spot it and what to do, in English, Telugu and Kannada.

The alerts turn over by themselves each week (Monday to Sunday), so no editor has to write anything.
They repeat the well-established advice already on the site's "Spot UPI and online payment scams" guide
and the national cyber-crime helpline (1930, cybercrime.gov.in). No numbers, amounts or claims that change.
"""

from __future__ import annotations

from datetime import date

HELP = {
    "en": "Cheated? Call 1930 at once, or report at cybercrime.gov.in, and call your bank.",
    "te": "మోసపోయారా? వెంటనే 1930కి కాల్ చేయండి, లేదా cybercrime.gov.inలో ఫిర్యాదు చేయండి; మీ బ్యాంకుకూ కాల్ చేయండి.",
    "kn": "ಮೋಸ ಹೋದಿರಾ? ತಕ್ಷಣ 1930ಕ್ಕೆ ಕರೆ ಮಾಡಿ, ಅಥವಾ cybercrime.gov.in ನಲ್ಲಿ ದೂರು ನೀಡಿ; ನಿಮ್ಮ ಬ್ಯಾಂಕ್‌ಗೂ ಕರೆ ಮಾಡಿ.",
}

# Each: key, icon, title and the rule (en, te, kn), and a page on the site that says more.
ALERTS = [
    dict(key="pin-to-receive", icon="📲", more="/learn/spot-upi-and-online-scams",
         title=("\"Enter your PIN to receive money\"", "\"డబ్బు అందుకోవడానికి PIN వేయండి\"", "\"ಹಣ ಪಡೆಯಲು PIN ಹಾಕಿ\""),
         body=("You never need your UPI PIN or a QR scan to receive money. A request that asks for your PIN sends your money away. Decline it.",
               "డబ్బు అందుకోవడానికి UPI PIN గానీ, QR స్కాన్ గానీ ఎప్పుడూ అవసరం లేదు. PIN అడిగే రిక్వెస్ట్ మీ డబ్బునే పంపేస్తుంది. తిరస్కరించండి.",
               "ಹಣ ಪಡೆಯಲು UPI PIN ಅಥವಾ QR ಸ್ಕ್ಯಾನ್ ಎಂದೂ ಬೇಕಾಗಿಲ್ಲ. PIN ಕೇಳುವ ವಿನಂತಿ ನಿಮ್ಮ ಹಣವನ್ನೇ ಕಳುಹಿಸುತ್ತದೆ. ತಿರಸ್ಕರಿಸಿ.")),
    dict(key="fake-autopay", icon="🔁", more="/guides/autopay",
         title=("An Autopay request you don't know", "మీకు తెలియని ఆటోపే రిక్వెస్ట్", "ನಿಮಗೆ ಗೊತ್ತಿಲ್ಲದ ಆಟೋಪೇ ವಿನಂತಿ"),
         body=("If your UPI app shows an Autopay or mandate request you did not start, decline it. Check your Autopays once a month.",
               "మీరు మొదలుపెట్టని ఆటోపే లేదా మ్యాండేట్ రిక్వెస్ట్ UPI యాప్‌లో వస్తే తిరస్కరించండి. నెలకోసారి మీ ఆటోపేలు చూసుకోండి.",
               "ನೀವು ಆರಂಭಿಸದ ಆಟೋಪೇ ಅಥವಾ ಮ್ಯಾಂಡೇಟ್ ವಿನಂತಿ UPI ಆ್ಯಪ್‌ನಲ್ಲಿ ಬಂದರೆ ತಿರಸ್ಕರಿಸಿ. ತಿಂಗಳಿಗೊಮ್ಮೆ ನಿಮ್ಮ ಆಟೋಪೇ ನೋಡಿ.")),
    dict(key="kyc-block", icon="🏦", more="/learn/spot-upi-and-online-scams",
         title=("\"Your account will be blocked, update KYC\"", "\"మీ ఖాతా బ్లాక్ అవుతుంది, KYC అప్‌డేట్ చేయండి\"", "\"ನಿಮ್ಮ ಖಾತೆ ಬ್ಲಾಕ್ ಆಗುತ್ತದೆ, KYC ಅಪ್‌ಡೇಟ್ ಮಾಡಿ\""),
         body=("Messages with a link that rush you to update KYC are a trick. Never share an OTP. Go to your bank branch or its official app yourself.",
               "KYC అప్‌డేట్ చేయమని తొందరపెట్టే లింక్ సందేశాలు మోసం. OTP ఎవరికీ చెప్పకండి. మీరే బ్యాంకు బ్రాంచ్‌కు లేదా అధికారిక యాప్‌కు వెళ్లండి.",
               "KYC ಅಪ್‌ಡೇಟ್ ಮಾಡಲು ಅವಸರಿಸುವ ಲಿಂಕ್ ಸಂದೇಶಗಳು ಮೋಸ. OTP ಯಾರಿಗೂ ಹೇಳಬೇಡಿ. ನೀವೇ ಬ್ಯಾಂಕ್ ಶಾಖೆಗೆ ಅಥವಾ ಅಧಿಕೃತ ಆ್ಯಪ್‌ಗೆ ಹೋಗಿ.")),
    dict(key="screen-share", icon="🖥️", more="/learn/spot-upi-and-online-scams",
         title=("\"Install this app so we can help\"", "\"సహాయం కోసం ఈ యాప్ ఇన్‌స్టాల్ చేయండి\"", "\"ಸಹಾಯಕ್ಕಾಗಿ ಈ ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ\""),
         body=("A caller who asks you to install a screen-sharing or \"remote support\" app can see your OTPs and empty your account. Hang up.",
               "స్క్రీన్ షేరింగ్ లేదా \"రిమోట్ సపోర్ట్\" యాప్ ఇన్‌స్టాల్ చేయమనే కాలర్ మీ OTPలు చూసి ఖాతా ఖాళీ చేయగలడు. ఫోన్ పెట్టేయండి.",
               "ಸ್ಕ್ರೀನ್ ಶೇರಿಂಗ್ ಅಥವಾ \"ರಿಮೋಟ್ ಸಪೋರ್ಟ್\" ಆ್ಯಪ್ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಲು ಹೇಳುವ ಕರೆ ಮಾಡಿದವರು ನಿಮ್ಮ OTP ನೋಡಿ ಖಾತೆ ಖಾಲಿ ಮಾಡಬಹುದು. ಕರೆ ಕಟ್ ಮಾಡಿ.")),
    dict(key="fake-care", icon="☎️", more="/learn/spot-upi-and-online-scams",
         title=("Fake customer-care numbers", "నకిలీ కస్టమర్ కేర్ నంబర్లు", "ನಕಲಿ ಗ್ರಾಹಕ ಸೇವಾ ಸಂಖ್ಯೆಗಳು"),
         body=("Numbers found through internet search can belong to scammers. Take the number only from the official app, website or the back of your card.",
               "ఇంటర్నెట్ సెర్చ్‌లో దొరికే నంబర్లు మోసగాళ్లవి కావచ్చు. అధికారిక యాప్, వెబ్‌సైట్ లేదా కార్డు వెనుక ఉన్న నంబర్ మాత్రమే వాడండి.",
               "ಇಂಟರ್ನೆಟ್ ಹುಡುಕಾಟದಲ್ಲಿ ಸಿಗುವ ಸಂಖ್ಯೆಗಳು ಮೋಸಗಾರರದ್ದಾಗಿರಬಹುದು. ಅಧಿಕೃತ ಆ್ಯಪ್, ವೆಬ್‌ಸೈಟ್ ಅಥವಾ ಕಾರ್ಡ್ ಹಿಂದಿನ ಸಂಖ್ಯೆ ಮಾತ್ರ ಬಳಸಿ.")),
    dict(key="digital-arrest", icon="🚔", more="/learn/spot-upi-and-online-scams",
         title=("\"Police\" on a video call asking for money", "వీడియో కాల్‌లో డబ్బు అడిగే \"పోలీసులు\"", "ವೀಡಿಯೊ ಕರೆಯಲ್ಲಿ ಹಣ ಕೇಳುವ \"ಪೊಲೀಸರು\""),
         body=("Calls saying a parcel in your name had drugs, or that you are under \"digital arrest\", are scams. Real police do not arrest or collect money on a video call. Hang up and tell your family.",
               "మీ పేరు మీద పార్సిల్‌లో డ్రగ్స్ ఉన్నాయని, మీరు \"డిజిటల్ అరెస్ట్\"లో ఉన్నారని వచ్చే కాల్స్ మోసం. నిజమైన పోలీసులు వీడియో కాల్‌లో అరెస్ట్ చేయరు, డబ్బు తీసుకోరు. ఫోన్ పెట్టేసి కుటుంబానికి చెప్పండి.",
               "ನಿಮ್ಮ ಹೆಸರಿನ ಪಾರ್ಸೆಲ್‌ನಲ್ಲಿ ಡ್ರಗ್ಸ್ ಇದೆ, ನೀವು \"ಡಿಜಿಟಲ್ ಅರೆಸ್ಟ್\"ನಲ್ಲಿದ್ದೀರಿ ಎನ್ನುವ ಕರೆಗಳು ಮೋಸ. ನಿಜವಾದ ಪೊಲೀಸರು ವೀಡಿಯೊ ಕರೆಯಲ್ಲಿ ಬಂಧಿಸುವುದಿಲ್ಲ, ಹಣ ಪಡೆಯುವುದಿಲ್ಲ. ಕರೆ ಕಟ್ ಮಾಡಿ ಕುಟುಂಬಕ್ಕೆ ತಿಳಿಸಿ.")),
    dict(key="job-fee", icon="💼", more="/jobs",
         title=("Jobs that ask you to pay first", "ముందు డబ్బు కట్టమనే ఉద్యోగాలు", "ಮೊದಲು ಹಣ ಕಟ್ಟಲು ಹೇಳುವ ಉದ್ಯೋಗಗಳು"),
         body=("\"Like videos and earn\" tasks, or jobs that need a registration fee or deposit, are a trick: you get a little back at first, then lose much more.",
               "\"వీడియోలు లైక్ చేసి సంపాదించండి\" టాస్క్‌లు, రిజిస్ట్రేషన్ ఫీజు లేదా డిపాజిట్ అడిగే ఉద్యోగాలు మోసం: మొదట కొంచెం ఇచ్చి, తర్వాత చాలా ఎక్కువ తీసుకుంటారు.",
               "\"ವೀಡಿಯೊ ಲೈಕ್ ಮಾಡಿ ಗಳಿಸಿ\" ಟಾಸ್ಕ್‌ಗಳು, ನೋಂದಣಿ ಶುಲ್ಕ ಅಥವಾ ಠೇವಣಿ ಕೇಳುವ ಉದ್ಯೋಗಗಳು ಮೋಸ: ಮೊದಲು ಸ್ವಲ್ಪ ಕೊಟ್ಟು, ನಂತರ ಹೆಚ್ಚು ತೆಗೆದುಕೊಳ್ಳುತ್ತಾರೆ.")),
    dict(key="power-cut-sms", icon="💡", more="/learn/spot-upi-and-online-scams",
         title=("\"Your power will be cut tonight\"", "\"ఈ రాత్రి మీ కరెంట్ కట్ అవుతుంది\"", "\"ಇಂದು ರಾತ್ರಿ ನಿಮ್ಮ ವಿದ್ಯುತ್ ಕಡಿತ\""),
         body=("SMS asking you to call an \"officer\" to avoid a cut are fake. Pay the bill only in the official app or at the office counter.",
               "కరెంట్ కట్ ఆపడానికి \"ఆఫీసర్\"కు కాల్ చేయమనే SMSలు నకిలీ. బిల్లు అధికారిక యాప్‌లో లేదా ఆఫీసు కౌంటర్‌లోనే కట్టండి.",
               "ವಿದ್ಯುತ್ ಕಡಿತ ತಪ್ಪಿಸಲು \"ಅಧಿಕಾರಿ\"ಗೆ ಕರೆ ಮಾಡಿ ಎನ್ನುವ SMS ನಕಲಿ. ಬಿಲ್ ಅನ್ನು ಅಧಿಕೃತ ಆ್ಯಪ್‌ನಲ್ಲಿ ಅಥವಾ ಕಚೇರಿ ಕೌಂಟರ್‌ನಲ್ಲೇ ಕಟ್ಟಿ.")),
    dict(key="prize-fee", icon="🎁", more="/learn/spot-upi-and-online-scams",
         title=("\"You won a prize, pay a small fee\"", "\"బహుమతి గెలిచారు, చిన్న ఫీజు కట్టండి\"", "\"ಬಹುಮಾನ ಗೆದ್ದಿದ್ದೀರಿ, ಸಣ್ಣ ಶುಲ್ಕ ಕಟ್ಟಿ\""),
         body=("No real prize or loan asks you to pay first. If you did not enter, you did not win.",
               "నిజమైన బహుమతి లేదా లోన్ ముందు డబ్బు అడగదు. మీరు పాల్గొనకపోతే, మీరు గెలవలేదు.",
               "ನಿಜವಾದ ಬಹುಮಾನ ಅಥವಾ ಸಾಲ ಮೊದಲು ಹಣ ಕೇಳುವುದಿಲ್ಲ. ನೀವು ಭಾಗವಹಿಸದಿದ್ದರೆ, ನೀವು ಗೆದ್ದಿಲ್ಲ.")),
    dict(key="sent-by-mistake", icon="↩️", more="/learn/spot-upi-and-online-scams",
         title=("\"I sent money to you by mistake\"", "\"పొరపాటున మీకు డబ్బు పంపాను\"", "\"ತಪ್ಪಾಗಿ ನಿಮಗೆ ಹಣ ಕಳುಹಿಸಿದೆ\""),
         body=("Before you send anything back, open your bank or UPI app yourself. A screenshot or SMS can be fake.",
               "ఏదైనా తిరిగి పంపే ముందు మీ బ్యాంకు లేదా UPI యాప్ మీరే తెరిచి చూడండి. స్క్రీన్‌షాట్ లేదా SMS నకిలీ కావచ్చు.",
               "ಏನಾದರೂ ಹಿಂದಿರುಗಿಸುವ ಮೊದಲು ನಿಮ್ಮ ಬ್ಯಾಂಕ್ ಅಥವಾ UPI ಆ್ಯಪ್ ನೀವೇ ತೆರೆದು ನೋಡಿ. ಸ್ಕ್ರೀನ್‌ಶಾಟ್ ಅಥವಾ SMS ನಕಲಿಯಾಗಿರಬಹುದು.")),
]


def week_number(d: date) -> int:
    """Weeks since Monday 1 January 2024: the same alert all week, then the next one."""
    return (d - date(2024, 1, 1)).days // 7


def alert_for(d: date) -> dict:
    a = ALERTS[week_number(d) % len(ALERTS)]
    langs = ("en", "te", "kn")
    return {"key": a["key"], "icon": a["icon"], "more": a["more"],
            **{f"title_{l}": a["title"][i] for i, l in enumerate(langs)},
            **{f"body_{l}": a["body"][i] for i, l in enumerate(langs)},
            **{f"help_{l}": HELP[l] for l in langs}}
