import { useEffect, useRef, useState } from 'react';
import './styles.css';
import { AboutData } from './AboutData';
import { AirQuality } from './AirQuality';
import { AppearanceControl } from './AppearanceControl';
import { CurrentWeather } from './CurrentWeather';
import { HourlyForecast } from './HourlyForecast';
import { TomorrowForecast } from './TomorrowForecast';
import { WarningsPanel } from './WarningsPanel';
import type { AirQualitySnapshot } from './air/types';
import { getAirQualityStaleAtMs } from './air/freshness';
import { useAirQuality } from './air/useAirQuality';
import { getNextWarsawMidnightMs } from './data/warsawTime';
import { getSourceRetryAtMs, getSourceRetryNote } from './data/retry';
import type { RemoteRefreshResult } from './data/useRemoteResource';
import { BrandRidge } from './Ridge';
import { useAppearance } from './appearance';
import { getOutlookSummary } from './weather/outlook';
import { getWeatherPresentation } from './weather/presentation';
import { getRefreshOutcome } from './weather/refresh';
import type { WeatherSnapshot } from './weather/types';
import { useWeather, REFRESH_FEEDBACK_DURATION_MS } from './weather/useWeather';
import { useWeatherClock } from './weather/useWeatherClock';
import {
  getNextWarningBoundaryMs,
  getWarningsStaleAtMs,
} from './warnings/select';
import type { WarningsSnapshot } from './warnings/types';
import { useWarnings } from './warnings/useWarnings';

function summarizeRefresh(
  weather: RemoteRefreshResult<WeatherSnapshot>,
  airQuality: RemoteRefreshResult<AirQualitySnapshot>,
  warnings: RemoteRefreshResult<WarningsSnapshot>,
): string | null {
  const results = [weather, airQuality, warnings];
  const attempted = results.filter((result) => result.status !== 'skipped');
  if (attempted.length === 0) {
    return null;
  }

  const failed = attempted.filter((result) => result.status === 'failure');
  if (failed.length > 0) {
    // Never imply a complete refresh when any source failed; each source's
    // own notice identifies the failed request while this compact feedback stays
    // one line and clears on its usual schedule.
    return failed.length < attempted.length ? 'Odświeżono część danych.' : null;
  }

  if (attempted.length < results.length) {
    return 'Sprawdzono dostępne dane.';
  }

  if (weather.status === 'success' && weather.previous !== null) {
    const outcome = getRefreshOutcome(weather.previous, weather.snapshot);
    if (outcome === 'newer-reading') {
      return 'Pobrano nowszy odczyt.';
    }
  }
  return 'Sprawdzono dane.';
}

function App() {
  const { theme, toggleTheme } = useAppearance();
  const weather = useWeather();
  const airQuality = useAirQuality();
  const warnings = useWarnings();

  const [refreshFeedback, setRefreshFeedback] = useState<string | null>(null);
  const feedbackIdRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);
  const refreshRunRef = useRef(0);

  const clearFeedbackTimer = () => {
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = null;
    }
  };

  const showRefreshFeedback = (text: string) => {
    clearFeedbackTimer();
    const feedbackId = ++feedbackIdRef.current;
    setRefreshFeedback(text);
    feedbackTimerRef.current = window.setTimeout(() => {
      if (feedbackIdRef.current === feedbackId) {
        setRefreshFeedback(null);
        feedbackTimerRef.current = null;
      }
    }, REFRESH_FEEDBACK_DURATION_MS);
  };

  useEffect(
    () => () => {
      refreshRunRef.current += 1;
      feedbackIdRef.current += 1;
      clearFeedbackTimer();
    },
    [],
  );

  const weatherRetryAt = getSourceRetryAtMs(weather.failure);
  const airRetryAt = getSourceRetryAtMs(airQuality.failure);
  const warningsRetryAt = getSourceRetryAtMs(warnings.failure);

  const now = useWeatherClock(
    weather.snapshot?.current ?? null,
    weatherRetryAt,
    weather.snapshot?.hourly ?? null,
    [
      airRetryAt,
      warningsRetryAt,
      airQuality.snapshot === null
        ? null
        : getAirQualityStaleAtMs(airQuality.snapshot),
      warnings.snapshot === null
        ? null
        : getWarningsStaleAtMs(warnings.snapshot),
      warnings.snapshot === null
        ? null
        : getNextWarningBoundaryMs(warnings.snapshot.warnings, Date.now()),
      getNextWarsawMidnightMs(Date.now()),
    ],
  );

  const reading = weather.snapshot?.current ?? null;
  const presentation = getWeatherPresentation({
    reading,
    failure: weather.failure,
    isBusy: weather.isBusy,
    now,
  });
  const outlook =
    weather.snapshot === null
      ? null
      : getOutlookSummary(weather.snapshot.hourly, now);

  const airRetryNote = getSourceRetryNote(airQuality.failure, now);
  const warningsRetryNote = getSourceRetryNote(warnings.failure, now);
  const refreshBusy = weather.isBusy || airQuality.isBusy || warnings.isBusy;
  const allCoolingDown = [weatherRetryAt, airRetryAt, warningsRetryAt].every(
    (retryAt) => retryAt !== null && now < retryAt,
  );
  const refreshDisabled = refreshBusy || allCoolingDown;
  const refreshDescribedBy =
    [
      presentation.retryNote !== null ? 'retry-note' : null,
      airRetryNote !== null ? 'retry-note-air' : null,
      warningsRetryNote !== null ? 'retry-note-warnings' : null,
    ]
      .filter((id): id is string => id !== null)
      .join(' ') || undefined;

  const handleRefresh = () => {
    if (refreshDisabled) {
      return;
    }

    const runId = ++refreshRunRef.current;
    feedbackIdRef.current += 1;
    clearFeedbackTimer();
    setRefreshFeedback(null);

    void Promise.all([
      weather.refresh(),
      airQuality.refresh(),
      warnings.refresh(),
    ]).then(([weatherResult, airResult, warningsResult]) => {
      if (runId !== refreshRunRef.current) {
        return;
      }
      const feedback = summarizeRefresh(
        weatherResult,
        airResult,
        warningsResult,
      );
      if (feedback !== null) {
        showRefreshFeedback(feedback);
      }
    });
  };

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead-identity">
          <BrandRidge />
          <h1 className="brand">BBcast</h1>
          <p className="location">Bielsko-Biała</p>
          <span className="location-scope">prognoza: centrum</span>
        </div>
        <AppearanceControl theme={theme} onToggle={toggleTheme} />
      </header>

      <WarningsPanel
        snapshot={warnings.snapshot}
        failure={warnings.failure}
        isBusy={warnings.isBusy}
        now={now}
        retryNote={warningsRetryNote}
      />

      <main className={`layout${weather.snapshot === null ? ' layout--single' : ''}`}>
        <CurrentWeather
          reading={reading}
          failure={weather.failure}
          refreshBusy={refreshBusy}
          refreshDisabled={refreshDisabled}
          refreshDescribedBy={refreshDescribedBy}
          now={now}
          presentation={presentation}
          refreshFeedback={refreshFeedback}
          onRefresh={handleRefresh}
        />

        {weather.snapshot !== null || weather.failure !== null ? (
          <HourlyForecast
            hourly={weather.snapshot?.hourly ?? null}
            nowMs={now}
            outlook={outlook}
          />
        ) : null}

        {weather.snapshot !== null ? (
          <TomorrowForecast daily={weather.snapshot.daily} nowMs={now} />
        ) : null}

        <AirQuality
          snapshot={airQuality.snapshot}
          failure={airQuality.failure}
          isBusy={airQuality.isBusy}
          now={now}
          retryNote={airRetryNote}
        />
      </main>

      <AboutData />
    </div>
  );
}

export default App;
