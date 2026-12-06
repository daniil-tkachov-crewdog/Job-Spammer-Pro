// Root UI layout: active screen on top, bottom navigation bar below.
// All screens stay mounted (just hidden) so form data and the browser page survive tab switches.
// Hidden screens use visibility (not display:none) so the Browser tab's webview keeps working in the background.
import { useEffect, useState } from 'react'
import BottomNav, { type ScreenId } from './components/BottomNav'
import DashboardScreen from './features/dashboard/DashboardScreen'
import LogsScreen from './features/logs/LogsScreen'
import BrowserScreen from './features/browser/BrowserScreen'
import CVScreen from './features/cv/CVScreen'
import DatabaseScreen from './features/database/DatabaseScreen'
import AccountScreen from './features/account/AccountScreen'
import SettingsScreen from './features/settings/SettingsScreen'
import LoadingScreen from './features/loading/LoadingScreen'

const LOADING_MS = 2000

const SCREENS: Record<ScreenId, () => React.JSX.Element> = {
  dashboard: DashboardScreen,
  logs: LogsScreen,
  browser: BrowserScreen,
  cv: CVScreen,
  database: DatabaseScreen,
  account: AccountScreen,
  settings: SettingsScreen
}

export default function App() {
  const [active, setActive] = useState<ScreenId>('dashboard')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = setTimeout(() => setLoading(false), LOADING_MS)
    return () => clearTimeout(t)
  }, [])

  if (loading) return <LoadingScreen />

  return (
    <div className="flex h-full flex-col">
      <main className="relative min-h-0 flex-1">
        {(Object.keys(SCREENS) as ScreenId[]).map((id) => {
          const Screen = SCREENS[id]
          return (
            <section key={id} className={`absolute inset-0 overflow-auto ${id === active ? '' : 'invisible pointer-events-none'}`}>
              <Screen />
            </section>
          )
        })}
      </main>
      <BottomNav active={active} onChange={setActive} />
    </div>
  )
}
