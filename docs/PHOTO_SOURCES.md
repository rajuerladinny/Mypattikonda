# Photos: what's added and what's still needed

Local landmark photos live in `frontend/public/assets/photos/` and are listed in `photos.json`
(see the README in that folder for how to add one).

## Added (17 photos, free licences from Wikimedia Commons)

Each photo's credit and licence is shown on the site with a link to its Commons page. Keep the
credit line if you crop or edit a photo. For CC BY-SA photos, edited versions must use the same licence.

| Place | File | Photographer | Licence | Commons page |
| --- | --- | --- | --- | --- |
| Mantralayam (Home slide) | `mantralayam/raghavendra-mutt.jpg` | Mouryan | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:View_of_Sri_Guru_Raghavendra_Swamy_Mutt,_Mantrayalam.jpg) |
| Mantralayam | `mantralayam/mutt-main-building.jpg` | Chaduvari | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Mantralayam_Raghavendra_Matham.jpg) |
| Srisailam (Home slide) | `srisailam/temple-entrance.jpg` | Chintohere | Public domain | [link](https://commons.wikimedia.org/wiki/File:Srisailam-temple-entrance.jpg) |
| Srisailam | `srisailam/entrance-arch.jpg` | రవిచంద్ర (Ravichandra) | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Entrance_of_Srisailam_temple.jpg) |
| Mahanandi | `mahanandi/temple-gateway.jpg` | P. Madhusudan | CC0 | [link](https://commons.wikimedia.org/wiki/File:Mahanadi_Temple,_Mahanandi,_Andhra_Pradesh_India_-_1.jpg) |
| Mahanandi | `mahanandi/nandi.jpg` | P. Madhusudan | CC0 | [link](https://commons.wikimedia.org/wiki/File:Nandi_at_Mahanadi_Temple,_Mahanandi,_Andhra_Pradesh_India_-_1.jpg) |
| Ahobilam (Home slide) | `ahobilam/upper-ahobilam.jpg` | Batthini Vinay Kumar Goud | CC BY 4.0 | [link](https://commons.wikimedia.org/wiki/File:Upper_Ahobilam_temple_Gopuram_view_from_entrance.jpg) |
| Ahobilam | `ahobilam/prahlada-varada-temple.jpg` | Veera Narayana | CC BY 4.0 | [link](https://commons.wikimedia.org/wiki/File:Prahlada_Varada_Lakshmi_Narasimha_Temple,_Ahobilam_in_February_2024_(1).jpg) |
| Yaganti | `yaganti/gopuram.jpg` | Pusulurisudhakara | CC BY-SA 3.0 | [link](https://commons.wikimedia.org/wiki/File:Yaganti_Gopuram.JPG) |
| Jogulamba, Alampur | `jogulamba-alampur/gopuram.jpg` | రహ్మానుద్దీన్ (Rahmanuddin) | CC BY-SA 3.0 | [link](https://commons.wikimedia.org/wiki/File:Jogulamba_temple_gopuram_alampur.JPG) |
| Jogulamba, Alampur | `jogulamba-alampur/temple-entrance.jpg` | A.Murali | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Jogulamba_temple,_Alampur_01.jpg) |
| Kasapuram | `kasapuram/anjaneya-temple.jpg` | Mukesh721 | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Kasapuram_anjaneya_swamy_temple.jpg) |
| Gooty Fort (Home slide) | `gooty-fort/fort-hill.jpg` | Imrx100 | CC BY-SA 3.0 | [link](https://commons.wikimedia.org/wiki/File:Gooty_Fort.JPG) |
| Gooty Fort | `gooty-fort/fort-ruins.jpg` | Microrao | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Gooty_fort_ruins.jpg) |
| Gooty Fort | `gooty-fort/view-from-top.jpg` | Sudheendrasp1 | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:Top_view_from_Gooty_fort.jpg) |
| Stories: Rajula Mandagiri edict | `rajula-mandagiri/ashoka-edict.jpg` | Bharathkumarvaishnava | CC BY-SA 4.0 | [link](https://commons.wikimedia.org/wiki/File:King_Ashoka_Minor_Edict_at_Rajulamandagiri,_Near_Pattikonda,_Kurnool_dist,_Andhra_Pradesh..jpg) |
| Stories: Jonnagiri edict | `jonnagiri/ashoka-edict.jpg` | Ms Sarah Welch | CC0 | [link](https://commons.wikimedia.org/wiki/File:3rd-century_BCE_Jonnagiri_Erragudi_Yerragudi_Asoka_rock_edict_inscription,_Andhra_Pradesh_India_-_04.jpg) |

These are resized copies (1280 px wide) of the originals.

## Category banners (24 Bengaluru place lists)

The 24 Kodigehalli directory banners are AI-generated examples. They do not depict the businesses in the results. Each card identifies the sample in English or Kannada.

The category keys, file names and descriptions are in `frontend/src/components/categoryPhotos.ts`. Each entry uses `<file>-480.webp` and `<file>-960.webp` in `frontend/public/assets/photos/categories/`. These banners are separate from the Wikimedia photos elsewhere on the site.

## Optional extras on Commons (not added)

Good photos you can add the same way if you want more per place:
- Mantralayam: [Shri Raghavendra Math 01–09](https://commons.wikimedia.org/w/index.php?search=Shri+Raghavendra+Math+Harvinder&ns6=1) (CC BY 4.0, Harvinder Chandigarh)
- Ahobilam: [Jwala and Karanja Narasimha temples](https://commons.wikimedia.org/w/index.php?search=Narasimha+Temple+at+Ahobilam+Chaduvari&ns6=1) (CC BY-SA 4.0, Chaduvari)
- Yaganti: [Yaganti 1–11 series](https://commons.wikimedia.org/w/index.php?search=Yaganti+Saisumanth532&ns6=1) (CC BY-SA 4.0, Saisumanth532)
- Jonnagiri edicts: [more photos of the inscription](https://commons.wikimedia.org/w/index.php?search=Jonnagiri+Asoka+rock+edict&ns6=1) (CC0)

## Still needed: take locally, with permission

**Watch out:** the Commons photos named "Pathikonda.jpg" and "Pathikonda Hill View From New School.jpg"
show a *different* Pathikonda, in Gangavaram mandal of Chittoor district. Don't use them.

Nothing suitable is on Commons for these, so they need photos taken in or near Pattikonda.
Record who took each one and their permission in the `permission` field.

- [ ] **Urukunda Eranna Swamy temple**
- [ ] **Sri Mahayogi Lakshmamma Avva shrine, Adoni.** Commons only has photos of Adoni town and the hills, not the shrine.
- [ ] **Pattikonda town (most wanted, for the Home slider):** the tomato market yard, the hill, the bus station and the main bazaar. Add them with a `slide` entry in `photos.json` to show them on Home
- [ ] **Pattikonda temples** (the 7 draft listings)
- [ ] **Lakshmi Theatre, Government Degree College** (the starter listings)
- [ ] **Ooru vakili** (the old village gate), if it still stands, plus old photos of it for "Then and now"
- [ ] **Jonnagiri diamond fields after rain, and the gold mine.** Only with the landowner's or company's permission.

Never copy photos from Google Images, news sites or Facebook without the owner's written permission.
