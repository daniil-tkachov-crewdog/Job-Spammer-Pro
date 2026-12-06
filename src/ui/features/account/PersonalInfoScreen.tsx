// Account → Personal Information: answers to personal / diversity questions that application forms ask,
// so AI can fill them in automatically.
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Info, Save } from 'lucide-react'
import TextField from '../../components/TextField'
import Button from '../../components/Button'
import ScreenHeader from '../../components/ScreenHeader'
import { api } from '../../hooks/useApi'
import type { PersonalInfo } from '../../../shared/types'

const FIELDS: { key: keyof PersonalInfo; label: string; placeholder?: string }[] = [
  { key: 'linkedin', label: 'LinkedIn profile', placeholder: 'https://www.linkedin.com/in/your-name' },
  { key: 'gender', label: 'Gender' },
  { key: 'genderSameAsBirth', label: 'Is your gender the same as assigned at birth?', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'pronouns', label: 'Pronouns', placeholder: 'e.g. he/him, she/her, they/them' },
  { key: 'sexuality', label: 'Sexuality', placeholder: 'e.g. Straight, Gay, Lesbian, Bisexual' },
  { key: 'nationality', label: 'Nationality' },
  { key: 'ethnicity', label: 'Ethnicity / Race' },
  { key: 'age', label: 'Age' },
  { key: 'religion', label: 'Religion' },
  { key: 'maritalStatus', label: 'Marital status' },
  { key: 'disability', label: 'Disability', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'veteranStatus', label: 'Veteran status', placeholder: 'Yes / No / Prefer not to say' },
  { key: 'caringResponsibilities', label: 'Caring responsibilities', placeholder: 'e.g. Parent, carer, none' },
  { key: 'socioEconomicBackground', label: 'Socio-economic background', placeholder: 'e.g. type of school attended, parents went to university' }
]

const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, ''])) as unknown as PersonalInfo

export default function PersonalInfoScreen({ onBack }: { onBack: () => void }) {
  const [info, setInfo] = useState<PersonalInfo>(EMPTY)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api.personalInfo.load().then((p) => p && setInfo({ ...EMPTY, ...p }))
  }, [])

  const set = (key: keyof PersonalInfo) => (value: string) => {
    setInfo((i) => ({ ...i, [key]: value }))
    setSaved(false)
  }

  const save = async () => {
    await api.personalInfo.save(info)
    setSaved(true)
  }

  return (
    <div className="mx-auto max-w-3xl p-8">
      <ScreenHeader
        title="Personal Information"
        right={
          <Button variant="secondary" icon={<ArrowLeft size={16} />} onClick={onBack}>
            Back
          </Button>
        }
      />

      <div className="mb-6 flex gap-3 rounded-xl border border-accent/40 bg-accent/10 p-4 text-sm">
        <Info size={18} className="mt-0.5 shrink-0 text-accent" />
        <p>
          Many companies ask these (frankly ridiculous) personal questions in their application forms. That's the only reason we
          ask you to fill them in here: so AI can tick the right boxes for you automatically. Leave any field empty and AI will
          choose "Prefer not to say" where it can.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-surface p-6">
        {FIELDS.map((f) => (
          <TextField key={f.key} label={f.label} value={info[f.key]} onChange={set(f.key)} placeholder={f.placeholder} />
        ))}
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
