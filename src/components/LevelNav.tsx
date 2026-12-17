import { L } from '../i18n'
import { isUnlocked, type Progress } from '../learn/progress'

interface Props {
  levels: Array<{ id: string; title: string }>
  current: number
  progress: Progress
  onSelect: (index: number) => void
  onUnlockAll: () => void
}

/** The row of numbered level chips for one track. */
export function LevelNav({ levels, current, progress, onSelect, onUnlockAll }: Props) {
  const ids = levels.map((l) => l.id)
  return (
    <nav aria-label={L('Levels', 'Niveles')} className="flex flex-wrap items-center gap-1.5 border-b border-ink-700 bg-ink-850 px-4 py-2">
      {levels.map((l, i) => {
        const done = progress.completed.includes(l.id)
        const open = isUnlocked(i, progress, ids)
        const active = i === current
        return (
          <button
            key={l.id} type="button" disabled={!open} onClick={() => onSelect(i)}
            aria-current={active ? 'step' : undefined}
            title={open ? l.title : L('Finish the previous level to unlock', 'Termina el nivel anterior para desbloquear')}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] ${active ? 'border-sky-400 bg-sky-600 font-semibold text-white' : done ? 'border-emerald-500/60 text-emerald-200 hover:bg-ink-700' : open ? 'border-ink-600 text-slate-200 hover:bg-ink-700' : 'cursor-not-allowed border-ink-700 text-slate-500'}`}
          >
            <span aria-hidden="true">{done ? '✓' : open ? i + 1 : '🔒'}</span>
            <span className={active ? '' : 'hidden md:inline'}>{l.title}</span>
            <span className="sr-only">{done ? L(' (completed)', ' (completado)') : open ? '' : L(' (locked)', ' (bloqueado)')}</span>
          </button>
        )
      })}
      {!progress.unlockAll && (
        <button type="button" className="ml-auto text-[12px] text-slate-400 underline hover:text-slate-200" onClick={onUnlockAll}>
          {L('Unlock all levels', 'Desbloquear todos los niveles')}
        </button>
      )}
    </nav>
  )
}
