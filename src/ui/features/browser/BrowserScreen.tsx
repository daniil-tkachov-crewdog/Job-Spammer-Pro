// Browser screen: embedded Chromium (<webview>) where the app works (driven by core) and the user does required actions.
import { useEffect, useRef, useState } from 'react'
import AddressBar from './AddressBar'
import ActionRequiredBanner from './ActionRequiredBanner'
import { api } from '../../hooks/useApi'

const HOME = 'https://www.google.com'

// Minimal typing for the Electron webview element methods we use.
type WebviewEl = HTMLElement & {
  loadURL(url: string): Promise<void>
  goBack(): void
  goForward(): void
  reload(): void
}

export default function BrowserScreen() {
  const ref = useRef<WebviewEl>(null)
  const [url, setUrl] = useState(HOME)
  const [loading, setLoading] = useState(false)
  const [actionRequired, setActionRequired] = useState<string | null>(null)

  useEffect(() => api.browser.onActionRequired(setActionRequired), [])

  useEffect(() => {
    const wv = ref.current
    if (!wv) return
    const onNav = (e: Event) => setUrl((e as Event & { url: string }).url)
    const onStart = () => setLoading(true)
    const onStop = () => setLoading(false)
    wv.addEventListener('did-navigate', onNav)
    wv.addEventListener('did-navigate-in-page', onNav)
    wv.addEventListener('did-start-loading', onStart)
    wv.addEventListener('did-stop-loading', onStop)
    return () => {
      wv.removeEventListener('did-navigate', onNav)
      wv.removeEventListener('did-navigate-in-page', onNav)
      wv.removeEventListener('did-start-loading', onStart)
      wv.removeEventListener('did-stop-loading', onStop)
    }
  }, [])

  return (
    <div className="flex h-full flex-col">
      <AddressBar
        url={url}
        loading={loading}
        onNavigate={(u) => ref.current?.loadURL(u)}
        onBack={() => ref.current?.goBack()}
        onForward={() => ref.current?.goForward()}
        onReload={() => ref.current?.reload()}
        onHome={() => ref.current?.loadURL(HOME)}
      />
      {actionRequired && <ActionRequiredBanner message={actionRequired} />}
      <webview ref={ref} src={HOME} partition="persist:jobspammer" className="min-h-0 flex-1 bg-white" />
    </div>
  )
}
