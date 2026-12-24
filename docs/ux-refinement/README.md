# UX refinement screenshots

Deterministic captures use mocked providers and the fixed clock `15 January 2026, 12:35 Europe/Warsaw` (no live weather data or wall-clock dependence). City-centre forecast: `5.4°C`, `Umiarkowana mżawka`; tomorrow: `16 stycznia`, `Umiarkowana mżawka`, min `3.3°C`, max `5.1°C`; air quality: EAQI `40 · Zadowalająca`, PM2.5 `15.1 µg/m³`, PM10 `21.1 µg/m³`.

## Warning-summary follow-up regression scenario

Exact official warning:

`Prognozowane są opady śniegu, okresami o natężeniu umiarkowanym, powodujące na obszarach położonych powyżej 700 m n.p.m. przyrost pokrywy śnieżnej o 20 cm do 30 cm.`

Card event `Intensywne opady śniegu · Stopień 2`, active until tomorrow 14:00. The concise lead is `Przyrost pokrywy śnieżnej o 20–30 cm, na obszarach położonych powyżej 700 m n.p.m.`, with the altitude restriction emphasised and the complete original official text available under `Pełna treść ostrzeżenia IMGW`. The mobile hierarchy is warnings → current → next hours/radar → tomorrow → air quality → `O danych`; desktop keeps the same reading order in its two-column layout. Verified document widths equal viewport widths at 390 and 1440 (no horizontal overflow).

Files:

- `mobile-390-regression-light-full.png` and `mobile-390-regression-dark-full.png`: full-page mobile captures at 390×844 showing the warning card and complete section hierarchy.
- `desktop-1440-regression-light-full.png` and `desktop-1440-regression-dark-full.png`: full-page desktop captures at 1440×900 in both themes.

## Initial UX refinement captures (earlier revision)

These earlier before/after and desktop captures documented the initial hierarchy refinement. The warning example in those historical images used the earlier `20–30 cm śniegu, ...` lead wording, superseded by the explicit-source-template lead above; they remain available as visual comparison for the overall layout direction.

- `mobile-390-elevation-light-before-after.png` and `mobile-390-elevation-dark-before-after.png`: first-viewport comparison at 390×844 before and after the initial refinement.
- `desktop-1440-elevation-light-after.png` and `desktop-1440-elevation-dark-after.png`: complete desktop composition at 1440×900 in both themes.

Additional local verification evidence (expanded details, multiple long warnings, 320/430 widths, DST rows, failure/stale states and 200% text) is kept in the ignored `evidence.local/ux-refinement/` workspace and is not part of the application bundle.
