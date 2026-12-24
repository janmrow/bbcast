# UX refinement screenshots

Representative deterministic captures from the UX clarity milestone, using mocked providers and the fixed clock `15 January 2026, 12:35 Europe/Warsaw` (no live weather data or wall-clock dependence):

- elevation-qualified IMGW warning: `Intensywne opady śniegu · Stopień 2`, `20–30 cm śniegu, na obszarach położonych powyżej 700 m n.p.m.`, active until tomorrow 14:00;
- city-centre forecast: `5.4°C`, `Umiarkowana mżawka`;
- tomorrow: `16 stycznia`, `Umiarkowana mżawka`, min `3.3°C`, max `5.1°C`;
- air quality: EAQI `40 · Zadowalająca`, PM2.5 `15.1 µg/m³`, PM10 `21.1 µg/m³`.

Files:

- `mobile-390-elevation-light-before-after.png` and `mobile-390-elevation-dark-before-after.png`: first-viewport comparison at 390×844 before and after the refinement.
- `desktop-1440-elevation-light-after.png` and `desktop-1440-elevation-dark-after.png`: complete desktop composition at 1440×900 viewport width in both themes.

Additional local verification evidence (expanded details, two long warnings, 320/430 widths, DST rows, failure/stale states and 200% text) is kept in the ignored `evidence.local/ux-refinement/` workspace and is not part of the application bundle.
