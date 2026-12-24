import type { SourceFailure } from './data/request';
import {
  IMGW_API_DOCS_URL,
  IMGW_WARNINGS_URL,
} from './links';
import { formatWarningMoment, splitWarningAltitudeRestrictions } from './warnings/format';
import { describeWarningsFailure } from './warnings/presentation';
import {
  getWarningValidity,
  isWarningsSnapshotStale,
  partitionWarnings,
} from './warnings/select';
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

function WarningsSourceLinks() {
  return (
    <p className="source-links warnings-source">
      <span>Źródło: </span>
      <a
        href={IMGW_API_DOCS_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        IMGW-PIB (dane przetworzone, TERYT 2461)
        <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
      </a>
      <span> · </span>
      <a
        href={IMGW_WARNINGS_URL}
        target="_blank"
        rel="noopener noreferrer"
      >
        Oficjalne ostrzeżenia IMGW
        <span className="visually-hidden"> (otwiera się w nowej karcie)</span>
      </a>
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
          <mark className="warning-altitude-restriction" key={index}>
            {segment.text}
          </mark>
        ) : (
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  );
}

function WarningCard({
  warning,
  nowMs,
  stale,
}: {
  warning: OfficialWarning;
  nowMs: number;
  stale: boolean;
}) {
  const isUpcoming = getWarningValidity(warning, nowMs) === 'upcoming';
  return (
    <li
      className={`warning-card${isUpcoming ? ' warning-card--upcoming' : ''}`}
      data-severity={warning.severity}
    >
      <div className="warning-card-header">
        <h3 className="warning-title">{warning.event}</h3>
        <span className="warning-severity">
          Stopień {warning.severity}
        </span>
      </div>
      <p className="warning-meta">
        <span className="warning-status">
          {isUpcoming ? 'Nadchodzące' : 'Obowiązuje teraz'}
        </span>
        <span aria-hidden="true"> · </span>
        <span className="warning-area">Obszar: Bielsko-Biała</span>
      </p>
      <p className="warning-validity">
        <span>Obowiązuje od </span>
        <time dateTime={new Date(warning.startsAtMs).toISOString()}>
          {formatWarningMoment(warning.startsAtMs)}
        </time>
        <span> do </span>
        <strong>
          <time dateTime={new Date(warning.endsAtMs).toISOString()}>
            {formatWarningMoment(warning.endsAtMs)}
          </time>
        </strong>
        {warning.probabilityPercent !== null ? (
          <span className="warning-probability">
            {' '}· Prawdopodobieństwo: {warning.probabilityPercent}%
          </span>
        ) : null}
      </p>
      <p className="warning-text">
        <WarningText text={warning.text} />
      </p>
      {warning.comment !== null &&
      warning.comment.trim().length > 0 &&
      !/^brak\.?$/i.test(warning.comment.trim()) ? (
        <p className="warning-comment">
          <WarningText text={warning.comment} />
        </p>
      ) : null}
      {stale ? (
        <p className="warning-stale-note">Dane mogą być nieaktualne.</p>
      ) : null}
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
  const stale =
    snapshot !== null && isWarningsSnapshotStale(snapshot, now);
  const partitions =
    snapshot === null
      ? null
      : partitionWarnings(snapshot.warnings, now);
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
          .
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

          {partitions !== null && hasWarnings ? (
            <ul className="warning-list">
              {partitions.active.map((warning) => (
                <WarningCard
                  key={warning.id}
                  warning={warning}
                  nowMs={now}
                  stale={stale}
                />
              ))}
              {partitions.upcoming.map((warning) => (
                <WarningCard
                  key={warning.id}
                  warning={warning}
                  nowMs={now}
                  stale={stale}
                />
              ))}
            </ul>
          ) : stale || failure !== null ? (
            <p className="warnings-status warnings-status--stale">
              Nie można potwierdzić aktualnego stanu ostrzeżeń IMGW.
            </p>
          ) : (
            <p className="warnings-status">
              Brak ostrzeżeń IMGW dla Bielska-Białej.
            </p>
          )}

          {stale ? (
            <p className="source-status warnings-stale-status" data-tone="stale">
              Sprawdzenie starsze niż 2 godz. — dane mogą być nieaktualne.
            </p>
          ) : null}

          <div className="warnings-footer">
            <CheckedAt checkedAtMs={snapshot.checkedAtMs} now={now} />
            <WarningsSourceLinks />
          </div>
        </>
      )}
    </section>
  );
}
