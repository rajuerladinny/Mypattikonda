import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { request } from "../api";
import { useLang } from "../i18n";
import { useTitle } from "../util";

interface Contact { name: string; email: string; phone: string | null; address: string | null }

const UPDATED = "23 December 2026";

/** Terms of use and the grievance contact. Plain language, English and Telugu. */
export function Terms() {
  const { pick } = useLang();
  const title = pick("Terms of use and grievances", "వినియోగ నిబంధనలు, ఫిర్యాదులు");
  useTitle(title);
  const c = useQuery({ queryKey: ["site-contact"], queryFn: () => request<Contact | null>("/site/contact") });
  const S = ({ h, en, te }: { h: [string, string]; en: string[]; te: string[] }) => (
    <section><h2>{pick(...h)}</h2>{(pick("en", "te") === "te" ? te : en).map((p, i) => <p key={i}>{p}</p>)}</section>
  );
  return (
    <div className="wrap prose" style={{ maxWidth: 760 }}>
      <nav className="crumbs" aria-label="Breadcrumb"><Link to="/">{pick("Home", "హోమ్")}</Link> / {title}</nav>
      <h1>{title}</h1>
      <p className="muted">{pick("Last updated", "చివరి మార్పు")}: {UPDATED}</p>

      <S h={["About this website", "ఈ వెబ్‌సైట్ గురించి"]}
        en={["Mana Ooru (this website) is a free community guide to local towns, starting with Pattikonda: shops, temples, market prices, bus times, notices, schemes and local news. It is run by local volunteers and is not a government website."]}
        te={["మన ఊరు (ఈ వెబ్‌సైట్) పత్తికొండతో మొదలుకొని స్థానిక పట్టణాల గురించి ఉచిత సమాచార వేదిక: దుకాణాలు, దేవాలయాలు, మార్కెట్ ధరలు, బస్సు సమయాలు, ప్రకటనలు, పథకాలు, స్థానిక వార్తలు. దీన్ని స్థానిక వాలంటీర్లు నడుపుతారు; ఇది ప్రభుత్వ వెబ్‌సైట్ కాదు."]} />

      <S h={["Please check before you rely on it", "ఆధారపడే ముందు నిర్ధారించుకోండి"]}
        en={["We check information carefully, but timings, prices, bus times and scheme rules change. Always confirm important things with the shop, the bus station, the hospital or the government office before you travel, buy or apply. Market prices are wholesale rates and are for information only.",
          "In an emergency, call 108 (ambulance), 100 or 112 (police) or 101 (fire) first."]}
        te={["సమాచారాన్ని జాగ్రత్తగా పరిశీలిస్తాం, కానీ సమయాలు, ధరలు, బస్సు సమయాలు, పథక నియమాలు మారుతుంటాయి. ప్రయాణం, కొనుగోలు, దరఖాస్తు చేసే ముందు దుకాణం, బస్ స్టేషన్, ఆసుపత్రి లేదా ప్రభుత్వ కార్యాలయంలో నిర్ధారించుకోండి. మార్కెట్ ధరలు టోకు ధరలు, సమాచారం కోసం మాత్రమే.",
          "అత్యవసర పరిస్థితిలో ముందుగా 108 (అంబులెన్స్), 100 లేదా 112 (పోలీస్), 101 (అగ్నిమాపక) కు ఫోన్ చేయండి."]} />

      <S h={["Posting on the community board and jobs", "కమ్యూనిటీ బోర్డు, ఉద్యోగాలలో పోస్ట్ చేయడం"]}
        en={["Anyone can post. Every post is checked by an editor before it appears and is removed when it expires. You are responsible for what you post and for the name and phone number you choose to show.",
          "Not allowed: scams or asking for money in advance; false information; adult, hateful or abusive content; anything illegal (including weapons, drugs, wildlife or medicines); other people's private details or photos without their permission; advertising disguised as a notice.",
          "We may edit, refuse or remove any post. Posts reported by several people are hidden automatically until an editor checks them.",
          "Use \"Report\" under a post to tell our editors, and \"Hide this person's posts\" to stop seeing them on your phone."]}
        te={["ఎవరైనా పోస్ట్ చేయవచ్చు. ప్రతి పోస్టును ఎడిటర్ పరిశీలించాకే చూపిస్తాం, గడువు ముగిశాక తీసేస్తాం. మీరు పెట్టే విషయానికి, మీరు చూపించమన్న పేరు, ఫోన్ నంబర్‌కు మీరే బాధ్యులు.",
          "అనుమతి లేనివి: మోసాలు, ముందుగా డబ్బు అడగడం; తప్పుడు సమాచారం; అసభ్య, ద్వేషపూరిత, దూషణ విషయాలు; చట్టవిరుద్ధమైనవి (ఆయుధాలు, మత్తుపదార్థాలు, వన్యప్రాణులు, మందులు సహా); అనుమతి లేకుండా ఇతరుల వ్యక్తిగత వివరాలు, ఫోటోలు; ప్రకటనలా కనిపించే వ్యాపార ప్రచారం.",
          "ఏ పోస్టునైనా మార్చే, తిరస్కరించే, తీసేసే హక్కు మాకుంది. పలువురు ఫిర్యాదు చేసిన పోస్టులు ఎడిటర్ చూసే వరకు దానంతటవే దాగిపోతాయి.",
          "పోస్ట్ కింద \"ఫిర్యాదు\" నొక్కితే మా ఎడిటర్లకు తెలుస్తుంది. \"ఈ వ్యక్తి పోస్టులు దాచండి\" నొక్కితే అవి మీ ఫోన్‌లో కనిపించవు."]} />

      <S h={["Shops, ads and payments", "దుకాణాలు, ప్రకటనలు, చెల్లింపులు"]}
        en={["Anything a business pays for is labelled \"Sponsored\": banners, shops shown first and highlighted posts. Paying never earns the \"Checked by editors\" mark. \"Pay by UPI\" sends money straight to the shop; this website never handles or holds your money, so please check the shop's name in your UPI app before paying. Disputes about goods and services are between you and the shop."]}
        te={["డబ్బు చెల్లించిన ప్రకటనలు, ముందుగా కనిపించే దుకాణాలు, హైలైట్ చేసిన పోస్టులకు ఎప్పుడూ \"Sponsored\" / \"ప్రాయోజితం\" అని లేబుల్ ఉంటుంది. డబ్బు చెల్లిస్తే \"ఎడిటర్లు పరిశీలించారు\" గుర్తు రాదు. \"UPI తో చెల్లించండి\" డబ్బును నేరుగా దుకాణానికి పంపుతుంది; ఈ వెబ్‌సైట్ మీ డబ్బును తాకదు. చెల్లించే ముందు UPI యాప్‌లో దుకాణం పేరు సరిచూసుకోండి. వస్తువులు, సేవలపై వివాదాలు మీకు, దుకాణానికి మధ్యే."]} />

      <S h={["Your information", "మీ సమాచారం"]}
        en={["How we collect and protect personal information (including the blood donor list) is explained in the Privacy policy. You can ask us to correct or delete information about you at any time."]}
        te={["వ్యక్తిగత సమాచారాన్ని (రక్తదాతల జాబితాతో సహా) ఎలా సేకరిస్తామో, ఎలా రక్షిస్తామో గోప్యతా విధానంలో ఉంది. మీ గురించిన సమాచారాన్ని సరిచేయమని లేదా తొలగించమని ఎప్పుడైనా అడగవచ్చు."]} />
      <p><Link to="/privacy">{pick("Privacy policy", "గోప్యతా విధానం")}</Link></p>

      <section className="panel" aria-labelledby="gr-h" style={{ marginTop: 24 }}>
        <h2 id="gr-h" style={{ marginTop: 0 }}>{pick("Complaints and grievance officer", "ఫిర్యాదులు, గ్రీవెన్స్ అధికారి")}</h2>
        <p>{pick("If something on this website is wrong, harmful, or about you, tell us. We acknowledge complaints within 24 hours and aim to resolve them within 15 days.",
          "ఈ వెబ్‌సైట్‌లో ఏదైనా తప్పుగా, హానికరంగా లేదా మీ గురించి ఉంటే మాకు చెప్పండి. ఫిర్యాదులను 24 గంటల్లో అందుకున్నట్టు తెలుపుతాం, 15 రోజుల్లో పరిష్కరించడానికి ప్రయత్నిస్తాం.")}</p>
        {c.data ? (
          <ul className="plain-list">
            <li><strong>{pick("Grievance officer", "గ్రీవెన్స్ అధికారి")}:</strong> {c.data.name}</li>
            <li><strong>{pick("Email", "ఈమెయిల్")}:</strong> <a href={`mailto:${c.data.email}`}>{c.data.email}</a></li>
            {c.data.phone && <li><strong>{pick("Phone", "ఫోన్")}:</strong> <a href={`tel:${c.data.phone.replace(/\s/g, "")}`}>{c.data.phone}</a></li>}
            {c.data.address && <li><strong>{pick("Address", "చిరునామా")}:</strong> {c.data.address}</li>}
          </ul>
        ) : null}
        <p style={{ marginBottom: 0 }}><Link className="btn btn-secondary" to="/contact?type=correction">{pick("Send a complaint", "ఫిర్యాదు పంపండి")}</Link></p>
      </section>

      <S h={["Changes", "మార్పులు"]}
        en={["We may update these terms; the date at the top shows the latest version. These terms are governed by the laws of India."]}
        te={["ఈ నిబంధనలను మార్చవచ్చు; పైన ఉన్న తేదీ తాజా రూపాన్ని చూపిస్తుంది. ఈ నిబంధనలకు భారత చట్టాలు వర్తిస్తాయి."]} />
    </div>
  );
}
