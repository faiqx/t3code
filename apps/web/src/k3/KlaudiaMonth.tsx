/* oxlint-disable t3code/no-untranslated-copy -- K3 is a single-user fork; its copy is English only. */
// K3: the month so far on the dashboard. A radar of the seven agreements against the 95%
// an A needs, the grade it adds up to, and what each agreement costs.
import type { KlaudiaAgreement, KlaudiaKpi } from "./klaudiaPanel";

const CENTRE = 92;
const RADIUS = 72;
/** The radar starts at 70%: nothing of interest happens below it. */
const FLOOR = 70;

function point(index: number, count: number, share: number) {
  const angle = -Math.PI / 2 + (index / count) * 2 * Math.PI;
  const x = CENTRE + Math.cos(angle) * RADIUS * share;
  const y = CENTRE + Math.sin(angle) * RADIUS * share;
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
}

const share = (value: number) => Math.min(1, Math.max(0, (value - FLOOR) / (100 - FLOOR)));

function ring(count: number, value: number) {
  return Array.from({ length: count }, (_, index) => {
    const at = point(index, count, share(value));
    return `${at.x},${at.y}`;
  }).join(" ");
}

function Radar({ agreements }: { agreements: readonly KlaudiaAgreement[] }) {
  const count = agreements.length;
  const shape = agreements
    .map((agreement, index) => {
      const at = point(index, count, share(agreement.value));
      return `${at.x},${at.y}`;
    })
    .join(" ");
  return (
    <svg data-k3-radar viewBox="-12 -12 208 208" role="img" aria-label="Agreements kept">
      {[80, 90, 100].map((value) => (
        <polygon key={value} data-k3-ring points={ring(count, value)} />
      ))}
      {agreements.map((agreement, index) => {
        const edge = point(index, count, 1);
        return (
          <line key={agreement.key} data-k3-ring x1={CENTRE} y1={CENTRE} x2={edge.x} y2={edge.y} />
        );
      })}
      <polygon data-k3-ring="goal" points={ring(count, 95)} />
      <polygon data-k3-shape points={shape} />
      {agreements.map((agreement, index) => {
        const at = point(index, count, share(agreement.value));
        const label = point(index, count, 1.18);
        return (
          <g key={agreement.key} data-tone={agreement.tone}>
            <circle cx={at.x} cy={at.y} r={3.5} />
            <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="central">
              {index + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const percent = (value: number) => `${Math.round(value * 10) / 10}%`;

export function KlaudiaMonth({ kpi }: { kpi: KlaudiaKpi }) {
  const sprints = kpi.sprints.length > 1 ? "Sprints" : "Sprint";
  return (
    <section data-k3-card data-k3-month aria-label="This month">
      <h3>
        THIS MONTH
        <span>
          {kpi.month} · {sprints} {kpi.sprints.join(", ")} · {kpi.time.slice(11, 16)}
        </span>
      </h3>
      <div data-k3-month-body>
        <Radar agreements={kpi.agreements} />
        <div data-k3-grade data-grade={kpi.grade.slice(0, 1)}>
          <strong>{kpi.grade}</strong>
          <dl>
            <dt>Output</dt>
            <dd>{Math.round(kpi.output)}</dd>
            <dt>Rules</dt>
            <dd>{percent(kpi.rules)}</dd>
          </dl>
          <p>Dashed line: the 95% an A needs</p>
        </div>
        <ol data-k3-agreements>
          {kpi.agreements.map((agreement, index) => (
            <li key={agreement.key} data-tone={agreement.tone}>
              <span data-k3-number>{index + 1}</span>
              <span data-k3-name>{agreement.name}</span>
              <span data-k3-value>{Math.round(agreement.value)}%</span>
              <span data-k3-loss>{agreement.loss > 0 ? `−${agreement.loss.toFixed(1)}` : ""}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
