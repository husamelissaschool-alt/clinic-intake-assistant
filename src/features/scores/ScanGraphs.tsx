// NEW IN WEEK 8 (December 14). This file did not exist before.
//
// Two small graphs for the Read the scan part of the Scores panel, plain SVG drawn from the saved
// results, no library: the run history (boxes filled in correctly for each saved run, in order,
// labelled with the instructions it used) and the wrong boxes per field, this run beside the previous
// run and the course's original. Nothing here calls a model, and nothing of it reaches the intake form.
import { readVersionName } from '../../lib/readVersions'
import type { RunPoint, ScanMiss } from '../../lib/types'

const W = 640

/** Boxes filled in correctly, one point a saved run. `course` is the course's original, a dotted line to compare with. */
export function RunHistory({ points, course }: { points: RunPoint[]; course?: { part: number; total: number } }) {
  if (points.length === 0) return null
  const H = 190, left = 44, right = 20, top = 30, bottom = 34
  const values = points.map((p) => p.matched).concat(course ? [course.part] : [])
  const total = Math.max(...points.map((p) => p.fields), course?.total ?? 0)
  const low = Math.max(0, Math.min(...values) - 10)
  const high = Math.min(total, Math.max(...values) + 5)
  const x = (i: number) => (points.length === 1 ? W / 2 : left + (i * (W - left - right)) / (points.length - 1))
  const y = (v: number) => top + ((high - v) * (H - top - bottom)) / (high - low || 1)
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.matched).toFixed(1)}`).join(' ')
  const ticks = [...new Set([low, Math.round((low + high) / 2), high])]
  /** Labels at the two ends sit inside the edge, so none is cut off. */
  const anchor = (i: number) => (points.length === 1 ? 'middle' : i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle')
  return (
    <svg className="scores-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Boxes filled in correctly, one point a saved run">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={left} x2={W - right} y1={y(v)} y2={y(v)} className="grid" />
          <text x={left - 6} y={y(v) + 4} textAnchor="end" className="tick">{v}</text>
        </g>
      ))}
      {course && (
        <g>
          <line x1={left} x2={W - right} y1={y(course.part)} y2={y(course.part)} className="course-line" />
          <line x1={left} x2={left + 22} y1={12} y2={12} className="course-line" />
          <text x={left + 28} y={16} className="tick">The course · Original, {course.part}</text>
        </g>
      )}
      <path d={path} className="line" />
      {points.map((p, i) => (
        <g key={p.at + i}>
          <circle cx={x(i)} cy={y(p.matched)} r={5} className="dot"><title>{new Date(p.at).toLocaleString()}</title></circle>
          <text x={x(i)} y={y(p.matched) - 10} textAnchor={anchor(i)} className="value">{p.matched}</text>
          <text x={x(i)} y={H - 12} textAnchor={anchor(i)} className="label">{readVersionName(p.version)}</text>
        </g>
      ))}
    </svg>
  )
}

export type MissSeries = { label: string; misses: ScanMiss[]; tone: 'this' | 'previous' | 'course' }

/** The fields of these misses in the bars' order: the most wrong first (counted in `by`, the first run's misses by default), then by name. */
export function fieldsByCount(misses: { field: string }[], by?: Map<string, number>): string[] {
  const counts = by ?? misses.reduce((m, x) => m.set(x.field, (m.get(x.field) ?? 0) + 1), new Map<string, number>())
  return [...new Set(misses.map((m) => m.field))].sort((a, b) => (counts.get(b) ?? 0) - (counts.get(a) ?? 0) || a.localeCompare(b))
}

/** Wrong boxes per field: one row a field, one bar a run. Fields are sorted by the first run, the most wrong first. */
/**
 * `danger` names the fields where a wrong reading that looks right is dangerous; their labels are red, and with
 * `dangerBars` their bars too (for a single run). `noLegend` leaves out the run labels when the page draws its own key.
 */
export function MissesByField({ series, danger, dangerBars, noLegend }: { series: MissSeries[]; danger?: (field: string) => boolean; dangerBars?: boolean; noLegend?: boolean }) {
  const counts = series.map((s) => {
    const c = new Map<string, number>()
    for (const m of s.misses) c.set(m.field, (c.get(m.field) ?? 0) + 1)
    return c
  })
  const fields = fieldsByCount(series.flatMap((s) => s.misses), counts[0])
  if (fields.length === 0) return null
  const max = Math.max(1, ...counts.flatMap((c) => [...c.values()]))
  const left = 150, right = 30, bar = 9, gap = 2, rowGap = 8, legend = noLegend ? 4 : 24
  const rowH = series.length * (bar + gap) + rowGap
  const H = legend + fields.length * rowH
  const w = (v: number) => ((W - left - right) * v) / max
  return (
    <svg className="scores-graph" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Wrong boxes per field, one bar a run">
      {!noLegend && series.map((s, k) => (
        <g key={s.label} transform={`translate(${k * 215}, 0)`}>
          <rect width={10} height={10} y={2} className={`bar ${s.tone}`} />
          <text x={14} y={11} className="tick">{s.label}</text>
        </g>
      ))}
      {fields.map((f, i) => (
        <g key={f} transform={`translate(0, ${legend + i * rowH})`}>
          <text x={left - 8} y={(series.length * (bar + gap)) / 2 + 4} textAnchor="end" className={danger?.(f) ? 'label danger' : 'label'}>{f.replaceAll('_', ' ')}</text>
          {series.map((s, k) => {
            const v = counts[k].get(f) ?? 0
            return (
              <g key={s.label} transform={`translate(${left}, ${k * (bar + gap)})`}>
                <rect width={v ? Math.max(2, w(v)) : 0} height={bar} className={`bar ${dangerBars && danger?.(f) ? 'danger' : s.tone}`} />
                {v > 0 && <text x={w(v) + 4} y={bar - 1} className="tick">{v}</text>}
              </g>
            )
          })}
        </g>
      ))}
    </svg>
  )
}
