import { Fragment } from 'react';
import type { SourceFailure } from './data/request';
import { IMGW_API_DOCS_URL, IMGW_WARNINGS_URL } from './links';
import {
  formatWarningEndCompact,
  formatWarningMoment,
  formatWarningRangeCompact,
  splitWarningAltitudeRestrictions,
} from './warnings/format';
import { describeWarningsFailure } from './warnings/presentation';
import {
  getWarningValidity,
  isWarningsSnapshotStale,
  partitionWarnings,
} from './warnings/select';
import { getWarningLead, type WarningLead } from './warnings/summary';
import type { OfficialWarning, WarningsSnapshot } from './warnings/types';
import {
  formatObservedAtWithZoneQualifier,
  formatObservedTimestamp,
  isSameWarsawDay,
} from './weather/format';

interface WarningsPanelProps {
  snapshot: WarningsSnapshot | null;
  failure: SourceFailure | null;
  isBusy: boolean;
  now: number;
  retryNote: string | null;
}

function RetryNote({ note }: { note: string | null }) {
  if (note === null) {
    return null;
  }
  return (
    <p className="retry-note" id="retry-note-warnings">
      {note}
    </p>
  );
}

function OfficialWarningsLink() {
  return (
    <a
      className="warnings-official-link"
      href={IMGW_WARNINGS_URL}
      target="_blank"
      rel="noopener noreferrer"
    >
      Oficjalne ostrzeżenia IMGW
      <span aria-hidden="true"> ↗</span>
      <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
    </a>
  );
}

function WarningsSourceLinks() {
  return (
    <p className="source-links warnings-source">
      <span>Źródło: </span>
      <a href={IMGW_API_DOCS_URL} target="_blank" rel="noopener noreferrer">
        IMGW-PIB (dane przetworzone, TERYT 2461)
        <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
      </a>
      <span> · </span>
      <OfficialWarningsLink />
    </p>
  );
}

function CheckedAt({
  checkedAtMs,
  now,
}: {
  checkedAtMs: number;
  now: number;
}) {
  const checkedAtSeconds = Math.floor(checkedAtMs / 1000);
  return (
    <p className="warnings-checked">
      <span>Sprawdzono</span>{' '}
      <time dateTime={new Date(checkedAtMs).toISOString()}>
        {formatObservedTimestamp(checkedAtSeconds, now)}
      </time>
      {!isSameWarsawDay(checkedAtSeconds, now) ? null : (
        <span className="visually-hidden">
          {`, pełny czas sprawdzenia: ${formatObservedAtWithZoneQualifier(checkedAtSeconds)}`}
        </span>
      )}
    </p>
  );
}

function WarningText({ text }: { text: string }) {
  return (
    <>
      {splitWarningAltitudeRestrictions(text).map((segment, index) =>
        segment.isRestriction ? (
          <strong className="warning-altitude-restriction" key={index}>
            {segment.text}
          </strong>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function WarningLeadText({ lead }: { lead: WarningLead }) {
  if (lead.kind === 'verbatim') {
    return <WarningText text={lead.text} />;
  }
  return (
    <>
      {lead.segments.map((segment, index) => (
        <Fragment key={index}>
          {index > 0 ? ' ' : null}
          {segment.isRestriction ? (
            <strong className="warning-altitude-restriction">
              {segment.text}
            </strong>
          ) : (
            segment.text
          )}
        </Fragment>
      ))}
    </>
  );
}

function WarningCard({
  warning,
  nowMs,
}: {
  warning: OfficialWarning;
  nowMs: number;
}) {
  const isUpcoming = getWarningValidity(warning, nowMs) === 'upcoming';
  const lead = getWarningLead(warning.text);
  const comment = warning.comment?.trim() ?? '';
  const hasMeaningfulComment =
    comment.length > 0 && !/^brak\.?$/i.test(comment);
  const validityText = isUpcoming
    ? formatWarningRangeCompact(warning.startsAtMs, warning.endsAtMs, nowMs)
    : `do ${formatWarningEndCompact(warning.endsAtMs, nowMs)}`;
  const detailsLabel =
    lead.kind === 'concise'
      ? 'Pełna treść ostrzeżenia IMGW'
      : 'Terminy i źródło';
  const office = warning.office?.trim() ?? '';

  return (
    <li
      className={`warning-card${isUpcoming ? ' warning-card--upcoming' : ''}`}
      data-severity={warning.severity}
    >
      <div className="warning-card-header">
        <h3 className="warning-title">{warning.event}</h3>
        <span className="warning-severity">Stopień {warning.severity}</span>
      </div>

      <p className="warning-lead">
        <WarningLeadText lead={lead} />
      </p>

      {hasMeaningfulComment ? (
        <p className="warning-comment">
          <WarningText text={comment} />
        </p>
      ) : null}

      <p className="warning-meta">
        <span className="warning-area">Obszar: Bielsko-Biała</span>
        <span className="warning-when">
          {isUpcoming ? (
            <>
              <span className="warning-status">Nadchodzące</span>
              <span aria-hidden="true"> · </span>
              <span className="visually-hidden">, </span>
              <strong className="warning-validity">{validityText}</strong>
            </>
          ) : (
            <strong className="warning-validity">
              Obowiązuje {validityText}
            </strong>
          )}
        </span>
      </p>

      <details className="warning-details">
        <summary>
          <span>{detailsLabel}</span>
          <span className="visually-hidden"> — {warning.event}</span>
        </summary>
        <div className="warning-details-body">
          {lead.kind === 'concise' ? (
            <p className="warning-text">
              <WarningText text={warning.text} />
            </p>
          ) : null}
          <p className="warning-dates">
            <span>Obowiązuje od </span>
            <time dateTime={new Date(warning.startsAtMs).toISOString()}>
              {formatWarningMoment(warning.startsAtMs)}
            </time>
            <span> do </span>
            <time dateTime={new Date(warning.endsAtMs).toISOString()}>
              {formatWarningMoment(warning.endsAtMs)}
            </time>
            {warning.probabilityPercent !== null ? (
              <span className="warning-probability">
                {' '}
                · Prawdopodobieństwo: {warning.probabilityPercent}%
              </span>
            ) : null}
          </p>
          {warning.publishedAtMs !== null || office.length > 0 ? (
            <p className="warning-published">
              {warning.publishedAtMs !== null ? (
                <>
                  <span>Opublikowano </span>
                  <time dateTime={new Date(warning.publishedAtMs).toISOString()}>
                    {formatWarningMoment(warning.publishedAtMs)}
                  </time>
                </>
              ) : null}
              {warning.publishedAtMs !== null && office.length > 0 ? (
                <span aria-hidden="true"> · </span>
              ) : null}
              {warning.publishedAtMs !== null && office.length > 0 ? (
                <span className="visually-hidden">, </span>
              ) : null}
              {office.length > 0 ? <span>{office}</span> : null}
            </p>
          ) : null}
          <p className="warning-provenance">
            <span>Źródło: </span>
            <a href={IMGW_API_DOCS_URL} target="_blank" rel="noopener noreferrer">
              IMGW-PIB (dane przetworzone)
              <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
            </a>
            <span>
              {' '}
              · obszar administracyjny Bielsko-Biała (TERYT 2461)
            </span>
          </p>
        </div>
      </details>
    </li>
  );
}

export function WarningsPanel({
  snapshot,
  failure,
  isBusy,
  now,
  retryNote,
}: WarningsPanelProps) {
  const stale = snapshot !== null && isWarningsSnapshotStale(snapshot, now);
  const partitions =
    snapshot === null ? null : partitionWarnings(snapshot.warnings, now);
  const hasWarnings =
    partitions !== null &&
    (partitions.active.length > 0 || partitions.upcoming.length > 0);

  const quietFresh =
    snapshot !== null &&
    failure === null &&
    !stale &&
    partitions !== null &&
    !hasWarnings;
  const loading = snapshot === null && failure === null;
  const compact = quietFresh || loading;
  const confirmedUnavailable = stale || failure !== null;

  return (
    <section
      className={`warnings${hasWarnings ? ' warnings--active' : ''}${compact ? ' warnings--compact' : ''}`}
      aria-labelledby="warnings-heading"
      aria-busy={snapshot === null && isBusy ? true : undefined}
    >
      {compact ? (
        <h2 className="visually-hidden" id="warnings-heading">
          Ostrzeżenia IMGW
        </h2>
      ) : (
        <div className="section-heading-row warnings-heading-row">
          <h2 className="section-heading warnings-heading" id="warnings-heading">
            Ostrzeżenia IMGW
          </h2>
          <span className="section-tag">obszar administracyjny</span>
        </div>
      )}

      {snapshot === null ? (
        failure === null ? (
          <p className="warnings-compact-line" aria-live="polite">
            Sprawdzanie ostrzeżeń IMGW…
          </p>
        ) : (
          <div className="section-error warnings-error">
            <p className="section-message section-message--strong">
              Nie udało się sprawdzić ostrzeżeń IMGW.
            </p>
            <p className="section-detail" role="alert">
              {describeWarningsFailure(failure)}
            </p>
            <RetryNote note={retryNote} />
            <WarningsSourceLinks />
          </div>
        )
      ) : quietFresh ? (
        <p className="warnings-compact-line">
          <span className="warnings-compact-label">Ostrzeżenia IMGW:</span> brak
          ostrzeżeń dla Bielska-Białej · sprawdzono{' '}
          <time dateTime={new Date(snapshot.checkedAtMs).toISOString()}>
            {formatObservedTimestamp(
              Math.floor(snapshot.checkedAtMs / 1000),
              now,
            )}
          </time>
          . <OfficialWarningsLink />
        </p>
      ) : (
        <>
          {failure !== null ? (
            <div className="notice notice--compact warnings-retained" role="alert">
              <p>
                <strong>Nie udało się odświeżyć ostrzeżeń IMGW.</strong>{' '}
                Widzisz dane z ostatniego sprawdzenia.{' '}
                <span className="notice-detail">
                  {describeWarningsFailure(failure)}
                </span>
              </p>
              <RetryNote note={retryNote} />
            </div>
          ) : null}

          {stale && hasWarnings ? (
            <p className="source-status warnings-stale-status" data-tone="stale">
              Sprawdzenie starsze niż 2 godz. — dane mogą być nieaktualne.
            </p>
          ) : null}

          {partitions !== null && hasWarnings ? (
            <ul className="warning-list">
              {partitions.active.map((warning) => (
                <WarningCard
                  key={warning.id}
                  warning={warning}
                  nowMs={now}
                />
              ))}
              {partitions.upcoming.map((warning) => (
                <WarningCard
                  key={warning.id}
                  warning={warning}
                  nowMs={now}
                />
              ))}
            </ul>
          ) : confirmedUnavailable ? (
            <p className="warnings-status warnings-status--stale">
              Nie można potwierdzić aktualnego stanu ostrzeżeń IMGW.
            </p>
          ) : (
            <p className="warnings-status">
              Brak ostrzeżeń IMGW dla Bielska-Białej.
            </p>
          )}

          {stale && !hasWarnings ? (
            <p className="source-status warnings-stale-status" data-tone="stale">
              Sprawdzenie starsze niż 2 godz. — dane mogą być nieaktualne.
            </p>
          ) : null}

          <div className="warnings-footer">
            <CheckedAt checkedAtMs={snapshot.checkedAtMs} now={now} />
            <p className="warnings-official">
              <OfficialWarningsLink />
            </p>
          </div>
        </>
      )}
    </section>
  );
}
