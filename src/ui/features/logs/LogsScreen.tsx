// Logs screen: chronological, live-updating list of everything the workflow does.
import { useEffect, useRef } from 'react'
import ScreenHeader from '../../components/ScreenHeader'
import LogItem from './LogItem'
import { useLogs } from '../../hooks/useApi'

export default function LogsScreen() {
  const logs = useLogs()
  const bottom = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs.length])

  return (
    <div className="mx-auto max-w-4xl p-8">
      <ScreenHeader title="Logs" subtitle="Step-by-step history of searches, matches and applications." right={<span className="text-sm text-muted">{logs.length} entries</span>} />
      <ol className="flex flex-col gap-2">
        {logs.map((l) => (
          <LogItem key={l.id} entry={l} />
        ))}
      </ol>
      <div ref={bottom} />
    </div>
  )
}
