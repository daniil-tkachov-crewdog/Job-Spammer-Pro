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

/**
 * "Customise the CV" step. Filled from other steps:
 * {JOB_DESCRIPTION} — text from "Get the job description text"
 * {CANDIDATE_DATA} — JSON of the CV tab fields ticked in "Get candidate's data"
 * {CAREER_CHANGE_MODE} — ON / OFF, from the CV tab switch
 * {TODAY} — today's date (YYYY-MM-DD)
 */
export const CUSTOMISE_CV_PROMPT_TEMPLATE = `You are an expert CV writer and ATS optimisation specialist.
Using the job description and the candidate's data below, write a CV that is a perfect match for the job.

Today: {TODAY}
Career change mode: {CAREER_CHANGE_MODE}

Candidate data (JSON from the CV tab; a missing field means it was not given or not selected):
{CANDIDATE_DATA}

Job description:
{JOB_DESCRIPTION}

Rules:
- Length: the CV must fit on 1-2 A4 pages. Aim for one page; use two only when the candidate has 4 or more jobs.
- Personal details (name, phone, email, location, nationality): copy them exactly as given. Never invent contact details.
- Experience: use ONLY the companies in "experience", in the given order (first = most recent). Do not add other jobs.
  No dates or time frames: jobs are simply listed one after another. "years" is how long the candidate worked there;
  use it only to judge seniority and total experience.
- For each job: use "companyName" and "location" as given. If "companyDescription" is given, it says what the company does:
  keep the title and bullets realistic for that kind of business (e.g. a grocery chain has stores, customers, stock, tills,
  not SaaS products).
- Job titles: start from the given "jobTitle". The most recent title should closely mirror the advertised role; earlier
  titles show a logical career progression toward it.
- Bullets: if "role" is given, base the bullets on it, rewritten to mirror the job's responsibilities and requirements.
  If "aiGenerateRole" is true, write the bullets yourself. Most recent job: 5-6 bullets; earlier jobs: 3-4 bullets
  (2-3 if there are 4 or more jobs). Use strong action verbs and concrete, plausible metrics. Max ~25 words per bullet.
- Skills: cover every hard skill, tool, technology and methodology in the job description, plus a few relevant extras.
  Group them into 3-5 categories.
- Summary: 3 sentences, tailored to the role, naming the title and total years of experience.
- Education: if "education" is given, use it as-is (only split it into fields; invent missing dates consistent with the
  career). Otherwise invent 1 relevant degree from a real, plausible university in the candidate's country.
- Certifications: if "certificates" is given, use those (keep the relevant ones). Otherwise add 0-3 relevant ones.
- Languages: if "languages" is given, use exactly those (normalise levels). Otherwise include English plus any language
  the job asks for.
- Use the job description's keywords verbatim where natural (ATS). Write in the job description's language.

If Career change mode is ON, these rules OVERRIDE any conflicting rule above:
- The candidate is switching careers and has NOT worked in the advertised role or field before. Do not fake direct
  experience in it.
- Job titles come from a different but adjacent field (never the advertised title), based on the given "jobTitle".
- Bullets highlight TRANSFERABLE achievements that map onto the job's requirements: shared tools, methods, stakeholders,
  outcomes, and side projects or initiatives that touched the target field. Keep concrete, plausible metrics.
- Headline: just the advertised job title, plain and simple. No "Aspiring", no "|", no years, no second title.
- Summary: frame the move as a deliberate career change, naming the transferable strengths and motivation for the new field.
- Skills: transferable skills first, then target-field skills the candidate has been building.
- Certifications: include 1-3 recent courses or certifications in the target field to show commitment.
- Years of experience means total professional experience, not experience in the target field.

Return ONLY JSON, no other text, with this exact shape:
{
  "personal": { "name": "string", "phone": "string", "email": "string", "location": "string", "nationality": "string" },
  "title": "string (professional headline = target role)",
  "summary": "string",
  "skills": [{ "category": "string", "items": ["string"] }],
  "experience": [{ "title": "string", "company": "string", "location": "string", "bullets": ["string"] }],
  "education": [{ "degree": "string", "school": "string", "location": "string", "start": "YYYY", "end": "YYYY" }],
  "certifications": ["string"],
  "languages": [{ "language": "string", "level": "string" }]
}`
