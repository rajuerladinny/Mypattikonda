"""Bank branches in and near Pattikonda, from RBI's list of bank branch IFSC codes (taken from
Razorpay's open copy of that list, github.com/razorpay/ifsc, on 2 December 2026).

Codes are copied exactly; addresses are tidied for reading. The two Andhra Pragathi Grameena Bank
codes are listed by RBI under Union Bank of India with no address, so they start hidden (draft)
until an editor confirms them at the branch.
"""

SOURCE = "RBI list of bank branch IFSC codes (via github.com/razorpay/ifsc), 2 Dec 2026"

BRANCHES = [
    dict(ifsc="SBIN0000981", bank="State Bank of India", bank_te="స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా", branch="Pattikonda", area="Pattikonda",
         address="Main Road, Pattikonda, Kurnool district, Andhra Pradesh 518380", micr="518002582", sort_order=10, status="published"),
    dict(ifsc="UBIN0819492", bank="Union Bank of India", bank_te="యూనియన్ బ్యాంక్ ఆఫ్ ఇండియా", branch="Pattikonda", area="Pattikonda",
         address="D.No. 18-1-1/3, Main Road, beside RTC bus stand, Pattikonda", phone="+91 85202 26010", sort_order=20, status="published"),
    dict(ifsc="HDFC0008786", bank="HDFC Bank", bank_te="హెచ్‌డీఎఫ్‌సీ బ్యాంక్", branch="Pattikonda", area="Pattikonda",
         address="Ground floor, D.No. 1-131 (old 17-115), Pattikonda, Andhra Pradesh 518380", phone="1800 202 6161",
         micr="518240015", swift="HDFCINBB", sort_order=30, status="published"),
    dict(ifsc="APBL0013017", bank="Andhra Pradesh State Co-operative Bank", bank_te="ఆంధ్రప్రదేశ్ రాష్ట్ర సహకార బ్యాంక్",
         branch="Pattikonda", area="Pattikonda", address="H.No. 17-68, Gooty Road, opposite MDO office, Pattikonda",
         phone="+91 85202 26053", micr="518823582", sort_order=40, status="published",
         note="The co-operative bank for crop loans and farmers' accounts (DCCB / PACS)."),
    dict(ifsc="UBIN0CG5703", bank="Andhra Pragathi Grameena Bank (APGB)", bank_te="ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్", branch="Pattikonda",
         area="Pattikonda", phone="+91 94901 58171", sort_order=50, status="draft",
         note="RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it."),
    dict(ifsc="UBIN0CG6513", bank="Andhra Pragathi Grameena Bank (APGB)", bank_te="ఆంధ్ర ప్రగతి గ్రామీణ బ్యాంక్", branch="Pattikonda",
         area="Pattikonda", phone="+91 88866 44070", sort_order=51, status="draft",
         note="RBI lists this code under Union Bank of India. Check the IFSC printed in your APGB passbook before using it."),
    # nearby
    dict(ifsc="SBIN0003364", bank="State Bank of India", bank_te="స్టేట్ బ్యాంక్ ఆఫ్ ఇండియా", branch="Aspari", area="Aspari",
         address="Pattikonda Road, Aspari, Kurnool district 518347", micr="518002583", sort_order=110, status="published"),
    dict(ifsc="HDFC0006173", bank="HDFC Bank", bank_te="హెచ్‌డీఎఫ్‌సీ బ్యాంక్", branch="Aspari", area="Aspari",
         address="Sy. No. 397 B, Pattikonda Road, BC Colony, Aspari 518347", phone="1800 202 6161", micr="518240009",
         swift="HDFCINBB", sort_order=120, status="published"),
    dict(ifsc="CNRB0013389", bank="Canara Bank", bank_te="కెనరా బ్యాంక్", branch="Devanabanda", area="Devanabanda",
         address="Devanabanda, via Aspari, Pattikonda mandal 518347", micr="518015024", sort_order=130, status="published"),
]
