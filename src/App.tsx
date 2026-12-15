import { useEffect, useId, useMemo, useRef, useState } from 'react'
import {
  Check, Clock, Coins, Copy, History as HistoryIcon, Info, Moon, Plus, Printer,
  RotateCcw, Save, Sparkles, Store, Sun, Trash2, UserPlus, Users,
} from 'lucide-react'
import {
  HISTORY_LIMIT, TEAM_LIMIT, buildSummary, calcClosing, formatBRL, formatDateBR,
  formatNumber, formatShare, parseCents, parseDecimal,
} from './engine'
import {
  RETENTION_PRESETS, ROLE_PRESETS, createDraft, newHistoryId, nowISO, readDraft,
  readHistory, readTheme, saveDraft, saveHistory, saveTheme, todayISO,
  type Draft, type HistoryEntry, type MemberDraft, type RolePreset,
} from './draft'

type CopyTarget = 'current' | `history:${string}` | null

interface FieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  prefix?: string
  suffix?: string
  placeholder?: string
  inputMode?: 'text' | 'decimal'
  hint?: string
  maxLength?: number
}

function Field({ label, value, onChange, prefix, suffix, placeholder, inputMode = 'decimal', hint, maxLength }: FieldProps) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-shell">
        {prefix && <span className="affix" aria-hidden="true">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          maxLength={maxLength}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
        {suffix && <span className="affix suffix" aria-hidden="true">{suffix}</span>}
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  )
}

function initialTheme(): 'light' | 'dark' {
  const stored = readTheme()
  if (stored) return stored
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function numberToInput(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return String(rounded).replace('.', ',')
}

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',')
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Prossegue para o fallback quando o clipboard moderno está bloqueado.
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.top = '0'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}

function signatureOf(parts: {
  place: string
  period: string
  totalCents: number
  retentionPercent: number
  members: { name: string; role: string; points: number; hours: number; shareCents: number }[]
}): string {
  return JSON.stringify([
    parts.place.trim(),
    parts.period.trim(),
    parts.totalCents,
    parts.retentionPercent,
    parts.members.map((member) => [
      member.name.trim(),
      member.role.trim(),
      member.points,
      member.hours,
      member.shareCents,
    ]),
  ])
}

function historySignature(entry: HistoryEntry): string {
  return signatureOf(entry)
}

function monogram(name: string): string {
  const clean = name.trim()
  if (!clean) return '?'
  const words = clean.split(/\s+/)
  return ((words[0]?.[0] ?? '') + (words.length > 1 ? words[words.length - 1][0] ?? '' : '')).toUpperCase()
}

export default function App() {
  const [draft, setDraft] = useState<Draft>(readDraft)
  const [history, setHistory] = useState<HistoryEntry[]>(readHistory)
  const [theme, setTheme] = useState<'light' | 'dark'>(initialTheme)
  const [storageBlocked, setStorageBlocked] = useState(false)
  const [copied, setCopied] = useState<CopyTarget>(null)
  const [formError, setFormError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const copyTimer = useRef<number | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    saveTheme(theme)
  }, [theme])

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    }
  }, [])

  const computed = useMemo(() => {
    const members = draft.members.map((member) => ({
      id: member.id,
      name: member.name,
      role: member.role,
      points: parseDecimal(member.points),
      hours: parseDecimal(member.hours),
    }))
    const totalCents = parseCents(draft.totalTips)
    const retentionPercent = Math.min(100, parseDecimal(draft.retentionPercent))
    return calcClosing(members, totalCents, retentionPercent)
  }, [draft])

  const rawRetention = parseDecimal(draft.retentionPercent)
  const currentSignature = useMemo(() => signatureOf({
    place: draft.place,
    period: draft.period,
    totalCents: computed.totalCents,
    retentionPercent: computed.retentionPercent,
    members: computed.members,
  }), [computed, draft.place, draft.period])
  const alreadySaved = computed.valid && history.some((entry) => historySignature(entry) === currentSignature)

  function commitDraft(next: Draft) {
    setDraft(next)
    setStorageBlocked(!saveDraft(next))
    setStatusMessage('')
    setFormError('')
    setCopied(null)
  }

  function commitHistory(next: HistoryEntry[]) {
    const limited = next.slice(0, HISTORY_LIMIT)
    setHistory(limited)
    setStorageBlocked(!saveHistory(limited))
  }

  function patchDraft(patch: Partial<Draft>) {
    commitDraft({ ...draft, ...patch })
  }

  function addPreset(preset: RolePreset) {
    if (draft.members.length >= TEAM_LIMIT) return
    const sameRole = draft.members.filter(
      (member) => member.role.trim().toLocaleLowerCase('pt-BR') === preset.role.toLocaleLowerCase('pt-BR'),
    ).length
    const nextId = Math.max(0, ...draft.members.map((member) => member.id)) + 1
    const member: MemberDraft = {
      id: nextId,
      name: `${preset.role} ${sameRole + 1}`,
      role: preset.role,
      points: preset.points,
      hours: '8',
    }
    commitDraft({ ...draft, members: [...draft.members, member] })
  }

  function addBlank() {
    if (draft.members.length >= TEAM_LIMIT) return
    const nextId = Math.max(0, ...draft.members.map((member) => member.id)) + 1
    commitDraft({
      ...draft,
      members: [...draft.members, { id: nextId, name: '', role: '', points: '10', hours: '8' }],
    })
  }

  function patchMember(id: number, patch: Partial<MemberDraft>) {
    commitDraft({
      ...draft,
      members: draft.members.map((member) => member.id === id ? { ...member, ...patch } : member),
    })
  }

  function removeMember(id: number) {
    commitDraft({ ...draft, members: draft.members.filter((member) => member.id !== id) })
  }

  function resetDraft() {
    if (window.confirm('Limpar o rascunho atual? O histórico de fechamentos não será apagado.')) {
      commitDraft(createDraft())
    }
  }

  function saveClosing() {
    if (!computed.valid) {
      setFormError('Informe a gorjeta recebida e as horas de pelo menos uma pessoa com pontos antes de salvar.')
      return
    }
    const entry: HistoryEntry = {
      id: newHistoryId(),
      savedAt: nowISO(),
      place: draft.place.trim(),
      period: draft.period.trim(),
      totalCents: computed.totalCents,
      retentionPercent: computed.retentionPercent,
      retentionCents: computed.retentionCents,
      distributableCents: computed.distributableCents,
      totalWeight: computed.totalWeight,
      members: computed.members.map((member) => ({
        name: member.name.trim(),
        role: member.role.trim(),
        points: member.points,
        hours: member.hours,
        sharePercent: member.sharePercent,
        shareCents: member.shareCents,
      })),
    }
    commitHistory([entry, ...history])
    setFormError('')
    setStatusMessage(history.length >= HISTORY_LIMIT
      ? 'Fechamento salvo. O mais antigo saiu do histórico (limite de 40).'
      : 'Fechamento salvo no histórico.')
  }

  function flashCopied(target: CopyTarget) {
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopied(null), 2000)
    setCopied(target)
  }

  async function copyCurrent() {
    if (!computed.valid) return
    const text = buildSummary({
      place: draft.place,
      period: draft.period,
      dateIso: todayISO(),
      totalCents: computed.totalCents,
      retentionPercent: computed.retentionPercent,
      retentionCents: computed.retentionCents,
      distributableCents: computed.distributableCents,
      members: computed.members.map((member) => ({
        name: member.name,
        role: member.role,
        shareCents: member.shareCents,
      })),
    })
    const ok = await copyToClipboard(text)
    if (ok) {
      flashCopied('current')
      setStatusMessage('Resumo copiado para a área de transferência.')
    } else {
      setFormError('Não foi possível copiar automaticamente. Selecione o texto na impressão como alternativa.')
    }
  }

  async function copyFromHistory(entry: HistoryEntry) {
    const text = buildSummary({
      place: entry.place,
      period: entry.period,
      dateIso: entry.savedAt,
      totalCents: entry.totalCents,
      retentionPercent: entry.retentionPercent,
      retentionCents: entry.retentionCents,
      distributableCents: entry.distributableCents,
      members: entry.members.map((member) => ({
        name: member.name,
        role: member.role,
        shareCents: member.shareCents,
      })),
    })
    const ok = await copyToClipboard(text)
    if (ok) {
      flashCopied(`history:${entry.id}`)
      setStatusMessage('Resumo do histórico copiado.')
    } else {
      setFormError('Não foi possível copiar o resumo do histórico neste navegador.')
    }
  }

  function reopenEntry(entry: HistoryEntry) {
    if (!window.confirm('Reabrir este fechamento no rascunho atual? O conteúdo do rascunho será substituído.')) return
    const next: Draft = {
      place: entry.place,
      period: entry.period,
      totalTips: centsToInput(entry.totalCents),
      retentionPercent: numberToInput(entry.retentionPercent),
      members: entry.members.map((member, index) => ({
        id: index + 1,
        name: member.name,
        role: member.role,
        points: numberToInput(member.points),
        hours: numberToInput(member.hours),
      })),
    }
    commitDraft(next)
    setStatusMessage('Fechamento reaberto no rascunho.')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function deleteEntry(id: string) {
    if (!window.confirm('Excluir este fechamento do histórico? Não dá para desfazer.')) return
    commitHistory(history.filter((entry) => entry.id !== id))
    setStatusMessage('Fechamento excluído do histórico.')
  }

  function printClosing() {
    if (!computed.valid) return
    window.print()
  }

  const retentionTooHigh = rawRetention > 33
  const retentionCapped = rawRetention > 100
  const zeroWeightCount = computed.members.filter((member) => member.weight <= 0).length
  const peopleLabel = `${draft.members.length} ${draft.members.length === 1 ? 'pessoa' : 'pessoas'}`

  return (
    <>
      <a className="skip-link" href="#conteudo">Ir para o fechamento</a>

      <header className="site-header no-print">
        <div className="shell header-inner">
          <a className="brand" href="#topo" aria-label="Gorjeta Justa, voltar ao início">
            <span className="brand-mark"><Coins aria-hidden="true" /></span>
            <span>Gorjeta Justa</span>
          </a>
          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
          </button>
        </div>
      </header>

      <main className="shell" id="conteudo" tabIndex={-1}>
        <section className="hero" id="topo">
          <div className="hero-copy">
            <p className="eyebrow"><Sparkles aria-hidden="true" /> Rateio de gorjeta sem planilha</p>
            <h1>Cada hora, cada função,<br /><span className="hero-accent">cada centavo no lugar.</span></h1>
            <p className="lede">
              Monte a equipe, informe a gorjeta do período e a retenção de encargos. O rateio por pontos e
              horas fecha no último centavo — e cada pessoa entende exatamente o que recebeu.
            </p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-ticket">
              <div className="art-head">
                <span>Líquido a dividir</span>
                <strong>R$ 800,00</strong>
              </div>
              <div className="art-row"><i className="art-dot d1" /><span>Garçom · 10 pts · 8 h</span><strong>50%</strong></div>
              <div className="art-row"><i className="art-dot d2" /><span>Cozinha · 7 pts · 8 h</span><strong>35%</strong></div>
              <div className="art-row"><i className="art-dot d3" /><span>Caixa · 6 pts · 4 h</span><strong>15%</strong></div>
              <div className="art-bar">
                <i className="s1" /><i className="s2" /><i className="s3" />
              </div>
              <p className="art-foot">A soma das partes é sempre igual ao líquido.</p>
            </div>
          </div>
        </section>

        <div className="workspace">
          <div className="form-column">
            {storageBlocked && (
              <p className="storage-warning no-print" role="status">
                O navegador bloqueou o salvamento automático. O fechamento continua nesta tela, mas será perdido ao recarregar.
              </p>
            )}

            <section className="card" aria-labelledby="equipe-title">
              <div className="card-head">
                <div>
                  <h2 id="equipe-title">Equipe</h2>
                  <p className="card-sub">Quem trabalha no período. Toque em uma função para adicionar com pontos e 8 h prontos.</p>
                </div>
                <span className="count-badge"><Users aria-hidden="true" /> {peopleLabel}</span>
              </div>

              <div className="presets" aria-label="Adicionar por função">
                {ROLE_PRESETS.map((preset) => (
                  <button
                    key={preset.role}
                    type="button"
                    className="chip"
                    disabled={draft.members.length >= TEAM_LIMIT}
                    onClick={() => addPreset(preset)}
                  >
                    <Plus aria-hidden="true" />
                    <span>{preset.role}</span>
                    <em>{preset.points} pts</em>
                  </button>
                ))}
              </div>

              <datalist id="funcoes">
                {ROLE_PRESETS.map((preset) => <option key={preset.role} value={preset.role} />)}
              </datalist>

              {draft.members.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon"><Users aria-hidden="true" /></span>
                  <p><strong>Ninguém na equipe ainda.</strong> Use os atalhos acima ou adicione uma pessoa com pontos e horas próprios.</p>
                  <button type="button" className="button ghost small" onClick={addBlank}>
                    <UserPlus aria-hidden="true" /> Adicionar pessoa
                  </button>
                </div>
              ) : (
                <>
                  <div className="member-head" aria-hidden="true">
                    <span>Nome</span>
                    <span>Função</span>
                    <span>Pontos</span>
                    <span>Horas</span>
                    <span>Recebe</span>
                    <span />
                  </div>
                  <div className="members">
                    {draft.members.map((member, index) => {
                      const share = computed.members[index]
                      const label = member.name.trim() || `pessoa ${index + 1}`
                      return (
                        <div className="member-row" role="group" aria-label={`Integrante ${index + 1}: ${label}`} key={member.id}>
                          <label className="cell cell-name">
                            <span className="cell-label">Nome</span>
                            <input
                              value={member.name}
                              placeholder="Nome"
                              maxLength={60}
                              aria-label={`Nome de ${label}`}
                              autoComplete="off"
                              onChange={(event) => patchMember(member.id, { name: event.target.value })}
                            />
                          </label>
                          <label className="cell cell-role">
                            <span className="cell-label">Função</span>
                            <input
                              value={member.role}
                              placeholder="Função"
                              maxLength={24}
                              list="funcoes"
                              aria-label={`Função de ${label}`}
                              autoComplete="off"
                              onChange={(event) => patchMember(member.id, { role: event.target.value })}
                            />
                          </label>
                          <label className="cell cell-points">
                            <span className="cell-label">Pontos</span>
                            <input
                              value={member.points}
                              inputMode="decimal"
                              aria-label={`Pontos de ${label}`}
                              autoComplete="off"
                              onChange={(event) => patchMember(member.id, { points: event.target.value })}
                            />
                          </label>
                          <label className="cell cell-hours">
                            <span className="cell-label">Horas</span>
                            <input
                              value={member.hours}
                              inputMode="decimal"
                              aria-label={`Horas de ${label}`}
                              autoComplete="off"
                              onChange={(event) => patchMember(member.id, { hours: event.target.value })}
                            />
                          </label>
                          <div className="cell cell-share">
                            <span className="cell-label">Recebe</span>
                            <strong>{formatBRL(share.shareCents)}</strong>
                            <span className="share-pct">
                              {share.weight > 0 ? formatShare(share.sharePercent) : 'peso zero'}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="icon-button danger"
                            aria-label={`Remover ${label}`}
                            onClick={() => removeMember(member.id)}
                          >
                            <Trash2 aria-hidden="true" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                  <div className="members-foot">
                    <button
                      type="button"
                      className="button ghost small"
                      onClick={addBlank}
                      disabled={draft.members.length >= TEAM_LIMIT}
                    >
                      <UserPlus aria-hidden="true" /> Adicionar pessoa
                    </button>
                    <span className="limit-note">
                      {draft.members.length >= TEAM_LIMIT
                        ? `Limite de ${TEAM_LIMIT} pessoas atingido.`
                        : `${draft.members.length} de ${TEAM_LIMIT} pessoas`}
                    </span>
                  </div>
                </>
              )}
            </section>

            <section className="card" aria-labelledby="fechamento-title">
              <div className="card-head">
                <div>
                  <h2 id="fechamento-title">Fechamento</h2>
                  <p className="card-sub">A gorjeta recebida no período e quanto sai antes de dividir.</p>
                </div>
              </div>

              <div className="form-grid">
                <Field
                  label="Estabelecimento"
                  value={draft.place}
                  inputMode="text"
                  maxLength={60}
                  placeholder="Ex.: Bar do Zé"
                  onChange={(value) => patchDraft({ place: value })}
                />
                <Field
                  label="Período"
                  value={draft.period}
                  inputMode="text"
                  maxLength={80}
                  placeholder="Ex.: Semana 08 a 14/12"
                  onChange={(value) => patchDraft({ period: value })}
                />
                <Field
                  label="Gorjeta recebida"
                  value={draft.totalTips}
                  prefix="R$"
                  placeholder="0,00"
                  onChange={(value) => patchDraft({ totalTips: value })}
                />
                <div className="field">
                  <Field
                    label="Retenção para encargos"
                    value={draft.retentionPercent}
                    suffix="%"
                    placeholder="20"
                    onChange={(value) => patchDraft({ retentionPercent: value })}
                  />
                  <div className="retention-presets" role="group" aria-label="Atalhos de retenção">
                    {RETENTION_PRESETS.map((preset) => {
                      const active = !retentionCapped && Math.abs(rawRetention - Number(preset)) < 1e-9
                      return (
                        <button
                          key={preset}
                          type="button"
                          className={`preset-button${active ? ' active' : ''}`}
                          aria-pressed={active}
                          onClick={() => patchDraft({ retentionPercent: preset })}
                        >
                          {preset}%
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              <p className="note">
                <Info aria-hidden="true" />
                Lei 13.419/2017: até 20% no Simples Nacional e 33% nos demais regimes, retidos para encargos.
                Confirme o percentual com a contabilidade do estabelecimento.
              </p>
              {(retentionTooHigh || retentionCapped) && (
                <p className="warning" role="alert">
                  <Info aria-hidden="true" />
                  {retentionCapped
                    ? 'A retenção máxima é 100%. O cálculo está usando 100%.'
                    : 'Retenção acima de 33%: confira o regime tributário antes de aplicar.'}
                </p>
              )}
            </section>
          </div>

          <aside className="summary no-print" aria-labelledby="resultado-title">
            <p className="sr-only" role="status">
              {computed.valid
                ? `Líquido a dividir ${formatBRL(computed.distributableCents)}. ${computed.members.length} ${computed.members.length === 1 ? 'pessoa' : 'pessoas'} no rateio.`
                : 'Preencha a gorjeta e as horas da equipe para calcular o rateio.'}
            </p>
            <div className="summary-card">
              <div className="summary-head">
                <h2 id="resultado-title">Resultado do rateio</h2>
                <span className="badge">Retenção {formatNumber(computed.retentionPercent)}%</span>
              </div>

              <div className="net-block">
                <span className="net-label">Líquido a dividir</span>
                <strong className="net-value">{formatBRL(computed.distributableCents)}</strong>
              </div>

              <dl className="breakdown">
                <div>
                  <dt>Gorjeta recebida</dt>
                  <dd>{formatBRL(computed.totalCents)}</dd>
                </div>
                <div>
                  <dt>Retenção ({formatNumber(computed.retentionPercent)}%)</dt>
                  <dd>{computed.retentionCents > 0 ? '− ' : ''}{formatBRL(computed.retentionCents)}</dd>
                </div>
              </dl>

              {computed.members.length > 0 ? (
                <div className="shares-block">
                  <p className="shares-title">
                    {computed.valid
                      ? `Divisão entre ${computed.members.length} ${computed.members.length === 1 ? 'pessoa' : 'pessoas'}`
                      : 'Prévia dos pesos'}
                  </p>
                  <ul className="shares">
                    {computed.members.map((member, index) => {
                      const displayName = member.name.trim() || 'Sem nome'
                      return (
                        <li key={member.id} className={member.weight <= 0 ? 'is-zero' : ''}>
                          <span className="avatar" aria-hidden="true">{monogram(member.name)}</span>
                          <span className="share-person">
                            <strong>{displayName}</strong>
                            <small>
                              {member.role.trim() ? `${member.role.trim()} · ` : ''}
                              {member.weight > 0
                                ? `${formatNumber(member.points)} pts × ${formatNumber(member.hours)} h · ${formatShare(member.sharePercent)}`
                                : 'sem peso: revise pontos e horas'}
                            </small>
                          </span>
                          <span className="share-value" aria-label={`Valor de ${displayName}`}>
                            {formatBRL(member.shareCents)}
                          </span>
                          <span className="sr-only">{`Integrante ${index + 1}`}</span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : (
                <p className="empty">
                  Adicione a equipe para ver quanto cada pessoa recebe.
                </p>
              )}

              {!computed.valid && (
                <p className="hint">
                  <Info aria-hidden="true" />
                  Informe a gorjeta recebida e as horas de pelo menos uma pessoa com pontos.
                </p>
              )}
              {zeroWeightCount > 0 && computed.valid && (
                <p className="hint">
                  <Info aria-hidden="true" />
                  {zeroWeightCount === 1
                    ? '1 pessoa está com peso zero e recebe R$ 0,00.'
                    : `${zeroWeightCount} pessoas estão com peso zero e recebem R$ 0,00.`}
                </p>
              )}

              {formError && <p className="summary-error" role="alert">{formError}</p>}
              {statusMessage && !formError && <p className="summary-status" role="status">{statusMessage}</p>}

              <button
                type="button"
                className="button primary"
                onClick={saveClosing}
                disabled={!computed.valid || alreadySaved}
              >
                {alreadySaved ? <Check aria-hidden="true" /> : <Save aria-hidden="true" />}
                {alreadySaved ? 'Salvo no histórico' : 'Salvar fechamento'}
              </button>
              <div className="action-row">
                <button
                  type="button"
                  className={`button secondary${copied === 'current' ? ' done' : ''}`}
                  onClick={copyCurrent}
                  disabled={!computed.valid}
                >
                  {copied === 'current' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                  {copied === 'current' ? 'Copiado!' : 'Copiar resumo'}
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={printClosing}
                  disabled={!computed.valid}
                >
                  <Printer aria-hidden="true" /> Imprimir PDF
                </button>
              </div>
              <button type="button" className="button ghost" onClick={resetDraft}>
                <RotateCcw aria-hidden="true" /> Limpar rascunho
              </button>
            </div>

            <div className="legal-note">
              <Clock aria-hidden="true" />
              <p>O cálculo usa pontos × horas e arredonda pelo maior resto: nenhum centavo some.</p>
            </div>
          </aside>
        </div>

        <section className="history-section no-print" aria-labelledby="historico-title">
          <div className="section-head">
            <div>
              <h2 id="historico-title"><HistoryIcon aria-hidden="true" /> Histórico de fechamentos</h2>
              <p>Fechamentos salvos neste navegador. Copie de novo, reabra para imprimir ou exclua.</p>
            </div>
            <span className="count-badge"><Store aria-hidden="true" /> {history.length} de {HISTORY_LIMIT}</span>
          </div>

          {history.length === 0 ? (
            <div className="history-empty">
              <p><strong>Nenhum fechamento salvo ainda.</strong> Ao salvar o resultado atual, ele aparece aqui com a cópia completa da equipe e dos valores.</p>
            </div>
          ) : (
            <div className="history-list">
              {history.map((entry) => {
                const title = entry.period.trim() || `Fechamento de ${formatDateBR(entry.savedAt)}`
                const copiedKey: CopyTarget = `history:${entry.id}`
                return (
                  <article className="history-card" key={entry.id}>
                    <details>
                      <summary>
                        <div className="history-title">
                          <strong>{title}</strong>
                          <span>
                            {entry.place.trim() || 'Sem estabelecimento'} · {formatDateBR(entry.savedAt)} · {entry.members.length} {entry.members.length === 1 ? 'pessoa' : 'pessoas'}
                          </span>
                        </div>
                        <div className="history-net">
                          <span>Líquido</span>
                          <strong>{formatBRL(entry.distributableCents)}</strong>
                        </div>
                      </summary>
                      <div className="history-body">
                        <div className="history-meta">
                          <span>Gorjeta: {formatBRL(entry.totalCents)}</span>
                          <span>Retenção ({formatNumber(entry.retentionPercent)}%): {formatBRL(entry.retentionCents)}</span>
                        </div>
                        {entry.members.length > 0 ? (
                          <ul className="history-members">
                            {entry.members.map((member, index) => (
                              <li key={`${entry.id}-${index}`}>
                                <span>
                                  <strong>{member.name.trim() || 'Sem nome'}</strong>
                                  {member.role.trim() ? ` · ${member.role.trim()}` : ''}
                                  {` · ${formatShare(member.sharePercent)}`}
                                </span>
                                <strong>{formatBRL(member.shareCents)}</strong>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="history-none">Este fechamento não tem equipe registrada.</p>
                        )}
                        <div className="history-actions">
                          <button
                            type="button"
                            className={`button secondary small${copied === copiedKey ? ' done' : ''}`}
                            onClick={() => copyFromHistory(entry)}
                          >
                            {copied === copiedKey ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                            {copied === copiedKey ? 'Copiado!' : 'Copiar resumo'}
                          </button>
                          <button type="button" className="button secondary small" onClick={() => reopenEntry(entry)}>
                            <RotateCcw aria-hidden="true" /> Reabrir
                          </button>
                          <button type="button" className="button danger small" onClick={() => deleteEntry(entry.id)}>
                            <Trash2 aria-hidden="true" /> Excluir
                          </button>
                        </div>
                      </div>
                    </details>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        <footer className="site-footer no-print">
          <p><Coins aria-hidden="true" /> Cálculo local, sem cadastro. Os dados ficam neste navegador.</p>
          <p>Retenção orientativa conforme a Lei 13.419/2017. Não substitui a contabilidade do estabelecimento.</p>
        </footer>
      </main>

      <section className="print-sheet" aria-hidden="true">
        <header className="print-head">
          <div>
            <p className="print-brand">Gorjeta Justa</p>
            <h1>Recibo de rateio de gorjeta</h1>
          </div>
          <p className="print-date">{formatDateBR(todayISO())}</p>
        </header>

        <div className="print-meta">
          <p><strong>Estabelecimento:</strong> {draft.place.trim() || '—'}</p>
          <p><strong>Período:</strong> {draft.period.trim() || '—'}</p>
        </div>

        <table className="print-table">
          <thead>
            <tr>
              <th scope="col">Pessoa</th>
              <th scope="col">Função</th>
              <th scope="col">Pontos</th>
              <th scope="col">Horas</th>
              <th scope="col">Peso</th>
              <th scope="col">Valor líquido</th>
            </tr>
          </thead>
          <tbody>
            {computed.members.length === 0 ? (
              <tr><td colSpan={6}>Ninguém na equipe.</td></tr>
            ) : computed.members.map((member) => (
              <tr key={member.id}>
                <td>{member.name.trim() || 'Sem nome'}</td>
                <td>{member.role.trim() || '—'}</td>
                <td>{formatNumber(member.points)}</td>
                <td>{formatNumber(member.hours)}</td>
                <td>{member.weight > 0 ? formatShare(member.sharePercent) : '0%'}</td>
                <td>{formatBRL(member.shareCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={5}>Total líquido distribuído</th>
              <td>{formatBRL(computed.distributableCents)}</td>
            </tr>
          </tfoot>
        </table>

        <div className="print-totals">
          <p><span>Gorjeta recebida</span><strong>{formatBRL(computed.totalCents)}</strong></p>
          <p><span>Retenção para encargos ({formatNumber(computed.retentionPercent)}%)</span><strong>{formatBRL(computed.retentionCents)}</strong></p>
          <p className="print-net"><span>Líquido distribuído</span><strong>{formatBRL(computed.distributableCents)}</strong></p>
        </div>

        <p className="print-note">
          Rateio proporcional a pontos × horas trabalhadas, com arredondamento em centavos pelo método do maior resto.
          A retenção para encargos é orientativa conforme a Lei 13.419/2017 (até 20% no Simples Nacional e 33% nos demais
          regimes) e não substitui orientação contábil.
        </p>

        <div className="print-signatures">
          <span>Responsável pelo fechamento</span>
          <span>Conferido por</span>
        </div>
        <p className="print-foot">Gerado em {formatDateBR(todayISO())} · Gorjeta Justa · dados armazenados apenas neste navegador.</p>
      </section>
    </>
  )
}
