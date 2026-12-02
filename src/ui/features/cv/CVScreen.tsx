// CV screen: user's base profile (name, phone, location, nationality, latest job title) used to generate CVs.
import { useEffect, useState } from 'react'
import { Check, Save } from 'lucide-react'
import TextField from '../../components/TextField'
import Button from '../../components/Button'
import ScreenHeader from '../../components/ScreenHeader'
import { api } from '../../hooks/useApi'
import type { CVProfile } from '../../../shared/types'

const EMPTY: CVProfile = { name: '', phone: '', location: '', nationality: '', latestJobTitle: '' }
const REQUIRED: (keyof CVProfile)[] = ['name', 'phone', 'latestJobTitle']

export default function CVScreen() {
  const [profile, setProfile] = useState<CVProfile>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof CVProfile, string>>>({})
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    api.cv.load().then((p) => p && setProfile(p))
  }, [])

  const set = (key: keyof CVProfile) => (value: string) => {
    setProfile((p) => ({ ...p, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    setSaved(false)
  }

  const save = async () => {
    const missing = Object.fromEntries(REQUIRED.filter((k) => !profile[k].trim()).map((k) => [k, 'Required']))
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
          <TextField label="Location" value={profile.location} onChange={set('location')} />
          <TextField label="Nationality" value={profile.nationality} onChange={set('nationality')} />
        </div>
        <TextField label="Latest job title" required value={profile.latestJobTitle} onChange={set('latestJobTitle')} error={errors.latestJobTitle} />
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
