// Saves and loads the user's personal information (Account → Personal Information) to local storage.
// Used by AI to answer diversity / personal questions in application forms.
import type { PersonalInfo } from '../../shared/types'
import { localStore } from '../storage/localStore'

const KEY = 'personal-info'

export const personalInfoStore = {
  load: (): Promise<Partial<PersonalInfo> | null> => localStore.read<Partial<PersonalInfo>>(KEY),
  save: (info: PersonalInfo): Promise<void> => localStore.write(KEY, info)
}
