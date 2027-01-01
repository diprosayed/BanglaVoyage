# Live conditions and safety

Destination and district detail pages retrieve weather through Express, using catalogue coordinates (not a user's location). The service uses Open-Meteo's five-day weather forecast, in Bangladesh local time, and queries a three-day marine forecast for coastal beach destinations when available. Public model output is cached for 15 minutes; failed lookups cool down for one minute. No database migration, API key or new package is needed for non-commercial use under the provider's terms. Review [Open-Meteo terms](https://open-meteo.com/en/terms) before commercial use.

- Weather includes current model temperature, feels-like temperature, humidity and wind, daily lows/highs, precipitation probability and gusts.
- Existing catalogue `bestTime` fields provide the seasonal recommendation.
- Planning cautions flag model daily rain ≥40 mm, gusts ≥50 km/h, thunderstorms, and modeled offshore waves ≥2 m. They are not official thresholds, flood or cyclone predictions, or navigation advice.
- Official alert status is explicitly **not automatically verified**. Links to BMD, FFWC and BIWTA let travelers check current notices, including flood, cyclone and maritime warnings. No official warning feed is integrated; a missing caution is not evidence that travel is safe.
- Marine ranges are model estimates relative to mean sea level, not exact local tide times or tide alerts. Missing model data is shown as unavailable.
- Maps → Emergency contacts allows selecting any of the 64 districts. Markers use existing district centres, **not** exact hospital, police or dispatch locations. The call button uses Bangladesh's national emergency number 999. Existing district catalogue contact text is shown with a verification reminder for other numbers.
- The public endpoints are `GET /api/destinations/:id/conditions` and `GET /api/districts/:id/conditions`. Unknown or unpublished catalogue IDs are rejected. Provider failures return a response with null forecast data so travel advice and official links remain accessible.
- Express hosting must have outbound HTTPS access to Open-Meteo. A static-only deployment cannot serve these API routes.

Validate with `npm test`, `npm run lint`, `npm run build`, `npm run test:backend`, and `npm run test:integration`.
