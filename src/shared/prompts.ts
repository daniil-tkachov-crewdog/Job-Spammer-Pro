// Default AI prompts for workflow steps. {X} placeholders are filled from the entry data. Users can edit them in Settings.
export const JOB_SOURCES_PROMPT_TEMPLATE = `List {COMPANY_COUNT} real companies in {LOCATION} that hire "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector: {SECTOR}.
Prefer companies that are actively hiring for this role now.
For each company give its main website domain and the direct URL of its careers/jobs page.
Return only JSON, no other text:
[{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]`

/** Earlier default prompts. A saved prompt equal to one of these is upgraded to the current default. */
export const LEGACY_JOB_SOURCES_PROMPTS = [
  `List {COMPANY_COUNT} real companies that hire "{JOB_TITLE}" in {LOCATION}, for {SENIORITY} level, {JOB_TYPE} roles.
Prefer companies that are actively hiring for this role now.
Return only JSON, no other text:
[{"name": "Company", "domain": "company.com"}]`
]

export const JOB_LINKS_PROMPT_TEMPLATE = `Below are links from the careers pages of {COMPANY_NAME}, one per line as "link text → URL".
Pick only links that are single job adverts matching: "{JOB_TITLE}" in {LOCATION}, {SENIORITY} level, {JOB_TYPE} roles, sector {SECTOR}.
Ignore job lists, filters, categories and anything that is not one job advert.
Return only JSON, no other text: ["https://...", "https://..."]. Return [] if none match.

Links:
{LINKS}`
