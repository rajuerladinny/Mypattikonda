import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { request } from "../api";
import { useLang } from "../i18n";

export function ApartmentRequest() {
  const kn=useLang().lang==="kn";
  const t=(en:string,k:string)=>kn?k:en;
  const submit=useMutation({mutationFn:(body:Record<string,string>)=>request("/pilot/apartment-requests",{body})});
  return <details className="apartment-request">
    <summary>{t("Suggest an apartment","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಸೂಚಿಸಿ")}</summary>
    {submit.isSuccess ? <p role="status">{t("Thanks. Editors check the entrance before listing a building. If your association is registered, you can request membership separately.",
      "ಧನ್ಯವಾದಗಳು. ಸಂಪಾದಕರು ಪ್ರವೇಶದ್ವಾರ ಪರಿಶೀಲಿಸುತ್ತಾರೆ. ನಿಮ್ಮ ಸಂಘ ನೋಂದಾಯಿಸಿದ್ದರೆ ಸದಸ್ಯತ್ವ ಕೇಳಬಹುದು.")}</p> :
    <form onSubmit={e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      submit.mutate({name:String(data.get("name")),street:String(data.get("street")),website:String(data.get("website"))});
    }}>
      <p>{t("For buildings within 5 km of Sowmya Sankalp. Give public details only. Leave out flat numbers, names of residents and phone numbers.",
        "ಸೌಮ್ಯ ಸಂಕಲ್ಪ್‌ನಿಂದ 5 ಕಿಮೀ ಒಳಗಿನ ಕಟ್ಟಡಗಳಿಗೆ. ಫ್ಲಾಟ್ ಸಂಖ್ಯೆ, ನಿವಾಸಿಗಳ ಹೆಸರು ಮತ್ತು ಫೋನ್ ಸಂಖ್ಯೆ ಸೇರಿಸಬೇಡಿ.")}</p>
      <label>{t("Apartment name","ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹೆಸರು")}<input className="input" name="name" required minLength={3} maxLength={100}/></label>
      <label>{t("Public road or landmark","ರಸ್ತೆ ಅಥವಾ ಹೆಗ್ಗುರುತು")}<input className="input" name="street" required minLength={3} maxLength={100}/></label>
      <input name="website" hidden autoComplete="off"/>
      {submit.isError && <p role="alert">{t("Could not submit. Check the public details and try again.","ಸಲ್ಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ವಿವರ ಪರಿಶೀಲಿಸಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.")}</p>}
      <button disabled={submit.isPending} className="btn">{t("Send to editors","ಸಂಪಾದಕರಿಗೆ ಕಳುಹಿಸಿ")}</button>
    </form>}
    <p><Link to="/society/space">{t("Request to join your association","ಸಂಘದ ಸದಸ್ಯತ್ವ ಕೇಳಿ")} →</Link></p>
  </details>;
}
