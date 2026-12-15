import { HISTORY_LIMIT, TEAM_LIMIT } from './engine'

export interface MemberDraft {
  id: number
  name: string
  role: string
  points: string
  hours: string
}

export interface Draft {
  place: string
  period: string
  totalTips: string
  retentionPercent: string
  members: MemberDraft[]
}

export interface HistoryMember {
  name: string
  role: string
  points: number
  hours: number
  sharePercent: number
  shareCents: number
}

export interface HistoryEntry {
  id: string
  savedAt: string
  place: string
  period: string
  totalCents: number
  retentionPercent: number
  retentionCents: number
  distributableCents: number
  totalWeight: number
  members: HistoryMember[]
}

export interface RolePreset {
  role: string
  points: string
}

export const ROLE_PRESETS: readonly RolePreset[] = [
  { role: 'Garçom', points: '10' },
  { role: 'Bar', points: '8' },
  { role: 'Cozinha', points: '7' },
  { role: 'Caixa', points: '6' },
  { role: 'Apoio', points: '5' },
]

export const RETENTION_PRESETS: readonly string[] = ['0', '20', '33']

export const KEYS = {
  draft: 'gorjeta-justa:rascunho:1',
  history: 'gorjeta-justa:historico:1',
  theme: 'gorjeta-justa:tema',
} as const

export function todayISO(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

export function nowISO(): string {
  return new Date().toISOString()
}

export function createDraft(): Draft {
  return { place: '', period: '', totalTips: '', retentionPercent: '20', members: [] }
}

function text(value: unknown, fallback = '', max = 80): string {
  return typeof value === 'string' ? value.slice(0, max) : fallback
}

function nonNegative(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

function whole(value: unknown): number {
  return Math.trunc(nonNegative(value))
}

function fraction(value: unknown): number {
  return Math.min(1, nonNegative(value))
}

function sanitizeMember(raw: unknown, index: number): MemberDraft {
  if (typeof raw !== 'object' || raw === null) {
    return { id: index + 1, name: '', role: '', points: '10', hours: '8' }
  }
  const source = raw as Record<string, unknown>
  return {
    id: index + 1,
    name: text(source.name, '', 60),
    role: text(source.role, '', 24),
    points: text(source.points, '10', 8),
    hours: text(source.hours, '8', 8),
  }
}

export function sanitizeDraft(raw: unknown): Draft {
  const base = createDraft()
  if (typeof raw !== 'object' || raw === null) return base
  const source = raw as Record<string, unknown>
  const members = Array.isArray(source.members)
    ? source.members.slice(0, TEAM_LIMIT).map(sanitizeMember)
    : []
  return {
    place: text(source.place, '', 60),
    period: text(source.period, '', 80),
    totalTips: text(source.totalTips, '', 16),
    retentionPercent: text(source.retentionPercent, base.retentionPercent, 6),
    members,
  }
}

function sanitizeHistoryMember(raw: unknown): HistoryMember | null {
  if (typeof raw !== 'object' || raw === null) return null
  const source = raw as Record<string, unknown>
  return {
    name: text(source.name, '', 60),
    role: text(source.role, '', 24),
    points: nonNegative(source.points),
    hours: nonNegative(source.hours),
    sharePercent: fraction(source.sharePercent),
    shareCents: whole(source.shareCents),
  }
}

function sanitizeHistoryEntry(raw: unknown, index: number): HistoryEntry | null {
  if (typeof raw !== 'object' || raw === null) return null
  const source = raw as Record<string, unknown>
  const totalCents = whole(source.totalCents)
  const retentionCents = whole(source.retentionCents)
  const distributableCents = typeof source.distributableCents === 'number'
    ? whole(source.distributableCents)
    : Math.max(0, totalCents - retentionCents)
  const retentionPercent = Math.min(100, nonNegative(source.retentionPercent))
  const members = Array.isArray(source.members)
    ? source.members.slice(0, TEAM_LIMIT)
      .map(sanitizeHistoryMember)
      .filter((member): member is HistoryMember => member !== null)
    : []
  const savedAt = typeof source.savedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(source.savedAt)
    ? source.savedAt
    : nowISO()
  const rawId = text(source.id, '', 80)
  return {
    id: rawId || `fechamento-${index + 1}-${savedAt}`,
    savedAt,
    place: text(source.place, '', 60),
    period: text(source.period, '', 80),
    totalCents,
    retentionPercent,
    retentionCents,
    distributableCents,
    totalWeight: nonNegative(source.totalWeight),
    members,
  }
}

export function sanitizeHistory(raw: unknown): HistoryEntry[] {
  if (!Array.isArray(raw)) return []
  const entries: HistoryEntry[] = []
  raw.slice(0, HISTORY_LIMIT).forEach((item, index) => {
    const entry = sanitizeHistoryEntry(item, index)
    if (entry) entries.push(entry)
  })
  const seen = new Set<string>()
  return entries.map((entry, index) => {
    let id = entry.id
    while (seen.has(id)) id = `${entry.id}-${index + 1}`
    seen.add(id)
    return { ...entry, id }
  })
}

export function readDraft(): Draft {
  try {
    const stored = localStorage.getItem(KEYS.draft)
    return stored ? sanitizeDraft(JSON.parse(stored)) : createDraft()
  } catch {
    return createDraft()
  }
}

export function saveDraft(draft: Draft): boolean {
  try {
    localStorage.setItem(KEYS.draft, JSON.stringify(draft))
    return true
  } catch {
    return false
  }
}

export function readHistory(): HistoryEntry[] {
  try {
    const stored = localStorage.getItem(KEYS.history)
    return stored ? sanitizeHistory(JSON.parse(stored)) : []
  } catch {
    return []
  }
}

export function saveHistory(history: HistoryEntry[]): boolean {
  try {
    localStorage.setItem(KEYS.history, JSON.stringify(history.slice(0, HISTORY_LIMIT)))
    return true
  } catch {
    return false
  }
}

export function readTheme(): 'light' | 'dark' | null {
  try {
    const stored = localStorage.getItem(KEYS.theme)
    return stored === 'light' || stored === 'dark' ? stored : null
  } catch {
    return null
  }
}

export function saveTheme(theme: 'light' | 'dark'): void {
  try {
    localStorage.setItem(KEYS.theme, theme)
  } catch {
    // Tema permanece apenas nesta sessão quando o armazenamento está bloqueado.
  }
}

export function newHistoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `h-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
