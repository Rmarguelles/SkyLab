import { L } from '../i18n'

/** Labels that tell the learner how far to trust each number or picture. */
export type ProvenanceKind = 'calculated' | 'approximation' | 'illustration' | 'heuristic' | 'input'

const STYLE: Record<ProvenanceKind, { label: string; className: string; meaning: string }> = {
  calculated: {
    label: L('Calculated', 'Calculado'),
    className: 'border-emerald-400/50 text-emerald-200',
    meaning: L('Computed from established physical equations given your inputs.', 'Calculado con ecuaciones físicas establecidas a partir de tus datos.'),
  },
  approximation: {
    label: L('Approximation', 'Aproximación'),
    className: 'border-sky-400/50 text-sky-200',
    meaning: L('A published simplified formula or rule of thumb; close, not exact.', 'Una fórmula simplificada publicada o una regla práctica; cercana, no exacta.'),
  },
  illustration: {
    label: L('Illustration', 'Ilustración'),
    className: 'border-violet-400/50 text-violet-200',
    meaning: L('A simplified picture. Positions are tied to the model; shapes and scale are artistic.', 'Un dibujo simplificado. Las posiciones salen del modelo; las formas y la escala son artísticas.'),
  },
  heuristic: {
    label: L('Heuristic', 'Regla práctica'),
    className: 'border-amber-400/50 text-amber-200',
    meaning: L('A teaching rule that is not derived from a full physical model.', 'Una regla didáctica que no sale de un modelo físico completo.'),
  },
  input: {
    label: L('Set by you', 'Lo eliges tú'),
    className: 'border-slate-400/50 text-slate-200',
    meaning: L('A value you chose. The model does not calculate it.', 'Un valor que elegiste. El modelo no lo calcula.'),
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
