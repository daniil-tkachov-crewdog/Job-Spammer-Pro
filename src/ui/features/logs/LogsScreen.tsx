// Logs screen: live-updating list of everything the app does, newest first.
// Jumps to the newest entry (top) when a log arrives, unless the user has scrolled down to read older ones.
import { useEffect, useMemo, useRef } from 'react'
import ScreenHeader from '../../components/ScreenHeader'
import LogItem from './LogItem'
import { useLogs } from '../../hooks/useApi'

const TOP_THRESHOLD_PX = 40

export default function LogsScreen() {
  const logs = useLogs()
  const newestFirst = useMemo(() => [...logs].reverse(), [logs])
  const root = useRef<HTMLDivElement>(null)
  const atTop = useRef(true)

  // The scrolling element is the screen's <section> wrapper in App.
  useEffect(() => {
    const scroller = root.current?.closest('section')
    if (!scroller) return
    const onScroll = () => (atTop.current = scroller.scrollTop <= TOP_THRESHOLD_PX)
    scroller.addEventListener('scroll', onScroll)
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (atTop.current) root.current?.closest('section')?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [logs.length])

  return (
    <div ref={root} className="mx-auto max-w-4xl p-8">
      <ScreenHeader title="Logs" subtitle="Step-by-step history of searches, matches and applications." right={<span className="text-sm text-muted">{logs.length} entries</span>} />
      <ol className="flex flex-col gap-2">
        {newestFirst.map((l) => (
          <LogItem key={l.id} entry={l} />
        ))}
      </ol>
    </div>
  )
}
