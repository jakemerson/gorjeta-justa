import { describe, expect, it } from 'vitest'
import { createDraft, ROLE_PRESETS, sanitizeDraft, sanitizeHistory } from './draft'

describe('sanitizeDraft', () => {
  it('devolve rascunho padrão para lixo', () => {
    const draft = sanitizeDraft({ members: 'x', retentionPercent: 42 })
    expect(draft.members).toEqual([])
    expect(draft.retentionPercent).toBe('20')
    expect(sanitizeDraft(null)).toEqual(createDraft())
  })

  it('limita a equipe a 30 pessoas e reindexa', () => {
    const members = Array.from({ length: 40 }, (_, index) => ({ name: `Pessoa ${index}`, points: '10', hours: '8' }))
    const draft = sanitizeDraft({ members })
    expect(draft.members).toHaveLength(30)
    expect(draft.members.map((m) => m.id)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1))
    expect(draft.members[0].name).toBe('Pessoa 0')
  })

  it('preenche campos ausentes com padrões seguros', () => {
    const draft = sanitizeDraft({ members: [{}], place: 123, period: 'x'.repeat(200) })
    expect(draft.members[0]).toEqual({ id: 1, name: '', role: '', points: '10', hours: '8' })
    expect(draft.place).toBe('')
    expect(draft.period).toHaveLength(80)
  })
})

describe('sanitizeHistory', () => {
  it('ignora lixo e preserva registros válidos', () => {
    const history = sanitizeHistory([
      null,
      'x',
      {
        id: 'abc',
        savedAt: '2026-12-15T10:00:00.000Z',
        place: 'Bar do Zé',
        period: 'Semana',
        totalCents: 10000,
        retentionPercent: 20,
        retentionCents: 2000,
        distributableCents: 8000,
        totalWeight: 160,
        members: [{ name: 'Ana', role: 'Garçom', points: 10, hours: 8, sharePercent: 0.5, shareCents: 4000 }],
      },
    ])
    expect(history).toHaveLength(1)
    expect(history[0].members[0].shareCents).toBe(4000)
    expect(history[0].place).toBe('Bar do Zé')
  })

  it('limita a 40 registros e garante ids únicos', () => {
    const raw = Array.from({ length: 50 }, () => ({
      id: 'mesmo-id',
      savedAt: '2026-12-15T10:00:00.000Z',
      totalCents: 100,
      retentionCents: 0,
      distributableCents: 100,
      members: [],
    }))
    const history = sanitizeHistory(raw)
    expect(history).toHaveLength(40)
    expect(new Set(history.map((entry) => entry.id)).size).toBe(40)
  })

  it('calcula o líquido ausente a partir do total e da retenção', () => {
    const [entry] = sanitizeHistory([{ totalCents: 5000, retentionCents: 1000, retentionPercent: 20 }])
    expect(entry.distributableCents).toBe(4000)
    expect(entry.members).toEqual([])
    expect(entry.savedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/)
  })

  it('devolve lista vazia para entrada que não é lista', () => {
    expect(sanitizeHistory({})).toEqual([])
    expect(sanitizeHistory('nada')).toEqual([])
  })
})

describe('presets de função', () => {
  it('traz funções com pontos padrão', () => {
    expect(ROLE_PRESETS.map((preset) => preset.role)).toEqual(['Garçom', 'Bar', 'Cozinha', 'Caixa', 'Apoio'])
    expect(ROLE_PRESETS.every((preset) => Number(preset.points) > 0)).toBe(true)
  })
})
