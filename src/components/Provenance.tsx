/** Labels that tell the learner how far to trust each number or picture. */
export type ProvenanceKind = 'calculated' | 'approximation' | 'illustration' | 'heuristic' | 'input'

const STYLE: Record<ProvenanceKind, { label: string; className: string; meaning: string }> = {
  calculated: {
    label: 'Calculated',
    className: 'border-emerald-400/50 text-emerald-200',
    meaning: 'Computed from established physical equations given your inputs.',
  },
  approximation: {
    label: 'Approximation',
    className: 'border-sky-400/50 text-sky-200',
    meaning: 'A published simplified formula or rule of thumb; close, not exact.',
  },
  illustration: {
    label: 'Illustration',
    className: 'border-violet-400/50 text-violet-200',
    meaning: 'A simplified picture. Positions are tied to the model; shapes and scale are artistic.',
  },
  heuristic: {
    label: 'Heuristic',
    className: 'border-amber-400/50 text-amber-200',
    meaning: 'A teaching rule that is not derived from a full physical model.',
  },
  input: {
    label: 'Set by you',
    className: 'border-slate-400/50 text-slate-200',
    meaning: 'A value you chose. The model does not calculate it.',
  },
}

export function Provenance({ kind }: { kind: ProvenanceKind }) {
  const s = STYLE[kind]
  return (
    <span
      title={s.meaning}
      className={`inline-block whitespace-nowrap rounded border px-1 py-px text-[9px] font-semibold uppercase tracking-wide ${s.className}`}
    >
      {s.label}
    </span>
  )
}

export function ProvenanceLegend() {
  return (
    <dl className="grid gap-1.5 text-xs text-slate-300">
      {(Object.keys(STYLE) as ProvenanceKind[]).map((k) => (
        <div key={k} className="flex items-start gap-2">
          <dt className="w-24 shrink-0 pt-px"><Provenance kind={k} /></dt>
          <dd>{STYLE[k].meaning}</dd>
        </div>
      ))}
    </dl>
  )
}
