import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Reorder, useDragControls } from 'framer-motion'
import { areaOf } from '../../data/areas'
import { useAreas } from '../../store/useRotina'
import { Icon } from '../ui/ui'
import { AddDetailsButton, ClampedDescription, DescriptionField, DescriptionReveal, DetailsPill, EditDescriptionButton, InlineDescriptionEditor, descriptionPatch } from '../ui/Description'
import type { AreaId, DayTask, TodayItem } from '../../types'

/** Cabeçalho de um grupo da lista (rotina, ou estado no modo automático). */
export interface ListSection {
  key: string
  label: string
  color?: string
}

/** O que o formulário de tarefa avulsa altera. */
export type TaskPatch = { name: string; areaId: AreaId | null; description?: string | null }

/** Agrupa pela rotina (o padrão). */
export const byRoutine = (i: TodayItem): ListSection => ({ key: i.routine.id, label: i.routine.name, color: i.routine.color })

interface Props {
  items: TodayItem[]
  /** Só exibe o status, sem botões. */
  readOnly?: boolean
  activeId?: string | null
  onToggle?: (i: TodayItem) => void
  onInc?: (i: TodayItem, dir: 1 | -1) => void
  onSkip?: (i: TodayItem) => void
  /** Sem esta função o botão "Começar" não aparece (ex.: dias passados). */
  onStart?: (i: TodayItem, active: boolean) => void
  /** Abre o modo foco com o pet neste bloco. Sem esta função o botão "Focar" não aparece. */
  onFocus?: (i: TodayItem) => void
  /** Grupos da lista. `null` = sem cabeçalhos (o nome da rotina aparece em cada item). */
  sections?: ((i: TodayItem) => ListSection) | null
  /** "Minha ordem": arrastar os itens (ou mover com as setas no puxador). Recebe os ids na ordem nova. */
  onReorder?: (ids: string[]) => void
  /** Tarefas avulsas: editar e apagar. */
  onEditTask?: (t: DayTask, patch: TaskPatch) => void
  onDeleteTask?: (t: DayTask) => void
  /**
   * Editar a descrição direto na lista. Recebe o texto novo, ou `null` para remover.
   * Sem esta função não aparecem o "Editar" nem a bolinha "+".
   */
  onEditDescription?: (i: TodayItem, description: string | null) => void
  empty: ReactNode
}

const isActive = (i: TodayItem, activeId: string | null | undefined) => i.block.id === activeId && !i.done && !i.skipped

/**
 * Linha da "lista limpa": sem cartão, só a divisória embaixo. O hover (só onde há mouse) é um ::before
 * arredondado, para a divisória continuar reta. Em andamento: brilho azulado e cantos arredondados.
 */
function rowClass(i: TodayItem, activeId: string | null | undefined) {
  const active = isActive(i, activeId)
  return `relative isolate border-b py-[14px] ${active ? 'rounded-xl border-b-transparent px-3 shadow-[inset_0_0_0_1px_rgba(169,191,255,.10)]' : 'border-b-[#262626] px-1'} before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-xl before:transition-colors before:duration-150 before:content-[''] hover:before:bg-[#1A1A1A]`
}

const ACTIVE_BG = {
  background:
    'radial-gradient(140% 220% at 0% 50%, rgba(169,191,255,.13) 0%, rgba(169,191,255,.07) 35%, rgba(169,191,255,.025) 65%, rgba(169,191,255,0) 100%)',
}
const rowStyle = (i: TodayItem, activeId: string | null | undefined) => (isActive(i, activeId) ? ACTIVE_BG : undefined)

/** Lista de blocos de um dia (lista limpa), agrupada por rotina (ou do jeito escolhido). Usada no Hoje e no Histórico. */
export function DayList({ items, sections = byRoutine, onReorder, empty, ...rest }: Props) {
  // Ordem local durante o arraste (a gravação acontece ao soltar).
  const [ids, setIds] = useState(() => items.map((i) => i.block.id))
  const key = items.map((i) => i.block.id).join('|')
  useEffect(() => setIds(items.map((i) => i.block.id)), [key])

  if (items.length === 0) return <div className="flex flex-col items-start gap-3 p-8">{empty}</div>

  if (onReorder && !rest.readOnly) {
    const byId = new Map(items.map((i) => [i.block.id, i]))
    const ordered = ids.map((id) => byId.get(id)).filter((i): i is TodayItem => !!i)
    const move = (id: string, dir: -1 | 1) => {
      const from = ids.indexOf(id)
      const to = from + dir
      if (from < 0 || to < 0 || to >= ids.length) return
      const next = [...ids]
      ;[next[from], next[to]] = [next[to], next[from]]
      setIds(next)
      onReorder(next)
    }
    return (
      <Reorder.Group as="ol" axis="y" values={ids} onReorder={setIds} className="m-3 flex list-none flex-col border-t border-[#262626] p-0 sm:m-4" aria-label="Lista do dia na sua ordem">
        {ordered.map((i, idx) => (
          <DraggableRow key={i.block.id} item={i} index={idx} total={ordered.length} onDrop={() => onReorder(ids)} onMove={(dir) => move(i.block.id, dir)} {...rest} />
        ))}
      </Reorder.Group>
    )
  }

  // Grupos seguidos com a mesma chave (rotina ou estado); sem `sections`, um grupo só, sem cabeçalho.
  const groups: { section?: ListSection; entries: { item: TodayItem; idx: number }[] }[] = []
  items.forEach((item, idx) => {
    const section = sections?.(item)
    const last = groups[groups.length - 1]
    if (last && last.section?.key === section?.key) last.entries.push({ item, idx })
    else groups.push({ section, entries: [{ item, idx }] })
  })

  return (
    <div className="flex flex-col gap-4 p-3 sm:p-4">
      {groups.map((g, gi) => (
        <section key={`${g.section?.key ?? 'lista'}-${gi}`} aria-label={g.section?.label}>
          {g.section && (
            <h2 className="m-0 flex items-center gap-2 px-1 pb-2 font-mono text-xs font-normal text-muted">
              {g.section.color && <span className="h-2 w-2 rounded-full" style={{ background: g.section.color }} aria-hidden="true" />}
              {g.section.label}
            </h2>
          )}
          <ol className="m-0 flex list-none flex-col border-t border-[#262626] p-0">
            {g.entries.map(({ item, idx }) => (
              <li key={item.block.id} id={`bloco-${item.block.id}`} className={`scroll-mt-24 ${rowClass(item, rest.activeId)}`} style={rowStyle(item, rest.activeId)}>
                <ItemRow item={item} index={idx} showRoutine={!sections || sections !== byRoutine} {...rest} />
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  )
}

type RowProps = Omit<Props, 'items' | 'sections' | 'onReorder' | 'empty'> & { item: TodayItem; index: number; showRoutine?: boolean; handle?: ReactNode }

/** Linha arrastável do modo "Minha ordem": a linha inteira se move; puxador (mouse e toque) e setas do teclado. */
function DraggableRow({ item, index, total, onDrop, onMove, ...rest }: RowProps & { total: number; onDrop: () => void; onMove: (dir: -1 | 1) => void }) {
  const controls = useDragControls()
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    e.preventDefault()
    onMove(e.key === 'ArrowUp' ? -1 : 1)
    // Mantém o foco no puxador depois de mover.
    const el = e.currentTarget
    requestAnimationFrame(() => el.focus())
  }
  return (
    <Reorder.Item
      value={item.block.id}
      id={`bloco-${item.block.id}`}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className={`scroll-mt-24 list-none ${rowClass(item, rest.activeId)}`}
      style={rowStyle(item, rest.activeId)}
      // Só enquanto arrasta: fundo de cartão, cantos arredondados e sombra leve.
      whileDrag={{ backgroundColor: '#1C1C1C', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.35)', zIndex: 5 }}
    >
      <ItemRow
        item={item}
        index={index}
        showRoutine
        {...rest}
        handle={
          <button
            type="button"
            onPointerDown={(e) => controls.start(e)}
            onKeyDown={onKey}
            aria-label={`Mover ${item.block.name} (posição ${index + 1} de ${total}). Arraste ou use as setas para cima e para baixo.`}
            className="-ml-1 grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:text-soft active:cursor-grabbing sm:h-8"
          >
            <Icon name="grip" />
          </button>
        }
      />
    </Reorder.Item>
  )
}

function ItemRow({ item: i, index: idx, readOnly = false, activeId = null, onToggle, onInc, onSkip, onStart, onFocus, onEditTask, onDeleteTask, onEditDescription, showRoutine = false, handle }: RowProps) {
  const areas = useAreas()
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const descId = useId()
  const description = i.block.description
  const task = i.dayTask
  const hasArea = !!i.block.areaId
  const area = areaOf(areas, i.block.areaId)
  const active = i.block.id === activeId && !i.done && !i.skipped
  // Altura da linha do título = altura do check/botões, para tudo ficar alinhado ao topo do cartão.
  const lineH = readOnly ? 'min-h-8' : 'min-h-11 sm:min-h-8'

  // Edição da descrição no lugar do texto.
  const canEditDesc = !readOnly && !!onEditDescription
  const [editingDesc, setEditingDesc] = useState(false)
  const [draft, setDraft] = useState('')
  const ctlRef = useRef<HTMLSpanElement>(null) // onde ficam a pílula "detalhes" ou a bolinha "+"
  const editBtnRef = useRef<HTMLButtonElement>(null)
  // Depois de fechar o editor, o foco volta para o "Editar" (ainda há descrição) ou para a bolinha "+".
  const refocus = (hasText: boolean) =>
    requestAnimationFrame(() => (hasText ? editBtnRef.current : ctlRef.current?.querySelector('button'))?.focus())
  const startDescEdit = () => {
    setDraft(description ?? '')
    setEditingDesc(true)
  }
  const cancelDescEdit = () => {
    setEditingDesc(false)
    if (!description) setOpen(false)
    refocus(!!description)
  }
  const saveDescEdit = () => {
    const next = descriptionPatch(draft, description)
    if (next !== undefined && next !== (description ?? null)) onEditDescription?.(i, next)
    setEditingDesc(false)
    setOpen(!!next)
    refocus(!!next)
  }
  // Marcar como feito durante a edição: pergunta e, se confirmar, descarta o texto antes de marcar.
  const toggle = () => {
    if (editingDesc && !i.done) {
      if (!window.confirm('Descartar a edição da descrição?')) return
      setEditingDesc(false)
    }
    onToggle?.(i)
  }

  // Marcou como feito: a descrição recolhe sozinha (menos se estiver sendo editada, ex.: contador chegou na meta).
  useEffect(() => {
    if (i.done && !editingDesc) setOpen(false)
  }, [i.done])

  if (editing && task && onEditTask)
    return <TaskEditForm task={task} onSave={(patch) => (onEditTask(task, patch), setEditing(false))} onCancel={() => setEditing(false)} />

  const nameCls = `font-semibold [overflow-wrap:anywhere] ${i.done ? 'text-muted line-through' : ''}`

  return (
    <div className={`flex flex-wrap items-start gap-x-3 gap-y-2 ${i.done || i.skipped ? 'opacity-60' : ''}`}>
      {handle ?? <span className={`hidden w-6 shrink-0 items-center justify-end font-mono text-xs text-muted sm:flex ${lineH}`}>{idx + 1}</span>}

      {readOnly ? (
        <StatusBadge item={i} />
      ) : i.block.type === 'contador' ? (
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" onClick={() => onInc?.(i, -1)} aria-label={`Diminuir ${i.block.name}`} className="grid h-11 w-11 place-items-center rounded-lg bg-panel-2 text-soft sm:h-8 sm:w-8">
            <Icon name="minus" size={14} />
          </button>
          <span className={`min-w-[52px] text-center font-mono text-sm sm:min-w-[64px] ${i.done ? 'text-ok' : 'text-soft'}`}>
            {i.log.value ?? 0}/{i.block.target}
          </span>
          <button type="button" onClick={() => onInc?.(i, 1)} aria-label={`Aumentar ${i.block.name}`} className="grid h-11 w-11 place-items-center rounded-lg bg-panel-2 text-soft sm:h-8 sm:w-8">
            <Icon name="plus" size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={toggle}
          aria-pressed={i.done}
          aria-label={`${i.done ? 'Desmarcar' : 'Marcar'} ${i.block.name}`}
          className={`grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 sm:h-8 sm:w-8 ${i.done ? 'border-ok bg-ok text-ink' : 'border-line-strong text-transparent'}`}
        >
          <Icon name="check" size={16} />
        </button>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className={`flex flex-col justify-center ${lineH}`}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={nameCls}>{i.block.name}</span>
            {(description || canEditDesc) && (
              <span ref={ctlRef} className="inline-flex">
                {description ? (
                  <DetailsPill open={open || editingDesc} onToggle={() => (editingDesc ? cancelDescEdit() : setOpen(!open))} controls={descId} name={i.block.name} />
                ) : (
                  <AddDetailsButton onClick={() => (editingDesc ? cancelDescEdit() : startDescEdit())} name={i.block.name} />
                )}
              </span>
            )}
            {i.skipped && <span className="rounded-full border border-line px-2 font-mono text-[11px] leading-5 text-muted">pulado</span>}
          </div>
          <span className="flex flex-wrap items-center gap-x-2 font-mono text-[11.5px] text-muted">
            {showRoutine && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: i.routine.color }} aria-hidden="true" />
                {i.routine.name.toLowerCase()}
                {(hasArea || i.block.type !== 'tarefa') && ' ·'}
              </span>
            )}
            {hasArea && <span style={{ color: area.color }}>{area.name.toLowerCase()}</span>}
            {i.block.type === 'tarefa' && !task && <span>· tarefa</span>}
            {task?.carriedFrom && <span>{hasArea ? '· ' : ''}veio de outro dia</span>}
            {i.block.type === 'contador' && i.block.unit && <span>· {i.block.unit}</span>}
            {i.block.minutes ? <span>· {i.block.minutes} min</span> : null}
            {readOnly && i.block.type === 'contador' && (
              <span className={i.done ? 'text-ok' : ''}>
                · {i.log.value ?? 0}/{i.block.target}
              </span>
            )}
          </span>
        </div>
        {(description || canEditDesc) && (
          <DescriptionReveal id={descId} open={editingDesc || (open && !!description)}>
            <div className="mt-2.5 border-t border-line pt-2.5">
              {editingDesc ? (
                <InlineDescriptionEditor
                  value={draft}
                  onChange={setDraft}
                  onSave={saveDescEdit}
                  onCancel={cancelDescEdit}
                  name={i.block.name}
                  routineWide={!task}
                />
              ) : description ? (
                <ClampedDescription
                  text={description}
                  className="text-[14px] leading-[1.6] text-muted"
                  after={canEditDesc && <EditDescriptionButton ref={editBtnRef} onClick={startDescEdit} name={i.block.name} />}
                />
              ) : null}
            </div>
          </DescriptionReveal>
        )}
      </div>

      {!readOnly && (!i.done || (task && (onEditTask || onDeleteTask))) && (
        <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
          {!i.done && onStart && !i.skipped && (
            <button
              type="button"
              onClick={() => onStart(i, active)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-xs font-bold sm:min-h-0 sm:px-3 sm:py-1.5 ${active ? 'bg-accent/15 text-accent' : 'bg-accent text-ink'}`}
            >
              <Icon name="play" size={11} /> {active ? 'Em andamento' : 'Começar'}
            </button>
          )}
          {!i.done && onFocus && !i.skipped && (
            <button
              type="button"
              onClick={() => onFocus(i)}
              aria-label={`Focar em ${i.block.name}`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-accent/40 px-4 text-xs font-bold text-accent sm:min-h-0 sm:px-3 sm:py-1.5"
            >
              <Icon name="focus" size={12} /> Focar
            </button>
          )}
          {!i.done && (
            <button
              type="button"
              onClick={() => onSkip?.(i)}
              aria-label={i.skipped ? `Desfazer pulo de ${i.block.name}` : `Pular ${i.block.name}`}
              className="grid h-11 w-11 place-items-center rounded-full bg-panel-2 text-muted sm:h-8 sm:w-8"
            >
              <Icon name={i.skipped ? 'undo' : 'skip'} size={14} />
            </button>
          )}
          {task && onEditTask && (
            <button type="button" onClick={() => setEditing(true)} aria-label={`Editar ${i.block.name}`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-panel-2 hover:text-soft sm:h-8 sm:w-8">
              <Icon name="edit" size={14} />
            </button>
          )}
          {task && onDeleteTask && (
            <button type="button" onClick={() => onDeleteTask(task)} aria-label={`Apagar ${i.block.name}`} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-panel-2 hover:text-erro sm:h-8 sm:w-8">
              <Icon name="trash" size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Editar uma tarefa avulsa no lugar: nome e área (opcional). Enter salva, Esc cancela. */
function TaskEditForm({ task, onSave, onCancel }: { task: DayTask; onSave: (p: TaskPatch) => void; onCancel: () => void }) {
  const areas = useAreas()
  const [name, setName] = useState(task.name)
  const [areaId, setAreaId] = useState(task.areaId ?? '')
  const [description, setDescription] = useState(task.description ?? '')
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        const desc = descriptionPatch(description, task.description)
        onSave({ name, areaId: areaId || null, ...(desc !== undefined ? { description: desc } : {}) })
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <label className="flex min-w-[180px] flex-[2_1_220px] flex-col gap-1 text-xs text-muted">
        Tarefa
        <input autoFocus value={name} maxLength={200} onChange={(e) => setName(e.target.value)} className="min-h-11 rounded-lg border border-line bg-ink px-3 text-sm text-soft" />
      </label>
      <label className="flex min-w-[140px] flex-[1_1_150px] flex-col gap-1 text-xs text-muted">
        Área da vida
        <select value={areaId} onChange={(e) => setAreaId(e.target.value)} className="min-h-11 rounded-lg border border-line bg-ink px-3 text-sm text-soft">
          <option value="">Sem área</option>
          {areas.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <DescriptionField value={description} onChange={setDescription} className="w-full" />
      <div className="flex gap-2">
        <button type="submit" disabled={!name.trim()} className="min-h-11 rounded-full bg-accent px-4 text-sm font-bold text-ink disabled:opacity-40">
          Salvar
        </button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-full border border-line px-4 text-sm font-semibold text-soft hover:bg-panel-2">
          Cancelar
        </button>
      </div>
    </form>
  )
}

function StatusBadge({ item }: { item: TodayItem }) {
  if (item.done)
    return (
      <span className="grid h-8 w-8 place-items-center rounded-full bg-ok text-ink" aria-label="Feito">
        <Icon name="check" size={16} />
      </span>
    )
  if (item.skipped)
    return (
      <span className="grid h-8 w-8 place-items-center rounded-full bg-panel-2 text-muted" aria-label="Pulado">
        <Icon name="skip" size={14} />
      </span>
    )
  return <span className="h-8 w-8 rounded-full border-2 border-dashed border-line-strong" aria-label="Não feito" />
}
