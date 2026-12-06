// "Get candidate's data" step: the CV tab fields ticked in the step settings, as JSON for AI prompts.
// Used by CV generation ("Customise the CV") and by the application process ("Fill up the forms").
import { CANDIDATE_FIELD_OPTIONS } from '../../shared/options'
import { workflowSettings } from '../workflow/workflowSettings'
import { cvStore } from './cvStore'

export interface CandidateData {
  /** Ticked, non-empty CV fields as pretty JSON ('{}' if there is no CV profile). */
  json: string
  /** Career change mode: on in the CV tab and ticked in the step settings. */
  careerChangeMode: boolean
}

const EXP_KEYS = ['jobTitle', 'companyName', 'companyLocation', 'companyDescription', 'role', 'years'] as const

/**
 * `forCv` = true: experience blocks also carry "aiGenerateRole" (the CV prompt writes those bullets itself).
 * Otherwise an AI-generated role is simply left out.
 */
export async function getCandidateData(forCv = false): Promise<CandidateData> {
  const [profile, use] = await Promise.all([cvStore.load(), workflowSettings.loadCandidateData()])
  if (!profile) return { json: '{}', careerChangeMode: false }
  const out: Record<string, unknown> = {}
  for (const k of ['name', 'phone', 'email', 'linkedin', 'location', 'nationality', 'education', 'certificates', 'languages'] as const) {
    if (use[k] && profile[k]?.trim()) out[k] = profile[k].trim()
  }
  const skills = (profile.skills ?? []).map((s) => s.trim()).filter(Boolean)
  if (use.skills && skills.length) out.skills = skills
  const expKeys = CANDIDATE_FIELD_OPTIONS.map((o) => o.value).filter((k) => (EXP_KEYS as readonly string[]).includes(k) && use[k])
  const experience = profile.experience
    .map((e) => {
      const src: Record<string, string> = {
        jobTitle: e.jobTitle,
        companyName: e.companyName,
        companyLocation: e.location,
        companyDescription: e.companyDescription,
        role: e.aiGenerateRole ? '' : e.role,
        years: e.years
      }
      const block: Record<string, unknown> = Object.fromEntries(expKeys.map((k) => [k, src[k]?.trim()]).filter(([, v]) => v))
      if (forCv && use.role && e.aiGenerateRole) block.aiGenerateRole = true
      return block
    })
    .filter((e) => Object.keys(e).length)
  if (experience.length) out.experience = experience
  return { json: JSON.stringify(out, null, 2), careerChangeMode: use.careerChangeMode && !!profile.careerChangeMode }
}
