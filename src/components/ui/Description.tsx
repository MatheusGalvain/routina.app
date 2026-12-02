import { forwardRef, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { useReducedMotionPref } from '../../store/usePetPrefs'
import { Icon } from './ui'

/** Limite da descrição de blocos e tarefas avulsas (o mesmo do check no Supabase, migration 015). */
export const DESCRIPTION_MAX = 1000

/** Descrição como vai para o store: sem espaços nas pontas e no limite. Vazia = sem descrição. */
export const cleanDescription = (s: string | null | undefined) => (s ?? '').trim().slice(0, DESCRIPTION_MAX)

/**
 * Valor para gravar a partir do campo: o texto, ou, se ficou vazio, `null` quando havia descrição
 * (para limpar no servidor) e `undefined` quando nunca houve (não manda a coluna).
 */
export const descriptionPatch = (text: string, had: string | null | undefined): string | null | undefined =>
  cleanDescription(text) || (had ? null : undefined)

/** Campo "Descrição (opcional)" com contador discreto. */
export function DescriptionField({ value, onChange, className = '', autoFocus = false }: { value: string; onChange: (v: string) => void; className?: string; autoFocus?: boolean }) {
  const id = useId()
  const countId = `${id}-contador`
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-xs text-muted">
        Descrição (opcional)
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={DESCRIPTION_MAX}
        rows={3}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={countId}
        placeholder="Detalhes, passos ou um link"
        className="w-full resize-y rounded-lg border border-line bg-ink px-3 py-2.5 text-sm text-soft placeholder:text-muted"
      />
      <span id={countId} className="self-end font-mono text-[11px] text-muted" aria-live="off">
        {value.length}/{DESCRIPTION_MAX}
        <span className="sr-only"> caracteres</span>
      </span>
    </div>
  )
}

/** Ícone pequeno de "tem descrição" (linhas de texto). */
export function DescriptionIcon({ size = 13 }: { size?: number }) {
  return (
    <svg role="img" aria-label="Tem descrição" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className="shrink-0 text-muted">
      <path d="M3 4h10M3 8h10M3 12h6" />
    </svg>
  )
}

// http(s)://… ou www.… até o próximo espaço; pontuação no fim fica fora do link.
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi
const TRAILING = /[.,;:!?)\]}'"]+$/

/**
 * Texto puro com quebras de linha e links clicáveis. Nunca interpreta HTML nem markdown:
 * tudo vira nó de texto do React, e só endereços http(s) viram <a>.
 */
export function DescriptionText({ text, className = '' }: { text: string; className?: string }) {
  const parts: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(URL_RE)) {
    let url = m[0]
    const trail = url.match(TRAILING)?.[0] ?? ''
    if (trail) url = url.slice(0, -trail.length)
    const start = m.index ?? 0
    if (start > last) parts.push(text.slice(last, start))
    const href = /^https?:\/\//i.test(url) ? url : `https://${url}`
    parts.push(
      <a key={start} href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent underline underline-offset-2 [overflow-wrap:anywhere]">
        {url}
      </a>,
    )
    last = start + url.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <p className={`m-0 whitespace-pre-line [overflow-wrap:anywhere] ${className || 'text-[13.5px] text-soft'}`}>{parts}</p>
}

/** Descrição que abre e fecha com animação suave (altura + opacidade). Sem animação com movimento reduzido. */
export function DescriptionReveal({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  const reduced = useReducedMotionPref()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          id={id}
          key="descricao"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={reduced ? { duration: 0 } : { duration: 0.2, ease: 'easeOut' }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * Descrição limitada a 3 linhas, com "Ver mais" / "Ver menos" só quando o texto passa disso.
 * Mede de novo quando a largura muda (girar o celular, redimensionar).
 */
export function ClampedDescription({ text, className = '', after }: { text: string; className?: string; after?: ReactNode }) {
  const id = useId()
  const ref = useRef<HTMLDivElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || expanded) return
    const check = () => setOverflows(el.scrollHeight > el.clientHeight + 1)
    check()
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => ro.disconnect()
  }, [text, expanded])
  return (
    <div className="flex flex-col items-start gap-1">
      <div ref={ref} id={id} className={`max-w-[65ch] ${expanded ? '' : 'line-clamp-3'}`}>
        <DescriptionText text={text} className={className} />
      </div>
      {(overflows || expanded || after) && (
        <div className="flex flex-wrap items-center gap-x-4">
          {(overflows || expanded) && (
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded} aria-controls={id} className="min-h-8 rounded-md text-[13px] font-semibold text-accent hover:underline">
              {expanded ? 'Ver menos' : 'Ver mais'}
            </button>
          )}
          {after}
        </div>
      )}
    </div>
  )
}

/**
 * Pílula "detalhes" ao lado do título (lista do Hoje): abre e fecha a descrição.
 * No celular, um ::before invisível aumenta a área de toque para 44px sem mudar o tamanho visual.
 */
export function DetailsPill({ open, onToggle, controls, name }: { open: boolean; onToggle: () => void; controls: string; name: string }) {
  const reduced = useReducedMotionPref()
  const anim = reduced ? '' : 'transition-[color,background-color,border-color] duration-200'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={`relative inline-flex h-[22px] shrink-0 items-center gap-[5px] rounded-full border pr-2 pl-[7px] font-mono text-[11px] leading-none ${anim} before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-full before:min-w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-[''] sm:before:hidden ${
        open ? 'border-[rgba(169,191,255,.4)] bg-[rgba(169,191,255,.12)] text-[#A9BFFF]' : 'border-[#2C2C2C] bg-transparent text-[#8F8B85] hover:border-[#3A3A3A] hover:text-[#A3A09B]'
      }`}
    >
      <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d="M3 4h10M3 8h10M3 12h6" />
      </svg>
      detalhes
      <span className="sr-only"> de {name}</span>
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${reduced ? '' : 'transition-transform duration-200'} ${open ? 'rotate-180' : ''}`}>
        <path d="M5 9 L12 16 L19 9" />
      </svg>
    </button>
  )
}

/** Nome do bloco como botão que expande a descrição: ícone de texto e chevron que gira quando aberto. */
export function DescriptionToggle({ open, onToggle, controls, children, className = '' }: { open: boolean; onToggle: () => void; controls: string; children: ReactNode; className?: string }) {
  const reduced = useReducedMotionPref()
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      className={`-mx-1 inline min-w-0 rounded-md px-1 text-left hover:bg-panel-2/60 ${className}`}
    >
      {children}
      {/* Inline: o ícone segue o fim do nome, mesmo quando ele quebra em mais de uma linha. */}
      <span className="ml-1.5 inline-flex items-center gap-0.5 align-middle whitespace-nowrap text-muted">
        <DescriptionIcon />
        <Icon name="chevron-down" size={12} className={`${reduced ? '' : 'transition-transform duration-200'} ${open ? 'rotate-180' : ''}`} />
      </span>
    </button>
  )
}

/** Botão de texto "Editar" no fim da descrição aberta (lista do Hoje). */
export const EditDescriptionButton = forwardRef<HTMLButtonElement, { onClick: () => void; name: string }>(function EditDescriptionButton({ onClick, name }, ref) {
  const reduced = useReducedMotionPref()
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={`min-h-8 rounded-md text-[13px] text-[#8F8B85] underline decoration-[#8F8B85]/40 underline-offset-[3px] hover:text-[#F2F0ED] hover:decoration-[#F2F0ED]/40 ${reduced ? '' : 'transition-colors duration-150'}`}
    >
      Editar<span className="sr-only"> a descrição de {name}</span>
    </button>
  )
})

/**
 * Bolinha "+" ao lado do título dos blocos sem descrição: abre o editor vazio.
 * Um ::before invisível garante 44px de área de toque sem mudar os 22px visuais.
 */
export function AddDetailsButton({ onClick, name }: { onClick: () => void; name: string }) {
  const reduced = useReducedMotionPref()
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Adicionar detalhes${name ? ` em ${name}` : ''}`}
      title="Adicionar detalhes"
      className={`group relative grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-0 bg-[rgba(242,240,237,.06)] text-[#8F8B85] hover:bg-[rgba(242,240,237,.12)] hover:text-[#F2F0ED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A9BFFF] ${reduced ? '' : 'transition-colors duration-150'} before:absolute before:top-1/2 before:left-1/2 before:h-11 before:w-11 before:-translate-x-1/2 before:-translate-y-1/2 before:content-['']`}
    >
      <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
        <path d="M8 2.5v11M2.5 8h11" />
      </svg>
    </button>
  )
}

/**
 * Editor da descrição no lugar do texto (lista do Hoje): textarea que cresce com o texto
 * (mínimo 3 linhas), contador, Salvar / Cancelar. Esc cancela; Ctrl/Cmd+Enter salva.
 */
export function InlineDescriptionEditor({ value, onChange, onSave, onCancel, name, routineWide = false }: { value: string; onChange: (v: string) => void; onSave: () => void; onCancel: () => void; name: string; routineWide?: boolean }) {
  const id = useId()
  const ref = useRef<HTMLTextAreaElement>(null)

  // Altura acompanha o texto (border-box: soma as bordas ao scrollHeight).
  const fit = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`
  }
  useLayoutEffect(fit, [value])
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => fit())
    ro.observe(el.parentElement ?? el)
    // Foco automático com o cursor no fim do texto.
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
    return () => ro.disconnect()
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      onSave()
    }
  }

  return (
    <div className="flex max-w-[65ch] flex-col gap-2">
      <textarea
        ref={ref}
        value={value}
        rows={3}
        maxLength={DESCRIPTION_MAX}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        aria-label={`Descrição de ${name}`}
        aria-describedby={`${id}-contador${routineWide ? ` ${id}-aviso` : ''}`}
        placeholder="Detalhes, passos ou um link"
        className="block w-full resize-none overflow-hidden rounded-[10px] border border-[#3A3A3A] bg-[#141414] px-3 py-2.5 text-[14px] leading-[1.6] text-soft placeholder:text-[#8F8B85] focus-visible:border-[#55524E] focus-visible:outline-none"
      />
      {routineWide && (
        <p id={`${id}-aviso`} className="m-0 text-[12px] text-[#8F8B85]">
          Isso muda a descrição em todos os dias desta rotina.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={onSave} className="min-h-8 rounded-full bg-[#A9BFFF] px-3.5 text-[13px] font-bold text-[#141414]">
          Salvar
        </button>
        <button type="button" onClick={onCancel} className="min-h-8 rounded-md px-2 text-[13px] text-[#8F8B85] hover:text-[#F2F0ED]">
          Cancelar
        </button>
        <span id={`${id}-contador`} className="ml-auto font-mono text-[11px] text-[#8F8B85]">
          {value.length}/{DESCRIPTION_MAX}
          <span className="sr-only"> caracteres</span>
        </span>
      </div>
    </div>
  )
}
