# Photos kept in the repository

Put permission-cleared photos here, for example temple photos, Home slider photos and old
photographs of Pattikonda. They ship with the website, so they're never lost on a restart.

## Adding a photo

1. Copy the image into this folder, ideally in a sub-folder named after the place, e.g.
   `srisailam/gopuram.jpg` or `old/market-1975.jpg`.
2. Run `backend/.venv/bin/python scripts/prepare_photos.py` from the repository root. It adds the
   photo to `photos.json` and makes phone-sized copies in `_sized/`.
3. Fill in the photo's entry in `photos.json`:

```json
{
  "file": "srisailam/gopuram.jpg",
  "place": "srisailam",
  "kind": "landmark",
  "alt": "The east gopuram of the Srisailam temple",
  "caption": "East gopuram at sunrise",
  "credit": "Photographer's name",
  "permission": "Written permission from the photographer, 12 Nov 2026",
  "taken": null,
  "focal": [0.5, 0.4],
  "slide": { "title_en": "Srisailam", "title_te": "శ్రీశైలం", "action_label": "View temple", "order": 1 }
}
```

- `town`: which town the photo belongs to (`bengaluru`, `gooty`, …). Leave it out for Pattikonda.
  A photo, its listing and its slide belong to that town only, so Bengaluru's slider never shows
  another town. The same file may be listed twice, once per town, e.g. Gooty Fort for Gooty and for
  Pattikonda's places to visit.
- `place`: the listing's slug (the last part of its web address, e.g. `srisailam`, `mantralayam`).
  Leave it empty only for old photographs (`"kind": "archive"`).
- `kind`: `landmark`, `storefront`, `product`, or `archive` (old photos shown on About Us).
- `permission`: **required for the photo to appear.** Say how permission was given and when.
- `taken`: for old photos, roughly when, e.g. `"c. 1970s"`.
- `focal`: the point to keep in view when cropping (0–1 across, 0–1 down).
- `slide`: include it to show the photo in the Home slider.
- `history`: the English title of a history entry or story to illustrate with this photo
  (for example a Stories page entry). Such photos need no `place`.
- `now`: on an old photo, the file of a present-day photo of the same spot (also listed in
  `photos.json`, with its own credit and permission). The pair is shown on About Us as a
  "Then and now" slider. The present-day photo needs no `place`.

4. Commit the folder (including `_sized/` and `photos.json`) and deploy. On start, the site picks
   up the changes. Removing an entry hides that photo.

Shop owners' photos and photos sent in by residents are still uploaded through the admin.
