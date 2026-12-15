import { describe, expect, it } from 'vitest'
import {
  buildSummary, calcClosing, formatBRL, formatDateBR, formatNumber, formatShare,
  parseCents, parseDecimal, retentionCentsFor, type MemberCalcInput,
} from './engine'

function member(id: number, points: number, hours: number, name = `Pessoa ${id}`): MemberCalcInput {
  return { id, name, role: 'Garçom', points, hours }
}

describe('parseDecimal', () => {
  it('aceita vírgula, ponto e milhar', () => {
    expect(parseDecimal('8,5')).toBe(8.5)
    expect(parseDecimal('8.5')).toBe(8.5)
    expect(parseDecimal('1.234,5')).toBe(1234.5)
  })

  it('trata vazio, negativo e lixo como zero', () => {
    expect(parseDecimal('')).toBe(0)
    expect(parseDecimal('-3')).toBe(0)
    expect(parseDecimal('abc')).toBe(0)
  })
})

describe('parseCents', () => {
  it('converte reais em centavos', () => {
    expect(parseCents('1.234,56')).toBe(123456)
    expect(parseCents('R$ 10')).toBe(1000)
    expect(parseCents('0,5')).toBe(50)
    expect(parseCents('1234.56')).toBe(123456)
  })

  it('arredonda a terceira casa para cima', () => {
    expect(parseCents('10,005')).toBe(1001)
    expect(parseCents('10,004')).toBe(1000)
  })

  it('rejeita vazio, negativo e texto', () => {
    expect(parseCents('')).toBe(0)
    expect(parseCents('-5')).toBe(0)
    expect(parseCents('banana')).toBe(0)
  })
})

describe('retentionCentsFor', () => {
  it('aplica 20% e 33%', () => {
    expect(retentionCentsFor(10000, 20)).toBe(2000)
    expect(retentionCentsFor(10000, 33)).toBe(3300)
    expect(retentionCentsFor(0, 20)).toBe(0)
  })

  it('arredonda para o centavo mais próximo', () => {
    expect(retentionCentsFor(999, 33)).toBe(330)
    expect(retentionCentsFor(1, 50)).toBe(1)
  })

  it('limita percentual entre 0 e 100', () => {
    expect(retentionCentsFor(10000, 100)).toBe(10000)
    expect(retentionCentsFor(10000, 150)).toBe(10000)
    expect(retentionCentsFor(10000, -10)).toBe(0)
  })
})

describe('calcClosing', () => {
  it('divide igualmente e distribui o centavo restante', () => {
    const result = calcClosing([member(1, 10, 8), member(2, 10, 8), member(3, 10, 8)], 10000, 0)
    expect(result.members.map((m) => m.shareCents)).toEqual([3334, 3333, 3333])
    expect(result.members.reduce((sum, m) => sum + m.shareCents, 0)).toBe(10000)
    expect(result.valid).toBe(true)
  })

  it('pondera por pontos × horas', () => {
    const result = calcClosing(
      [
        { id: 1, name: 'Ana', role: 'Garçom', points: 10, hours: 8 },
        { id: 2, name: 'Beto', role: 'Cozinha', points: 7, hours: 8 },
        { id: 3, name: 'Caio', role: 'Caixa', points: 6, hours: 4 },
      ],
      16000,
      0,
    )
    expect(result.totalWeight).toBe(160)
    expect(result.members.map((m) => m.shareCents)).toEqual([8000, 5600, 2400])
    expect(result.members[0].sharePercent).toBeCloseTo(0.5, 6)
  })

  it('retém antes de dividir', () => {
    const result = calcClosing([member(1, 10, 8), member(2, 10, 8)], 10000, 20)
    expect(result.retentionCents).toBe(2000)
    expect(result.distributableCents).toBe(8000)
    expect(result.members.map((m) => m.shareCents)).toEqual([4000, 4000])
  })

  it('ignora quem tem peso zero', () => {
    const result = calcClosing([member(1, 10, 8), member(2, 10, 0), member(3, 0, 8)], 9000, 0)
    expect(result.members.map((m) => m.shareCents)).toEqual([9000, 0, 0])
    expect(result.members[1].sharePercent).toBe(0)
  })

  it('não é válido sem pesos ou sem líquido', () => {
    expect(calcClosing([member(1, 0, 0)], 10000, 0).valid).toBe(false)
    expect(calcClosing([member(1, 10, 8)], 0, 0).valid).toBe(false)
    expect(calcClosing([member(1, 10, 8)], 10000, 100).valid).toBe(false)
    expect(calcClosing([], 10000, 0).valid).toBe(false)
  })

  it('distribui vários centavos restantes', () => {
    const members = Array.from({ length: 7 }, (_, index) => member(index + 1, 10, 8))
    const result = calcClosing(members, 10000, 0)
    const shares = result.members.map((m) => m.shareCents)
    expect(shares.filter((value) => value === 1429)).toHaveLength(4)
    expect(shares.filter((value) => value === 1428)).toHaveLength(3)
    expect(shares.reduce((sum, value) => sum + value, 0)).toBe(10000)
  })

  it('mantém a soma exata em vários cenários', () => {
    for (let total = 1; total <= 12000; total += 137) {
      for (const retention of [0, 7.5, 20, 33, 50]) {
        const members = [
          member(1, 10, 7.5),
          member(2, 8, 6),
          member(3, 7, 8.25),
          member(4, 6, 4),
          member(5, 5, 3.5),
        ]
        const result = calcClosing(members, total, retention)
        const sum = result.members.reduce((acc, item) => acc + item.shareCents, 0)
        expect(sum).toBe(result.distributableCents)
        expect(result.distributableCents).toBe(result.totalCents - result.retentionCents)
      }
    }
  })
})

describe('formatação', () => {
  it('formata reais, percentual, número e data', () => {
    expect(formatBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
    expect(formatShare(1 / 3)).toBe('33,3%')
    expect(formatShare(0.5, 0)).toBe('50%')
    expect(formatNumber(20)).toBe('20')
    expect(formatDateBR('2026-12-15T10:00:00.000Z')).toBe('15/12/2026')
    expect(formatDateBR('inválida')).toBe('—')
  })
})

describe('buildSummary', () => {
  it('monta o texto para WhatsApp', () => {
    const text = buildSummary({
      place: 'Bar do Zé',
      period: 'Semana 08 a 14/12',
      dateIso: '2026-12-15T10:00:00.000Z',
      totalCents: 10000,
      retentionPercent: 20,
      retentionCents: 2000,
      distributableCents: 8000,
      members: [
        { name: 'Ana', role: 'Garçom', shareCents: 4000 },
        { name: 'Beto', role: 'Cozinha', shareCents: 4000 },
      ],
    })
    expect(text).toContain('*Bar do Zé*')
    expect(text).toContain('Fechamento: Semana 08 a 14/12')
    expect(text).toContain('Retenção para encargos (20%): R$ 20,00')
    expect(text).toContain('Líquido a dividir: R$ 80,00')
    expect(text).toContain('• Ana (Garçom): R$ 40,00')
    expect(text).toContain('• Beto (Cozinha): R$ 40,00')
  })

  it('usa título e nome padrão quando faltam dados', () => {
    const text = buildSummary({
      place: '',
      period: '',
      dateIso: '2026-12-15T10:00:00.000Z',
      totalCents: 500,
      retentionPercent: 0,
      retentionCents: 0,
      distributableCents: 500,
      members: [{ name: '', role: '', shareCents: 500 }],
    })
    expect(text).toContain('*Gorjeta Justa*')
    expect(text).toContain('Fechamento: 15/12/2026')
    expect(text).toContain('• Sem nome: R$ 5,00')
    expect(text).not.toContain('Ninguém na equipe.')
  })
})
