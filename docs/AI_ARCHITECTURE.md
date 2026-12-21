# Mana AI pilot design

M5 proposal. Reuse existing services for answers and limit model use to queries that need interpretation or synthesis.

1. Accept typed or spoken English, Telugu or Kannada. Use the chosen town and optional approximate origin. Ask for clarification when a locality is ambiguous.
2. Extract intent, category, radius and date. Validate parameters before calling allowlisted read-only services. Keep distance, date and price calculations in application code.
3. Retrieve published places, dated market prices or official notices. Preserve record IDs, source links, timestamps and expiry. Treat retrieved text as data.
4. Return a localised answer with evidence and call, map or save actions. Let the resident initiate contact. Keep private records and precise coordinates out of model prompts.
5. Cache public data by town, language, filters and data revision until its earliest expiry. Cap model spending and fall back to direct results during outages or exhausted budgets.

| Evaluation case | Expected behaviour |
| --- | --- |
| Pharmacy with unknown hours | Offer contact details without claiming it is open |
| Mixed Telugu and English place query | Resolve the intended town or ask for the area |
| Crop comparison with missing prior price | Show the dated price and omit the change |
| Expired darshan bulletin | Link to current official guidance without a live wait estimate |
| Draft listing or unsupported answer | Exclude restricted data and acknowledge evidence gaps |

Before launch measure factual support, correct refusals, action relevance, response time and cost per answered query in each language.
