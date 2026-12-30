/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: a schedule's result drawn from data: the counts, then a row per pull request or ticket
// on fixed columns (what it is, its title, its state, its age or a link), worst group first.
import type { KlaudiaReport as Report, KlaudiaReportRow } from "./klaudiaPanel";

import { K3Tag } from "./K3Tag";

import "./k3.css";

function Row({ row }: { row: KlaudiaReportRow }) {
  // The tag holds the state only. What a run wrote after a colon ("still open: <the blocker>")
  // is a sentence, and a sentence is read under the title, never cut off inside a tag.
  const [state, ...more] = (row.pill ?? "").split(": ");
  const sub = [row.sub, more.join(": ")].filter(Boolean).join(" · ");
  return (
    <li data-k3-report-row>
      {row.ref && row.url ? (
        <a data-k3-ref href={row.url} target="_blank" rel="noreferrer noopener">
          {row.ref}
        </a>
      ) : (
        <span data-k3-ref>{row.ref ?? ""}</span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="wrap-anywhere">{row.title}</span>
        {sub ? <small className="wrap-anywhere">{sub}</small> : null}
      </span>
      <span>
        {state ? (
          <K3Tag tone={row.tone === "muted" || !row.tone ? "idle" : row.tone}>{state}</K3Tag>
        ) : null}
      </span>
      {row.actionUrl ? (
        <a data-k3-go href={row.actionUrl} target="_blank" rel="noreferrer noopener">
          {row.actionLabel ?? "Open"}
        </a>
      ) : (
        <span data-k3-when>{row.meta ?? ""}</span>
      )}
    </li>
  );
}

export function KlaudiaReport({ report }: { report: Report }) {
  return (
    <div data-k3-report className="flex flex-col gap-3">
      <h3 className="text-lg font-extrabold tracking-tight">{report.title}</h3>
      {report.stats && report.stats.length > 0 ? (
        <dl data-k3-counts data-columns={report.stats.length}>
          {report.stats.map((stat) => (
            <div key={stat.label} data-tone={stat.tone}>
              <dd>{stat.value}</dd>
              <dt>{stat.label}</dt>
            </div>
          ))}
        </dl>
      ) : null}
      {report.note ? (
        <p className="text-sm text-muted-foreground wrap-anywhere">{report.note}</p>
      ) : null}
      {report.groups.map((group, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the groups of a report never reorder
        <section key={index} aria-label={group.label ?? "Items"}>
          {group.label ? (
            <h4 data-k3-group>
              <i data-k3-tone-dot={group.tone ?? "muted"} />
              {group.label}
            </h4>
          ) : null}
          <ul>
            {group.rows.map((row, at) => (
              // oxlint-disable-next-line react/no-array-index-key -- the rows of a report never reorder
              <Row key={at} row={row} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
