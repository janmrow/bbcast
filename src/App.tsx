import './styles.css';
import { AboutData } from './AboutData';
import { AppearanceControl } from './AppearanceControl';
import { CurrentWeather } from './CurrentWeather';
import { HourlyForecast } from './HourlyForecast';
import { BrandRidge } from './Ridge';
import { useAppearance } from './appearance';
import { getOutlookSummary } from './weather/outlook';
import { getWeatherPresentation } from './weather/presentation';
import { useWeather } from './weather/useWeather';
import { useWeatherClock } from './weather/useWeatherClock';

function App() {
  const { theme, toggleTheme } = useAppearance();
  const { snapshot, failure, isBusy, refresh, refreshOutcome } = useWeather();
  const reading = snapshot?.current ?? null;
  const retryAt = failure?.kind === 'http' ? failure.retryAtMs : null;
  const now = useWeatherClock(reading, retryAt, snapshot?.hourly ?? null);
  const presentation = getWeatherPresentation({ reading, failure, isBusy, now });
  const outlook = snapshot === null ? null : getOutlookSummary(snapshot.hourly, now);

  const handleRefresh = () => {
    if (presentation.isUnavailable) {
      return;
    }
    refresh();
  };

  return (
    <div className="page">
      <header className="masthead">
        <div className="masthead-identity">
          <BrandRidge />
          <h1 className="brand">BBcast</h1>
          <p className="location">Bielsko-Biała</p>
        </div>
        <AppearanceControl theme={theme} onToggle={toggleTheme} />
      </header>

      <main className={`layout${snapshot === null ? ' layout--single' : ''}`}>
        <CurrentWeather
          reading={reading}
          failure={failure}
          isBusy={isBusy}
          now={now}
          presentation={presentation}
          refreshOutcome={refreshOutcome}
          onRefresh={handleRefresh}
        />

        {snapshot !== null ? (
          <HourlyForecast
            hourly={snapshot.hourly}
            nowMs={now}
            outlook={outlook}
          />
        ) : null}
      </main>

      <AboutData />
    </div>
  );
}

export default App;
