// Default AI prompts for workflow steps. {X} placeholders are filled from the entry data. Users can edit them in Settings.
export const JOB_SOURCES_PROMPT_TEMPLATE = `List {COMPANY_COUNT} real companies that hire "{JOB_TITLE}" in {LOCATION}, for {SENIORITY} level, {JOB_TYPE} roles.
Prefer companies that are actively hiring for this role now.
Return only JSON, no other text:
[{"name": "Company", "domain": "company.com"}]`
