# Bengaluru rollout

Keep Bengaluru in draft while preparing local data. Deploy the frontend and API together. Run the usual migrations and bootstrap. Check that existing edited area coordinates are intact. Neighbourhood coordinates are approximate navigation anchors, including the Kaikondrahalli stretch of Sarjapur Road.

| Phase | What to verify |
|---|---|
| 1. City readiness | Review the admin checklist with a Bengaluru editor. Confirm contacts, directory facts, market coverage and channel ownership. The checks are advisory. |
| 2. Neighbourhoods | Select each of 18 areas, reload and switch to Pattikonda. Confirm each city remembers its own selection. |
| 3. Transport | Check BMTC, BMRCL and traffic links. Supply sourced routes and review Metro data before enabling it. No live position feed is connected. |
| 4. Utilities | Check local notices against BESCOM and BWSSB. Test publication and expiry. Zero notices means nothing has been posted. |
| 5. Businesses | Verify ten real shop records. Confirm demo and paid-only entries cannot pass the verification filter. Review service providers separately. |
| 6. Housing and jobs | Check PG, room and job filters with moderated listings. Confirm area labels with publishers. |
| 7. Local guide | Try English, Kannada, Hindi and Telugu keywords. Ranking runs locally and returns service links. There is no conversational model. |
| 8. Business plans | Review local prices. Compare monthly plans over 1 and 12 months. The calculator only estimates. Existing booking and payment review remain manual. |
| 9. Discoverability | Run the Bengaluru Playwright suite against the seeded API. Check phone layouts, draft indexing, performance on slow mobile data and canonical URLs before promotion. |
| 10. Release | Follow the Android README. Confirm final package name and Play account, signing, domain association, device tests and declarations. Publish only after local review. |

For rollback, return Bengaluru to draft and restore the previous frontend and API together. Preserve editor data. An installed launcher loads the deployed website, so testing the web build locally does not change the Android app on a phone.
