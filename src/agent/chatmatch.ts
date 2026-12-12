// Typo-tolerant task matching for model-supplied ChatActions (title/slot).

import { TaskRow } from '../core/index.js'
import { normalizeSlot } from '../core/index.js'

export type ChatAction = {
  action: 'create' | 'update' | 'move' | 'delete' | 'none'
  day?: string | null
  time_slot?: string | null
  from_slot?: string | null
  title?: string | null
  status?: string | null
  notes?: string | null
}

export function titleMatch(task: TaskRow, title: string): boolean {
  const q = title.trim().toLowerCase()
  if (!q) return false
  const t = task.title.trim().toLowerCase()
  return t.includes(q) || q.includes(t)
}

export function findTask(rows: TaskRow[], a: ChatAction): TaskRow | null {
  // from_slot is model-supplied and sometimes hallucinated — only trust it when
  // it agrees with the stated title (or there is no title to cross-check).
  const fs = a.from_slot ? normalizeSlot(a.from_slot) : null
  if (fs) {
    const hit = rows.find((r) => r.time_slot === fs)
    if (hit && (!a.title || titleMatch(hit, a.title))) return hit
  }
  if (a.time_slot && rows.some((r) => r.time_slot === normalizeSlot(a.time_slot))) {
    return rows.find((r) => r.time_slot === normalizeSlot(a.time_slot))!
  }
  if (a.title) {
    const hit = rows.find((r) => titleMatch(r, a.title!))
    if (hit) return hit
  }
  return null
}
