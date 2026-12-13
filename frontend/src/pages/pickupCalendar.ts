// Export locally. The calendar receives only the time and a preset common area.
const locations={gate:"Main gate",lobby:"Lobby",clubhouse:"Clubhouse"};
const stamp=(date:Date)=>date.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"");

export function pickupCalendar(plan:{start:string;area:keyof typeof locations;confirmed:boolean},now=new Date()){
  const start=new Date(plan.start);
  const end=new Date(start.getTime()+3600000);
  if(!plan.confirmed || !Number.isFinite(start.getTime()) || end<=now || !Object.hasOwn(locations,plan.area))return null;
  return [
    "BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Mana Ooru//Apartment Pickup//EN",
    "CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+crypto.randomUUID()+"@mana-ooru.com",
    "DTSTAMP:"+stamp(now),"DTSTART:"+stamp(start),"DTEND:"+stamp(end),
    "SUMMARY:Apartment pickup","LOCATION:"+locations[plan.area],"CLASS:PRIVATE",
    "END:VEVENT","END:VCALENDAR","",
  ].join("\r\n");
}

export function downloadPickup(plan:Parameters<typeof pickupCalendar>[0]){
  const content=pickupCalendar(plan);
  if(!content)return false;
  const url=URL.createObjectURL(new Blob([content],{type:"text/calendar;charset=utf-8"}));
  const a=document.createElement("a");
  a.href=url;
  a.download="apartment-pickup.ics";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  return true;
}
