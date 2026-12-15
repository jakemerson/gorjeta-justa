export const TEAM_LIMIT = 30
export const HISTORY_LIMIT = 40
export const RETENTION_WARN = 33

export interface MemberCalcInput {
  id: number
  name: string
  role: string
  points: number
  hours: number
}

export interface MemberShare extends MemberCalcInput {
  weight: number
  /** Fração do líquido (0 a 1). */
  sharePercent: number
  shareCents: number
}

export interface ClosingCalc {
  totalCents: number
  retentionPercent: number
  retentionCents: number
  distributableCents: number
  totalWeight: number
  members: MemberShare[]
  valid: boolean
}

/** Lê um número decimal não negativo em pt-BR ou com ponto. Inválido vira 0. */
export function parseDecimal(value: string): number {
  const clean = value.replace(/R\$/gi, '').replace(/\s/g, '')
  if (!clean) return 0
  const normalized = clean.includes(',')
    ? clean.replace(/\./g, '').replace(',', '.')
    : clean
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0
  const parsed = Number(normalized)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** Converte reais em centavos inteiros, arredondando a terceira casa para cima. */
export function parseCents(value: string): number {
  const clean = value.replace(/R\$/gi, '').replace(/\s/g, '')
  if (!clean) return 0
  const normalized = clean.includes(',')
    ? clean.replace(/\./g, '').replace(',', '.')
    : clean
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 0
  const [whole, fraction = ''] = normalized.split('.')
  const padded = `${fraction}000`
  let cents = Number(whole) * 100 + Number(padded.slice(0, 2))
  if (Number(padded[2]) >= 5) cents += 1
  return Number.isSafeInteger(cents) && cents > 0 ? cents : 0
}

export function retentionCentsFor(totalCents: number, retentionPercent: number): number {
  const total = Math.max(0, Math.trunc(totalCents))
  const pct = Math.min(100, Math.max(0, Number.isFinite(retentionPercent) ? retentionPercent : 0))
  return Math.round((total * pct) / 100)
}

function floorCents(exact: number): number {
  return Math.floor(exact + 1e-9)
}

export function calcClosing(
  members: readonly MemberCalcInput[],
  totalTipsCents: number,
  retentionPercent: number,
): ClosingCalc {
  const totalCents = Math.max(0, Math.trunc(Number.isFinite(totalTipsCents) ? totalTipsCents : 0))
  const pct = Math.min(100, Math.max(0, Number.isFinite(retentionPercent) ? retentionPercent : 0))
  const retained = retentionCentsFor(totalCents, pct)
  const distributableCents = totalCents - retained

  const base = members.map((member) => {
    const points = Number.isFinite(member.points) && member.points > 0 ? member.points : 0
    const hours = Number.isFinite(member.hours) && member.hours > 0 ? member.hours : 0
    return { ...member, points, hours, weight: points * hours }
  })
  const totalWeight = base.reduce((sum, member) => sum + member.weight, 0)

  const shares = base.map((member) => ({
    ...member,
    sharePercent: totalWeight > 0 ? member.weight / totalWeight : 0,
    shareCents: 0,
  }))

  if (totalWeight > 0 && distributableCents > 0) {
    const remainders: { index: number; rest: number }[] = []
    let allocated = 0
    shares.forEach((member, index) => {
      const exact = (distributableCents * member.weight) / totalWeight
      const floored = floorCents(exact)
      member.shareCents = floored
      allocated += floored
      remainders.push({ index, rest: exact - floored })
    })
    let leftover = distributableCents - allocated
    remainders.sort((a, b) => b.rest - a.rest || a.index - b.index)
    let cursor = 0
    while (leftover > 0 && remainders.length > 0) {
      shares[remainders[cursor % remainders.length].index].shareCents += 1
      leftover -= 1
      cursor += 1
    }
  }

  return {
    totalCents,
    retentionPercent: pct,
    retentionCents: retained,
    distributableCents,
    totalWeight,
    members: shares,
    valid: distributableCents > 0 && totalWeight > 0,
  }
}

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const decimal1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const decimal2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })

export function formatBRL(cents: number): string {
  return brl.format((Number.isFinite(cents) ? cents : 0) / 100).replace(/\u00a0/g, ' ')
}

/** Recebe fração de 0 a 1 e devolve percentual formatado em pt-BR. */
export function formatShare(fraction: number, digits: 0 | 1 = 1): string {
  const value = Math.max(0, Number.isFinite(fraction) ? fraction : 0) * 100
  const text = digits === 1 ? decimal1.format(value) : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 }).format(value)
  return `${text}%`
}

export function formatNumber(value: number): string {
  return decimal2.format(Number.isFinite(value) && value > 0 ? value : 0)
}

export function formatDateBR(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso)
  if (!match) return '—'
  return `${match[3]}/${match[2]}/${match[1]}`
}

export interface SummaryInput {
  place: string
  period: string
  dateIso: string
  totalCents: number
  retentionPercent: number
  retentionCents: number
  distributableCents: number
  members: { name: string; role: string; shareCents: number }[]
}

export function buildSummary(input: SummaryInput): string {
  const lines: string[] = []
  const place = input.place.trim()
  lines.push(place ? `*${place}*` : '*Gorjeta Justa*')
  lines.push(`Fechamento: ${input.period.trim() || formatDateBR(input.dateIso)}`)
  lines.push('')
  lines.push(`Gorjeta recebida: ${formatBRL(input.totalCents)}`)
  lines.push(`Retenção para encargos (${formatNumber(input.retentionPercent)}%): ${formatBRL(input.retentionCents)}`)
  lines.push(`Líquido a dividir: ${formatBRL(input.distributableCents)}`)
  lines.push('')
  if (input.members.length === 0) {
    lines.push('Ninguém na equipe.')
  } else {
    for (const member of input.members) {
      const name = member.name.trim() || 'Sem nome'
      const role = member.role.trim() ? ` (${member.role.trim()})` : ''
      lines.push(`• ${name}${role}: ${formatBRL(member.shareCents)}`)
    }
  }
  lines.push('')
  lines.push('Rateio por pontos × horas trabalhadas. Feito com Gorjeta Justa.')
  return lines.join('\n')
}
