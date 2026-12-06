// CV screen: user's base profile (contacts, experience blocks, education, certificates, languages,
// career change mode) used to generate CVs.
import { useEffect, useState } from 'react'
import { Check, HelpCircle, Plus, Save, Trash2, X } from 'lucide-react'
import TextField from '../../components/TextField'
import TextArea from '../../components/TextArea'
import Switch from '../../components/Switch'
import Button from '../../components/Button'
import ScreenHeader from '../../components/ScreenHeader'
import { api } from '../../hooks/useApi'
import type { CVExperience, CVProfile } from '../../../shared/types'

type TextKey = 'name' | 'phone' | 'email' | 'linkedin' | 'location' | 'nationality' | 'education' | 'certificates' | 'languages'

const EMPTY_EXPERIENCE: CVExperience = {
  jobTitle: '',
  companyName: '',
  location: '',
  companyDescription: '',
  role: '',
  aiGenerateRole: false,
  years: ''
}

const EMPTY: CVProfile = {
  name: '',
  phone: '',
  email: '',
  linkedin: '',
  location: '',
  nationality: '',
  experience: [EMPTY_EXPERIENCE],
  education: '',
  certificates: '',
  languages: '',
  skills: [],
  careerChangeMode: true
}
const REQUIRED: TextKey[] = ['name', 'phone']

const CAREER_CHANGE_HELP =
  'In this mode AI generates your CV assuming you have no experience in the field you are applying for, ' +
  'so it builds the best possible career change CV.'

export default function CVScreen() {
  const [profile, setProfile] = useState<CVProfile>(EMPTY)
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [saved, setSaved] = useState(false)
  const [skill, setSkill] = useState('')

  useEffect(() => {
    // Merge with defaults so profiles saved before new fields existed still load.
    api.cv.load().then((p) => {
      if (!p) return
      const { latestJobTitle, ...rest } = p as CVProfile & { latestJobTitle?: string }
      const experience = rest.experience?.length ? rest.experience.map((e) => ({ ...EMPTY_EXPERIENCE, ...e })) : EMPTY.experience
      // Older profiles kept the job title at the top level; move it into the first company.
      if (latestJobTitle && !experience[0].jobTitle) experience[0] = { ...experience[0], jobTitle: latestJobTitle }
      setProfile({ ...EMPTY, ...rest, experience })
    })
  }, [])

  const update = (patch: Partial<CVProfile>) => {
    setProfile((p) => ({ ...p, ...patch }))
    setSaved(false)
  }

  const set = (key: TextKey) => (value: string) => {
    update({ [key]: value })
    setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const setExp = (i: number, patch: Partial<CVExperience>) => {
    update({ experience: profile.experience.map((e, j) => (j === i ? { ...e, ...patch } : e)) })
    if ('jobTitle' in patch) setErrors((e) => ({ ...e, [`jobTitle${i}`]: undefined }))
  }

  const addExp = () => update({ experience: [...profile.experience, EMPTY_EXPERIENCE] })
  const removeExp = (i: number) => {
    update({ experience: profile.experience.filter((_, j) => j !== i) })
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('jobTitle'))))
  }

  const addSkill = () => {
    const s = skill.trim()
    if (!s) return
    if (!profile.skills.some((x) => x.toLowerCase() === s.toLowerCase())) update({ skills: [...profile.skills, s] })
    setSkill('')
  }
  const removeSkill = (i: number) => update({ skills: profile.skills.filter((_, j) => j !== i) })

  const save = async () => {
    const missing: Record<string, string> = Object.fromEntries(REQUIRED.filter((k) => !profile[k].trim()).map((k) => [k, 'Required']))
    profile.experience.forEach((e, i) => {
      if (!e.jobTitle.trim()) missing[`jobTitle${i}`] = 'Required'
    })
    setErrors(missing)
    if (Object.keys(missing).length) return
    await api.cv.save(profile)
    setSaved(true)
  }

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader title="CV" subtitle="Your base details. The app will tailor a CV to each job from these." />

      <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
        <div className="grid grid-cols-2 gap-4">
          <TextField label="Name" required value={profile.name} onChange={set('name')} error={errors.name} />
          <TextField label="Phone number" required value={profile.phone} onChange={set('phone')} error={errors.phone} type="tel" />
          <TextField label="Email" value={profile.email} onChange={set('email')} type="email" />
          <TextField label="LinkedIn profile" value={profile.linkedin} onChange={set('linkedin')} placeholder="https://www.linkedin.com/in/your-name" />
          <TextField label="Location" value={profile.location} onChange={set('location')} />
          <TextField label="Nationality" value={profile.nationality} onChange={set('nationality')} />
        </div>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Experience</h2>
      <div className="flex flex-col gap-4">
        {profile.experience.map((exp, i) => (
          <div key={i} className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-muted">{i === 0 ? 'Latest company' : `Previous company ${i}`}</span>
              {profile.experience.length > 1 && (
                <button type="button" onClick={() => removeExp(i)} className="text-muted hover:text-danger" aria-label="Remove company">
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <TextField label="Job title" required value={exp.jobTitle} onChange={(v) => setExp(i, { jobTitle: v })} error={errors[`jobTitle${i}`]} />
              <TextField label="Company name" value={exp.companyName} onChange={(v) => setExp(i, { companyName: v })} />
              <TextField label="Location" value={exp.location} onChange={(v) => setExp(i, { location: v })} />
              <TextField label="Years at the company" type="number" min={0} step={0.5} value={exp.years} onChange={(v) => setExp(i, { years: v })} />
            </div>
            <TextArea label="What the company does" value={exp.companyDescription} onChange={(v) => setExp(i, { companyDescription: v })} />
            <div className="flex flex-col gap-2">
              <TextArea
                label="Describe your role there"
                value={exp.role}
                onChange={(v) => setExp(i, { role: v })}
                disabled={exp.aiGenerateRole}
                placeholder={exp.aiGenerateRole ? 'AI will generate this' : undefined}
              />
              <Switch label="Let AI generate this" checked={exp.aiGenerateRole} onChange={(v) => setExp(i, { aiGenerateRole: v })} />
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={addExp}
          className="flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm text-muted transition-colors hover:border-accent hover:text-accent"
        >
          <Plus size={16} /> Add previous company
        </button>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Skills</h2>
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-6">
        <p className="text-sm text-muted">Every skill you add goes on the CV. AI adds more skills on top for each job.</p>
        <div
          className="flex items-end gap-3"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addSkill()
            }
          }}
        >
          <div className="flex-1">
            <TextField label="Skill" value={skill} onChange={setSkill} placeholder="e.g. Project management" />
          </div>
          <Button icon={<Plus size={16} />} onClick={addSkill} disabled={!skill.trim()}>
            Add
          </Button>
        </div>
        {profile.skills.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {profile.skills.map((s, i) => (
              <span key={s} className="flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1 text-sm">
                {s}
                <button type="button" onClick={() => removeSkill(i)} className="text-muted hover:text-danger" aria-label={`Remove ${s}`}>
                  <X size={14} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-8 flex flex-col gap-5 rounded-xl border border-border bg-surface p-6">
        <TextArea label="Education" value={profile.education} onChange={set('education')} />
        <TextArea label="Certificates" value={profile.certificates} onChange={set('certificates')} />
        <TextArea label="Languages" value={profile.languages} onChange={set('languages')} rows={2} />
        <Switch
          label="Career change mode"
          checked={profile.careerChangeMode}
          onChange={(v) => update({ careerChangeMode: v })}
          extra={
            <span className="group relative flex text-muted">
              <HelpCircle size={14} className="cursor-help" />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-72 -translate-x-1/2 rounded-lg border border-border bg-surface-2 p-3 text-xs text-text opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {CAREER_CHANGE_HELP}
              </span>
            </span>
          }
        />
      </div>

      <div className="mt-6 flex items-center justify-end gap-4">
        {saved && (
          <span className="flex items-center gap-1 text-sm text-success">
            <Check size={16} /> Saved
          </span>
        )}
        <Button icon={<Save size={16} />} onClick={save} className="px-8">
          Save
        </Button>
      </div>
    </div>
  )
}
