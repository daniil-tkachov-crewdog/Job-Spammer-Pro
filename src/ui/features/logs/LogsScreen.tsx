// Logs screen: live-updating list of everything the app does, newest first.
// Jumps to the newest entry (top) when a log arrives, unless the user has scrolled down to read older ones.
// A "back to top" button appears at the bottom right once the user has scrolled down.
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import ScreenHeader from '../../components/ScreenHeader'
import LogItem from './LogItem'
import { useLogs } from '../../hooks/useApi'

const TOP_THRESHOLD_PX = 40
/** Scroll distance after which the "back to top" button shows. */
const SHOW_TOP_BUTTON_PX = 400

export default function LogsScreen() {
  const { logs, hasMore, loadingMore, loadMore } = useLogs()
  const newestFirst = useMemo(() => [...logs].reverse(), [logs])
  const root = useRef<HTMLDivElement>(null)
  const atTop = useRef(true)
  const [showTop, setShowTop] = useState(false)

  // The scrolling element is the screen's <section> wrapper in App.
  useEffect(() => {
    const scroller = root.current?.closest('section')
    if (!scroller) return
    const onScroll = () => {
      atTop.current = scroller.scrollTop <= TOP_THRESHOLD_PX
      setShowTop(scroller.scrollTop > SHOW_TOP_BUTTON_PX)
    }
    scroller.addEventListener('scroll', onScroll)
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (atTop.current) root.current?.closest('section')?.scrollTo({ top: 0, behavior: 'smooth' })
  }, [logs.length])

  return (
    <div ref={root} className="mx-auto max-w-4xl p-8">
      <ScreenHeader title="Logs" subtitle="Step-by-step history of searches, matches and applications." right={<span className="text-sm text-muted">{logs.length} entries loaded</span>} />
      <ol className="flex flex-col gap-2">
        {newestFirst.map((l) => (
          <LogItem key={l.id} entry={l} />
        ))}
      </ol>
      {hasMore && (
        <button
          type="button"
          onClick={loadMore}
          disabled={loadingMore}
          className="mt-4 flex h-11 w-full items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          {loadingMore ? 'Loading…' : 'Load older logs'}
        </button>
      )}
      {showTop && (
        <button
          type="button"
          title="Back to top"
          aria-label="Back to top"
          onClick={() => root.current?.closest('section')?.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-28 right-8 z-30 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface-2 text-text shadow-xl transition-colors hover:border-accent hover:text-accent"
        >
          <ArrowUp size={20} />
        </button>
      )}
    </div>
  )
}
