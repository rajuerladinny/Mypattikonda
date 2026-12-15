// Public map references reviewed 14 Dec 2026. Approximate straight-line distance
// bands in metres from Sowmya Sankalp. No admission or affiliation claims.
export const localEducation = [
  // OpenStreetMap (© OpenStreetMap contributors, ODbL), snapshot 13 December 2026 in backend/app/data/kodigehalli-osm.csv.
  // Bands round the straight-line distance from Sowmya Sankalp up to the next 250 m. Not verified by Mana Ooru.
  {"id":"osm-node-13070773910","name":"Gopalpur Primary School","category":"schools","type":"school","area":"Kodigehalli","band":1250,"lat":13.00203,"lon":77.73954},
  // More from the same OpenStreetMap snapshot (added 14 Dec 2026): schools, colleges and preschools beyond 1.25 km that
  // the first import left out. Area is taken from the name where it says one; streets and entrances still need a field check.
  {"id":"osm-way-1429161298","name":"Mar Thoma School","category":"schools","type":"school","area":"Near Kodigehalli","band":1500,"lat":13.00897,"lon":77.71828},
  {"id":"osm-way-1280086981","name":"Mount Litera Zee School","category":"schools","type":"school","area":"Near Kodigehalli","band":1500,"lat":13.00284,"lon":77.74242},
  {"id":"osm-way-391707444","name":"Hoodi Primary School","category":"schools","type":"school","area":"Hoodi","band":1750,"lat":12.99544,"lon":77.71862},
  {"id":"osm-node-518624061","name":"Hoodi High School","category":"schools","type":"school","area":"Hoodi","band":2000,"lat":12.99342,"lon":77.71677},
  {"id":"osm-way-1280086942","name":"National Public School Whitefield","category":"schools","type":"school","area":"Near Kodigehalli","band":2000,"lat":13.00236,"lon":77.74879},
  {"id":"osm-way-1241563220","name":"Blossom International School","category":"schools","type":"school","area":"Near Kodigehalli","band":2500,"lat":13.02007,"lon":77.71553},
  {"id":"osm-way-1429161430","name":"Guntur Oxford School","category":"schools","type":"school","area":"Near Kodigehalli","band":3000,"lat":13.00898,"lon":77.70525},
  {"id":"osm-way-252086267","name":"Chaitanya School","category":"schools","type":"school","area":"Near Kodigehalli","band":3000,"lat":13.00624,"lon":77.70482},
  {"id":"osm-way-239572655","name":"Government High School & Junior College, Belatur Colony","category":"colleges","type":"pu","area":"Belatur Colony","band":2750,"lat":12.99858,"lon":77.75307},
  {"id":"osm-way-1429161313","name":"SEA College","category":"colleges","type":"college","area":"Near Kodigehalli","band":1750,"lat":13.00931,"lon":77.71550},
  {"id":"osm-way-1144296232","name":"Jain University School of Allied Healthcare & Sciences","category":"colleges","type":"college","area":"Near Kodigehalli","band":2250,"lat":12.98531,"lon":77.73315},
  {"id":"osm-way-977855818","name":"Bethany Toddlers Town","category":"tuition-preschools","type":"preschool","area":"Kodigehalli","band":1250,"lat":13.00799,"lon":77.71948},
  {"id":"osm-node-10695073022","name":"Ani Bee","category":"tuition-preschools","type":"preschool","area":"Near Kodigehalli","band":3250,"lat":12.98432,"lon":77.74925},
  // Resident-reported, 14 December 2026: on or beside the lane next to Sri Balaji Rosewoods. No map ID, entrance pin,
  // hours or phone yet; band 1000 matches the listing opposite Sri Balaji Rosewoods and needs a field check.
  {"id":"resident-hello-kids-rosewoods","name":"Hello Kids Preschool","category":"tuition-preschools","type":"preschool","area":"Lane beside Sri Balaji Rosewoods","band":1000},
  {"id":"resident-nrutya-dance-school","name":"Nrutya Dance School","category":"tuition-preschools","type":"tuition","area":"Lane beside Sri Balaji Rosewoods","band":1000},
  {"id":"ChIJbYq24LgRrjsRd8U1q0junJA","name":"Sristi Global School","category":"schools","type":"school","area":"Kaveri Layout · Kodigehalli","band":500},
  {"id":"ChIJKd3Xj44RrjsRnpC0fo35BpA","name":"St Thomas Public School","category":"schools","type":"school","area":"Kurudusonnenahalli","band":500},
  {"id":"ChIJV69Jqd0RrjsR8WHHbAJ-TJI","name":"Government Primary School","category":"schools","type":"school","area":"Sadaramangala Road","band":1000},
  {"id":"ChIJS9rJMdwRrjsRM1Ho06xfKSQ","name":"Krishna School","category":"schools","type":"school","area":"Sadaramangala","band":1000},
  {"id":"ChIJVVVVstARrjsRrC3boYuvDbw","name":"ORCHIDS The International School, Kadugodi","category":"schools","type":"school","area":"Belathur Main Road","band":1250},
  {"id":"ChIJjRqiiM0RrjsRORGlejLfBNg","name":"Lake Montfort School","category":"schools","type":"school","area":"Kurudusonnenahalli","band":1250,"lat":13.01465,"lon":77.73140,"src":"overture"},
  // Resident-reported, 14 December 2026; name and address (Kodigehalli Main Road, Ayyappa Nagar) match the CBSE
  // affiliation record (saras.cbse.gov.in, no. 830420). Band copies the other Ayyappa Nagar school and needs a field check.
  {"id":"resident-diya-academy-of-learning","name":"Diya Academy of Learning","category":"schools","type":"school","area":"Kodigehalli Main Road · Ayyappa Nagar","band":2000},
  // Resident-reported, 14 December 2026. School directories (Careers360, Uniapply) give the address as SRB Campus,
  // opposite SRB Gardenia, Kumbena Agrahara, Kadugodi. Distance not measured: band 3500 sits just past the nearest
  // Kadugodi listings (2750–3250), so it shows at 5 km but not 3 km until a field check gives a real pin.
  {"id":"resident-pnc-cognitio-school","name":"PNC Cognitio School","category":"schools","type":"school","area":"SRB Campus · Kumbena Agrahara, Kadugodi","band":3500},
  {"id":"ChIJVVkLoQMRrjsRsq6-sPw2B9o","name":"Narayana Schools, KR Puram","category":"schools","type":"school","area":"Ayyappa Nagar","band":2000},
  {"id":"ChIJNUlx7oURrjsReODCZx4w8JQ","name":"Sri Chaitanya Techno School, Hoodi","category":"schools","type":"school","area":"ITPL Main Road · Hoodi","band":2000},
  {"id":"ChIJz2-KSKkRrjsRg82ZL75QVV4","name":"Cambridge School","category":"schools","type":"school","area":"Basavanapura Main Road","band":3000,"lat":13.01102,"lon":77.70480},
  {"id":"ChIJq-m3y5ERrjsRwHNtyLEB-1s","name":"EuroSchool Whitefield","category":"schools","type":"school","area":"Seetharampalya","band":3000,"lat":12.98583,"lon":77.71377},
  {"id":"ChIJNdDE6ZURrjsRQyLS0QlMBxs","name":"Government Pre University College Hoodi","category":"colleges","type":"pu","area":"Hoodi Main Road","band":1750,"lat":12.99471,"lon":77.71790,"src":"estimate"},
  {"id":"ChIJyU1zDpIRrjsR6GObMkmd3-8","name":"Gopalan College of Engineering and Management","category":"colleges","type":"college","area":"Seetharampalya · Hoodi","band":2500,"lat":12.98623,"lon":77.71718,"src":"overture"},
  {"id":"ChIJWYld-FsRrjsR2QJWS-NDlpA","name":"Gopalan Pre University College","category":"colleges","type":"pu","area":"Basavanagar · Hoodi","band":2500},
  {"id":"ChIJ4RHWbC0RrjsRwFuXhRMDfmk","name":"Gopalan College of Commerce","category":"colleges","type":"college","area":"Basavanagar · Hoodi","band":2500,"lat":12.98636,"lon":77.71708,"src":"overture"},
  {"id":"ChIJK5MqlJMRrjsRF5cFW-ETcPQ","name":"Gopalan School of Architecture & Planning","category":"colleges","type":"college","area":"Basavanna Nagar Main Road · Hoodi","band":2500,"lat":12.98619,"lon":77.71682,"src":"overture"},
  {"id":"ChIJtU0i3pUPrjsRJ8SCwion9Bw","name":"Narayana PU Colleges","category":"colleges","type":"pu","area":"Jr College Road · Belathur","band":2750},
  {"id":"ChIJQ2YIsajYrIMRH_lJlWYhpQ4","name":"Sri Chaitanya PU and CBSE College","category":"colleges","type":"pu","area":"Devasandra Main Road","band":3000,"lat":13.00481,"lon":77.70418,"src":"estimate"},
  {"id":"ChIJNY6Fq64RrjsR7WGVN9809fg","name":"Cambridge Institute of Technology","category":"colleges","type":"college","area":"Chikkabasavanapura","band":3000,"lat":13.01188,"lon":77.70532},
  {"id":"ChIJXYHA8qsRrjsR_ce0oDW8XzA","name":"Cambridge PU College","category":"colleges","type":"pu","area":"Chikkabasavanapura","band":3000},
  {"id":"ChIJh5oJ7DwOrjsRl2lBPTP5cCE","name":"Sri Sathya Sai Institute of Higher Learning","category":"colleges","type":"college","area":"Brindavan Campus · Kadugodi","band":3000,"lat":13.00113,"lon":77.76038},
  {"id":"ChIJB8vUsz0RrjsR43Lw-H5Wqa4","name":"Garden City University, OMR Campus","category":"colleges","type":"college","area":"Battarahalli · Old Madras Road","band":3500},
  {"id":"ChIJJ_4zYiIOrjsRGi7Isa4DxTw","name":"Government First Grade College, Kadugodi","category":"colleges","type":"college","area":"Channasandra","band":4500},
  {"id":"ChIJYRTjGioSrjsR_tcYU3vNrQo","name":"CMR National PU College, ITPL","category":"colleges","type":"pu","area":"ITPL Main Road · Doddanekkundi","band":5000},
  {"id":"ChIJF54fpJAPrjsRsxfr-GYHGnk","name":"Sai Global School & PU College","category":"colleges","type":"pu","area":"Seegehalli–Kannamangala Road","band":5000},
  {"id":"ChIJ7xKeqQgRrjsRkS-OcNsaqqA","name":"Mukunda International Preschool","category":"tuition-preschools","type":"preschool","area":"Green Avenue Layout","band":100},
  {"id":"ChIJWy79q4ERrjsRMJjYFUbUSpw","name":"Nanhe Kadam Pre-School & Daycare","category":"tuition-preschools","type":"preschool","area":"Opposite Sri Balaji White Woods","band":250},
  {"id":"ChIJW1PdDM8RrjsRwHc-hGcxlTU","name":"Cadbury Kids Play Home","category":"tuition-preschools","type":"preschool","area":"Kurudusonnehalli Main Road","band":500,"lat":13.00791,"lon":77.72963,"src":"overture"},
  {"id":"ChIJP53RWAARrjsR4XW2_EYuh68","name":"Cherika Tuition Centre","category":"tuition-preschools","type":"tuition","area":"Kodigehalli","band":500},
  {"id":"ChIJHe_xBwARrjsRcU2gtULX-yo","name":"Crescendo International Preschool","category":"tuition-preschools","type":"preschool","area":"Shakti Layout","band":500},
  {"id":"ChIJa3GY2IcRrjsR52L3_U8xfpQ","name":"Little Millennium Preschool, Sadarmangala","category":"tuition-preschools","type":"preschool","area":"3rd Cross Road · Shakthi Layout","band":500},
  {"id":"ChIJB32zyiQPrjsR9DtefmK-vcg","name":"Ksquare Career Institute","category":"tuition-preschools","type":"tuition","area":"Near St Thomas School · Kodigehalli","band":750},
  {"id":"ChIJkZt2LwARrjsRs-xVei4JaBE","name":"Sumedha International School","category":"tuition-preschools","type":"preschool","area":"Kodigehalli Main Road","band":750},
  {"id":"ChIJ4SXk7icRrjsRdFfWPd5zdhE","name":"Visionscape Kids Preschool","category":"tuition-preschools","type":"preschool","area":"Sonnenahalli Colony","band":1000},
  {"id":"ChIJGdiDp8cRrjsR9Ar1ywqHcKw","name":"EuroKids Preschool, Hoodi","category":"tuition-preschools","type":"preschool","area":"Saketha Nagar","band":1250},
  {"id":"ChIJJz4CEpIRrjsROLe-knbWAWI","name":"Gopalan International School","category":"schools","type":"school","area":"Seetharampalya · Hoodi","band":2750,"lat":12.98511,"lon":77.71730},
  {"id":"ChIJ-9AZiNMRrjsR4jbN6lxnw04","name":"Kangaroo Kids International Preschool, Belathur Road","category":"tuition-preschools","type":"preschool","area":"Zonasha Retreat · Next to United Sai Arcade · Dommasandra East","band":1000,"lat":13.00828,"lon":77.73747,"src":"estimate"},
  {"id":"ChIJkZXEmmURrjsRJ_pq12D4D6Q","name":"Kangaroo Kids International Preschool, KR Puram","category":"tuition-preschools","type":"preschool","area":"4th Block · Ayyappa Nagar","band":2250},
] as const;

export const isEducation=(category:string)=>localEducation.some(row=>row.category===category);
