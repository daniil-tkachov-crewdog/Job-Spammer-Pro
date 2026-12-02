// Fake log entries shown in the Logs screen until the real workflow exists. Delete when no longer needed.
import type { LogEntry } from '../../shared/types'

const t0 = Date.now() - 10 * 60_000
const at = (min: number) => t0 + min * 60_000

export const MOCK_LOGS: LogEntry[] = [
  { id: 'm1', timestamp: at(0), type: 'system', message: 'Workflow started (demo data)' },
  { id: 'm2', timestamp: at(1), type: 'search', message: 'Google search: "Frontend Developer" jobs London hybrid' },
  { id: 'm3', timestamp: at(2), type: 'link', message: 'Found 12 links, using 4', details: 'careers.example.com/jobs/1234' },
  { id: 'm4', timestamp: at(3), type: 'data', message: 'Extracted job: Frontend Developer @ Example Ltd', details: 'Hybrid · Junior · £40k' },
  { id: 'm5', timestamp: at(4), type: 'ai-match', message: 'Good match (87%)', details: 'Title, location and seniority match. Requires React — listed in profile.' },
  { id: 'm6', timestamp: at(5), type: 'action-required', message: 'Login required on careers.example.com', details: 'Workflow paused — open Browser tab to continue.' },
  { id: 'm7', timestamp: at(7), type: 'cv', message: 'Applied with CV: CV_Example_Ltd_Frontend.pdf' }
]
