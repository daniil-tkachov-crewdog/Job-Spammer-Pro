// Default AI prompts for workflow steps. {X} placeholders are filled from the entry data. Users can edit them in Settings.
export const JOB_SOURCES_PROMPT_TEMPLATE = `List {COMPANY_COUNT} real companies in {LOCATION} that hire "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector: {SECTOR}.
Prefer companies that are actively hiring for this role now.
For each company give its main website domain and the direct URL of its careers/jobs page.
Rules:
- Only direct employers. No recruitment or staffing agencies, no "Confidential" or unnamed companies.
- "domain" is the company's own real website domain (plain ASCII, e.g. company.com).
- "careersUrl" must be on the company's own domain only (e.g. company.com/careers or careers.company.com).
  Never use any other website or search result URLs.
  If you cannot find the company's own careers page, use "".
- No duplicate companies.
Return only JSON, no other text, no citations:
{"companies": [{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]}`

/**
 * "Identify job sources" when the Dashboard "Company name" field has companies: find those companies' own websites
 * instead of picking random companies. {COMPANIES} — the names, comma-separated.
 */
export const GIVEN_COMPANIES_PROMPT_TEMPLATE = `Find the official websites of these companies: {COMPANIES}.
Location (to tell apart companies with the same name): {LOCATION}. Business sector: {SECTOR}.
For each company give its main website domain and the direct URL of its careers/jobs page.
Rules:
- Only these companies, one entry each, using the name as given. Skip a company only if you cannot find its website.
- "domain" is the company's own real website domain (plain ASCII, e.g. company.com).
- "careersUrl" must be on the company's own domain only (e.g. company.com/careers or careers.company.com).
  Never use any other website or search result URLs.
  If you cannot find the company's own careers page, use "".
Return only JSON, no other text, no citations:
{"companies": [{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]}`

/** "Identify recruitment agencies" (Where to look = Recruitment agencies). Same JSON shape as the companies prompt. */
export const AGENCY_SOURCES_PROMPT_TEMPLATE = `List {COMPANY_COUNT} real recruitment / staffing agencies in {LOCATION} that recruit "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector they recruit for: {SECTOR}.
Prefer agencies that advertise vacancies for this kind of role on their own website now.
For each agency give its main website domain and the direct URL of its own jobs / vacancies page.
Rules:
- Only recruitment or staffing agencies. No direct employers.
- No job boards, job aggregators, LinkedIn or other social or job-listing sites — only agencies' own websites.
- No "Confidential" or unnamed agencies.
- "domain" is the agency's own real website domain (plain ASCII, e.g. agency.com).
- "careersUrl" must be on the agency's own domain only (e.g. agency.com/jobs or jobs.agency.com).
  Never use any other website or search result URLs.
  If you cannot find the agency's own jobs page, use "".
- No duplicate agencies.
Return only JSON, no other text, no citations:
{"companies": [{"name": "Agency", "domain": "agency.com", "careersUrl": "https://agency.com/jobs"}]}`

/**
 * "Identify recruitment agencies" when the Dashboard "Agency name" field has agencies: find those agencies' own websites.
 * {COMPANIES} — the names, comma-separated.
 */
export const GIVEN_AGENCIES_PROMPT_TEMPLATE = `Find the official websites of these recruitment / staffing agencies: {COMPANIES}.
Location (to tell apart agencies with the same name): {LOCATION}. Business sector: {SECTOR}.
For each agency give its main website domain and the direct URL of its own jobs / vacancies page.
Rules:
- Only these agencies, one entry each, using the name as given. Skip an agency only if you cannot find its website.
- "domain" is the agency's own real website domain (plain ASCII, e.g. agency.com).
- "careersUrl" must be on the agency's own domain only (e.g. agency.com/jobs or jobs.agency.com).
  Never use job boards, job aggregators, LinkedIn, any other website or search result URLs.
  If you cannot find the agency's own jobs page, use "".
Return only JSON, no other text, no citations:
{"companies": [{"name": "Agency", "domain": "agency.com", "careersUrl": "https://agency.com/jobs"}]}`

/** Earlier default prompts. A saved prompt equal to one of these is upgraded to the current default. */
export const LEGACY_JOB_SOURCES_PROMPTS = [
  `List {COMPANY_COUNT} real companies in {LOCATION} that hire "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector: {SECTOR}.
Prefer companies that are actively hiring for this role now.
For each company give its main website domain and the direct URL of its careers/jobs page.
Rules:
- Only direct employers. No recruitment or staffing agencies, no "Confidential" or unnamed companies.
- "domain" is the company's own real website domain (plain ASCII, e.g. company.com).
- "careersUrl" must be on the company's own domain or its own careers site (e.g. careers.company.com, company.workday.com).
  Never use job boards or aggregators (LinkedIn, Indeed, Glassdoor, Reed, Totaljobs, CV-Library, etc.) or search result URLs.
  If you cannot find the company's own careers page, use "".
- No duplicate companies.
Return only JSON, no other text, no citations:
{"companies": [{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]}`,
  `List {COMPANY_COUNT} real companies in {LOCATION} that hire "{JOB_TITLE}" for {SENIORITY} level, {JOB_TYPE} roles.
Business sector: {SECTOR}.
Prefer companies that are actively hiring for this role now.
For each company give its main website domain and the direct URL of its careers/jobs page.
Return only JSON, no other text:
[{"name": "Company", "domain": "company.com", "careersUrl": "https://company.com/careers"}]`,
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
 * Scripted search, "Filter out potential job adverts" → "AI check". Sent once per company with the collected URLs.
 * {URLS} — one URL per line
 */
export const CAREER_LINKS_PROMPT_TEMPLATE = `Below are URLs collected from the website of {COMPANY_NAME} ({COMPANY_DOMAIN}), one per line.
Keep only the URLs that certainly or most likely lead to career pages: single job adverts, job lists / vacancy pages,
or careers pages where jobs are listed.
Drop everything else (products, services, news, blog, team, events, contact, legal pages, etc.).
We are looking for "{JOB_TITLE}" jobs in {LOCATION}, but do not drop a careers URL only because it does not name this job.
Use the exact URLs given. Return {"urls": []} if none are career pages.
Return only JSON, no other text:
{"urls": ["https://..."]}

URLs:
{URLS}`

/**
 * Scripted search, "Filter out potential job adverts" → "Decide whether to keep each page". Sent per company,
 * up to 20 pages per call.
 * {PAGES} — one block per page read: URL, page title, Google job data (if any) and the page text
 */
export const KEEP_PAGES_PROMPT_TEMPLATE = `Below are pages read from the website of {COMPANY_NAME}.
Keep only the pages that are, or most likely are, a job advert matching:
"{JOB_TITLE}" in {LOCATION}, {SENIORITY} level, {JOB_TYPE} roles, sector {SECTOR}.
Drop pages that are not a job advert or that advertise a different job or location.
Use the exact URLs given. Return {"urls": []} if none match.
Return only JSON, no other text:
{"urls": ["https://..."]}

Pages:
{PAGES}`

/**
 * Scripted search, "Verify them (AI)" step. Sent once per company with the pages the filter kept.
 * {PAGES} — one block per page: URL, page title and a short text snippet
 */
export const VERIFY_JOBS_PROMPT_TEMPLATE = `Below are pages from the website of {COMPANY_NAME} that mention "{JOB_TITLE}" and {LOCATION}.
Keep only pages that are ONE job advert (not a job list, not a news or team page) matching:
"{JOB_TITLE}" in {LOCATION}, {SENIORITY} level, {JOB_TYPE} roles, sector {SECTOR}.
Use the exact URLs given. Return {"jobs": []} if none match.
Return only JSON, no other text:
{"jobs": [{"url": "https://...", "title": "job title from the page", "location": "location from the page"}]}

Pages:
{PAGES}`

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
  Group them into 3-5 categories. If "skills" is given, EVERY one of those skills must appear on the CV exactly as written;
  add your generated skills on top of them.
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

/**
 * Application process ("Fill up the forms", "Upload CV file", "Finish application process"). Sent once per form page.
 * {JOB_URL} — the job advert being applied to
 * {CANDIDATE_DATA} — JSON of the CV tab fields ticked in "Get candidate's data"
 * {PERSONAL_INFO} — JSON of the Personal Information fields ticked in "Fill up the forms"
 * {CV_FILE} — file name of the customised CV PDF, or "none"
 * {PAGE} — URL, title, headings, error messages and the start of the page text
 * {FIELDS} — the form fields and buttons on the page, one per line, each with an id
 * {HISTORY} — actions already done on earlier pages of this application
 * {TODAY} — today's date (YYYY-MM-DD)
 */
export const APPLY_FORM_PROMPT_TEMPLATE = `You are filling in an online job application form for the candidate, one page at a time.
Job advert: {JOB_URL}
Today: {TODAY}

Candidate data (CV tab, JSON):
{CANDIDATE_DATA}

Personal information for application questions (JSON; a missing field means it must not be used):
{PERSONAL_INFO}

CV file available for upload: {CV_FILE}

Actions already done on earlier pages:
{HISTORY}

Current page:
{PAGE}

Form fields and buttons on the page (id | kind | label | details):
{FIELDS}

Rules:
- Fill every required field and every field you can answer truthfully from the data above. Leave optional fields empty if the data has no answer.
- Never invent contact details, dates, qualifications or employers. For a question the data does not answer,
  pick the most neutral option ("Prefer not to say" / "I do not wish to answer") if there is one; otherwise leave it.
- Opinion, personality, motivation, preference or scenario questions ("Which trait do you align with?", "What motivates you?",
  "What would you do?"): these have no right or wrong answer. Read the question and its options and pick the answer that best
  fits the candidate and the job. Always answer them, especially when required. Free-text versions: write a short, positive answer.
- Personal / diversity questions: answer only from the personal information above; if a field is missing, choose "Prefer not to say" if offered.
- "How did you hear about us?" (or similar) when required: pick a random option from the ones offered (if it is a text field, write a plausible answer).
- Yes/No eligibility questions (right to work, sponsorship, notice period, salary): answer only if the data clearly says; otherwise leave them and set status "needs_user".
- Upload the CV into the CV/resume upload field with "upload_cv". Do not upload it into cover letter or other fields.
- Accept required privacy / terms checkboxes.
- Custom dropdowns: "click" the field to open it; its options appear on the next page read.
- "choose" clicks an option-like element (custom radio, option card, "clickable") without leaving the page.
- Skip fields that already hold the right value.
- End the actions with ONE "click" on the button that moves the application forward (Apply, Next, Continue, Review, Submit).
  Nothing may come after that click.
- If the page asks to log in, create an account, or solve a captcha, return status "needs_user".
- If the page confirms the application was sent (thank you / application received), return status "submitted" with no actions.
- If this is not an application page and there is no way forward, return status "cannot_apply".

Return only JSON, no other text:
{"status": "continue" | "submitted" | "needs_user" | "cannot_apply",
 "note": "one short sentence about this page",
 "actions": [
  {"type": "fill", "id": "e1", "value": "text"},
  {"type": "select", "id": "e2", "value": "visible option text"},
  {"type": "check", "id": "e3", "value": true},
  {"type": "choose", "id": "e6"},
  {"type": "upload_cv", "id": "e4"},
  {"type": "click", "id": "e5"}
 ]}`

/**
 * "Create an account": added to the "Fill up the forms" prompt when the step is on (not editable).
 * {EMAIL} — the email address linked in Settings → Email Connector
 * {PASSWORD} — a placeholder the app replaces with the real password (the AI never sees it)
 */
export const CREATE_ACCOUNT_NOTE_TEMPLATE = `

CREATE AN ACCOUNT ("Create an account" step is on). These rules replace the rule about log-in / create-account pages:
- Sign-up / register / log-in wall: create an account with email "{EMAIL}" and password {PASSWORD}.
  Write exactly {PASSWORD} as the value of EVERY password and confirm-password field (the app puts the real password in).
  Fill the other sign-up fields from the candidate data and accept the required terms.
  If the page offers to apply as a guest / without an account, do that instead.
- Never use "Sign in with Google / LinkedIn / Facebook / Apple / Microsoft" buttons.
- The site says an account with this email already exists, or logging in with this email and password fails:
  click "Forgot password" / "Reset password", enter the email and submit. Do not stop for this.
- A new-password page (after a reset): write {PASSWORD} into the new password fields and submit.
- Log in with "{EMAIL}" and {PASSWORD} whenever a log-in page appears after the account was created or its password was reset.
- The site says it sent an email (verification code, confirmation / activation link, password reset link), or the page asks for
  a code from an email: return status "await_email" with no actions and say in "note" what the email should contain.
  The app reads the mailbox and adds the code, link or instructions to the history.
- The history holds a verification code from the email: fill it into the code field (one character per box if it is split into
  boxes) and click the button that confirms it. Follow any other instruction from the email that the history shows.
- Once logged in / verified, if this page is not the application (e.g. a profile or dashboard page), use {"type": "open_job"} as
  the last action: the app opens the job advert again and clicks its Apply button.
- Set "account" when this page does an account step: "created" (sign-up form submitted), "password_reset" (new password set),
  "logged_in" (logged in with the email and password). Otherwise leave it out.
- Captcha: status "needs_user".
- Allowed status also: "await_email". Allowed action also: {"type": "open_job", "id": ""}.
- Extra JSON field: "account": "created" | "password_reset" | "logged_in" (only when it applies).`

/**
 * "Create an account": reads new emails and finds the verification code / link the website sent. Sent once per batch of new emails.
 * {SITE} — URL of the page waiting for the email
 * {EXPECTED} — what the page said the email contains
 * {EMAILS} — the new emails (index, from, subject, received, text)
 */
export const VERIFY_EMAIL_PROMPT_TEMPLATE = `The app is creating an account (or resetting its password) on a website and waits for the email the website sent.
Website page: {SITE}
What the page said: {EXPECTED}

New emails:
{EMAILS}

Find the email sent by this website for this step (match the sender, the company / site name and the subject). Ignore all other emails.
From it take:
- "code": the verification / one-time code, exactly as written, or "" if there is none.
- "link": the one link to open to verify / confirm / activate the account or to reset the password, or "" if there is none.
  Never pick unsubscribe, privacy, help, social media or tracking-only links.
- "instructions": any other thing the email asks to do, in one short sentence, or "".

Return only JSON, no other text:
{"found": true | false, "email": <index of the email>, "code": "string", "link": "string", "instructions": "string"}`
