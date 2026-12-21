# Clear to Play

Hour by hour, is it safe to play outside?

Clear to Play is a free web app for coaches, PE teachers, and parents. Type a school, city, or ZIP code and pick today or tomorrow. For every hour of the school day (7 am to 6 pm local time by default), the app reads the live heat and air quality forecast and gives one call:

- **GO**: normal activity with standard rest breaks
- **MODIFY**: more breaks, shorter or easier activity
- **MOVE INDOORS**: no outdoor activity

The top of the page sums up the day in one plain sentence, like "Outdoor activity is fine until 2 pm. Move indoors 2 to 5 pm because of heat." Each hour shows why it got its call and the concrete steps the official guidance asks for: rest breaks, a shorter practice, cooling supplies, and extra care for students with asthma.

Live app: https://clear-to-play-pi.vercel.app

## Why

Hot, humid practices can cause heat illness, and smoky or smoggy air can trigger asthma attacks. The official rules for both already exist, but they are written as tables of WBGT readings and AQI numbers that most coaches and parents never see in the moment. Clear to Play turns the forecast into a plan for the day, so a coach can move practice to the morning before the heat peaks, and a PE teacher can bring a class indoors on a smoke day.

It fits two hackathon themes: **air pollution** (AQI from fine particles, ozone, and other pollutants, mapped to EPA school guidance) and **climate adaptation** (planning around extreme heat with a published WBGT table).

## Features

- Search by city, "City, State", 5 digit ZIP code, or school name
- Today or tomorrow, with adjustable school day hours
- A color and shape coded timeline (circle for GO, triangle for MODIFY, square for MOVE INDOORS, so color is not the only cue)
- An hour card for every hour, with the estimated WBGT, AQI, air temperature, the reason, plain steps, and the guidance quoted word for word
- For today, past hours are dimmed and the summary covers only the hours left
- A shareable link (`?q=...&d=today` or `&d=tomorrow`, plus the exact place picked)
- A print-friendly daily card for a clipboard or the gym door
- An AI message writer: turns the day's plan into a short message for families or the team, in 11 languages, with a check that the message keeps every time block and adds no new numbers (see below)
- Works on phones first, with no sign in and no tracking scripts

## How the verdict is computed

1. **Forecast.** The app asks Open-Meteo for the hourly forecast at the chosen spot: air temperature, relative humidity, dew point, surface pressure, 10 m wind, direct normal sunlight, and diffuse sunlight. It also asks Open-Meteo's air quality API for the U.S. AQI, overall and per pollutant.
2. **Heat (WBGT estimate).** Open-Meteo does not forecast WBGT (wet bulb globe temperature), so we estimate it with published formulas:
   - Outdoor WBGT = 0.7 x wet bulb + 0.2 x globe + 0.1 x air temperature (the OSHA formula, as quoted by the NWS paper below).
   - Black globe temperature from Dimiceli and Piltz, National Weather Service Tulsa: `Tg = (B + C Ta + 7680000) / (C + 256000)`, with `B = S (fdb / (4 sigma cos z) + 1.2 fdif / sigma) + ea Ta^4` and `C = 0.315 u^0.58 / 5.3865e-8`. Direct sunlight on a flat surface divided by cos z is the direct normal irradiance, which Open-Meteo forecasts, so we use it directly. Wind is kept between 1 and 40 mph, the range the paper studies.
   - Wet bulb from Stull (2011). We test our code against the NCAR NCL example: 20 C and 50 percent humidity gives 13.69934 C.
   - Forecast wind is for 10 m above ground. Players and globe thermometers are about 2 m up, where wind is slower, so we scale it with the FAO-56 log wind profile (factor 0.748). Slower wind means a hotter globe, so this errs on the safe side.
3. **Heat call.** The WBGT, rounded to one decimal like the table, goes into the Georgia High School Association table below.
4. **Air call.** The hourly U.S. AQI goes into the EPA guidance for schools below.
5. **Final call.** The stricter of the two wins. If both tie, the app names both causes.

All of this logic lives in `src/lib/` with the source link written next to every number.

## The AI message writer

Coaches and teachers still have to tell families and players about the plan, often in more than one language. The message writer does that step.

- **The AI never makes the call.** GO, MODIFY, and MOVE INDOORS come only from the guidance tables above. The browser sends the finished plan (time blocks, calls, causes, and the peak WBGT or AQI) to `api/notice.ts`.
- **Closed input.** The server checks every field against fixed patterns and lists (`parseNoticeRequest` in `src/lib/notice.ts`). The only free text is the place name, capped at 100 characters. The endpoint cannot be used as a general chatbot.
- **Fixed facts.** The server turns the plan into fixed English facts, plus two prewritten lines (water and light clothes for heat, the EPA asthma line for air). The model, Claude Haiku through Vercel AI Gateway, only rewords those facts into a 50 to 120 word message in the chosen language.
- **A check after the model.** `checkDraft` reads every number in the draft (including Arabic-Indic and Devanagari digits, and comma decimals) and rejects any number that is not in the facts. It also checks that every time block is still there. If the first draft fails, the server asks once more with the problems listed. If it still fails, the page shows the problems above the draft.
- **A person sends it.** The page labels it an AI draft and asks the user to compare it with the plan. Nothing is sent automatically.

Auth to AI Gateway uses the Vercel deployment's OIDC token, so no API key is in the code. The message writer was added on December 20, 2026.

## Guidance tables

### Heat: Georgia High School Association WBGT table

Source: [GHSA By-Law 2.67, Practice Policy for Heat and Humidity (2023)](https://www.ghsa.net/sites/default/files/documents/sports-medicine/HeatHumidityPolicy_2023.pdf)

| WBGT (F) | Call | GHSA guidance (word for word, all sports) |
|---|---|---|
| Under 82.0 | GO | Normal Activities - Provide at least three separate rest breaks each hour with a minimum duration of 3 minutes each during the workout. |
| 82.0 to 86.9 | MODIFY | Use discretion for intense or prolonged exercise; watch at-risk players carefully. Provide at least three separate rest breaks each hour with a minimum duration of 4 minutes each. |
| 87.0 to 89.9 | MODIFY | Maximum practice time is 2 hours. For All Sports: Provide at least four separate rest breaks each hour with a minimum duration of 4 minutes each. |
| 90.0 to 92.0 | MODIFY | Maximum practice time is 1 hour. For All Sports: There must be 20 minutes of rest breaks distributed throughout the hour of practice. |
| Over 92.0 | MOVE INDOORS | No outdoor workouts. Delay practice until a cooler WBGT level is reached. |

The app also shows the football lines from the same table, rule 2.67(g) on rest breaks in a shaded "cool zone" with unlimited water, and rule 2.67(h) on ice towels and cold tubs when WBGT is over 86. GHSA writes this table for Georgia practices. Other states use their own tables, so check yours.

### Air: EPA Air Quality and Outdoor Activity Guidance for Schools

Sources: [EPA-456/F-14-003, August 2014](https://document.airnow.gov/air-quality-and-outdoor-guidance-for-schools.pdf), and AQI ranges from [AirNow AQI Basics](https://www.airnow.gov/aqi/aqi-basics/)

| AQI | Category | Call | EPA guidance (word for word) |
|---|---|---|---|
| 0 to 50 | Good | GO | Great day to be active outside! |
| 51 to 100 | Moderate | GO | Good day to be active outside! Students who are unusually sensitive to air pollution could have symptoms. |
| 101 to 150 | Unhealthy for Sensitive Groups | MODIFY | It's OK to be active outside, especially for short activities such as recess and physical education (PE). For longer activities such as athletic practice, take more breaks and do less intense activities. Watch for symptoms and take action as needed. Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy. |
| 151 to 200 | Unhealthy | MODIFY | For all outdoor activities, take more breaks and do less intense activities. Consider moving longer or more intense activities indoors or rescheduling them to another day or time. Watch for symptoms and take action as needed. Students with asthma should follow their asthma action plans and keep their quick-relief medicine handy. |
| 201 to 300 | Very Unhealthy | MOVE INDOORS | Move all activities indoors or reschedule them to another day. |
| 301 and higher | Hazardous | MOVE INDOORS | The EPA chart stops at Very Unhealthy. Hazardous air is worse, so the app uses the same advice. |

The app also shows the EPA tips for ozone (plan outdoor time in the morning) and particles (stay away from idling buses and busy roads, and limit activity in smoke).

## Data sources

All free, no API keys, called straight from the browser.

- [Open-Meteo Forecast API](https://open-meteo.com/en/docs) for weather (CC BY 4.0)
- [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) for the U.S. AQI, from the CAMS forecasts (CC BY 4.0)
- [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api) for cities and ZIP codes
- [Photon by komoot](https://photon.komoot.io/) for school names that Open-Meteo does not list, with [Nominatim](https://nominatim.org/) as a backup if Photon is down (both use [OpenStreetMap](https://www.openstreetmap.org/copyright) data, ODbL)

Formula sources:

- Dimiceli, V. E. and Piltz, S. F., [Estimation of Black Globe Temperature for Calculation of the WBGT Index](https://www.weather.gov/media/tsa/pdf/WBGTpaper2.pdf), National Weather Service, Tulsa
- Stull, R. (2011), [Wet-Bulb Temperature from Relative Humidity and Air Temperature](https://doi.org/10.1175/JAMC-D-11-0143.1), J. Appl. Meteor. Climatol. 50, checked against the [NCAR NCL docs](https://www.ncl.ucar.edu/Document/Functions/Contributed/wetbulb_stull.shtml)
- State Climate Office of North Carolina, [Verification of WBGT for the NC ECONet](https://econet.climate.ncsu.edu/wp-content/uploads/2021/05/WBGT.pdf), which tested the same two formulas against real black globe sensors
- Allen et al. (1998), [FAO Irrigation and Drainage Paper 56, chapter 3, equation 47](https://www.fao.org/4/x0490e/x0490e07.htm), for the 10 m to 2 m wind conversion

## Limits

- **These are estimates, not measurements.** They do not replace an on-site WBGT meter, an athletic trainer, or your school or district policy. GHSA itself requires a scientifically approved WBGT instrument at practice. Use this app to plan ahead, and use a real meter on the field.
- When fed measured weather, the WBGT formulas were usually within about 1 C (about 2 F) of real sensors in the North Carolina test, with the biggest misses in strong midday sun. Forecast weather adds its own error. Shade, turf, pavement, and local wind matter a lot.
- Outside Europe, air quality comes from the CAMS global forecast, which uses grid squares about 45 km wide and 3 hour steps. It can miss a nearby fire, a busy road, or a local inversion. Particle AQI is a 24 hour rolling average, so it changes slowly.
- The app does not check for lightning, storms, or cold.
- The message writer's check catches added or dropped numbers and times, not every wording mistake, and it cannot judge a translation's tone. Read the draft before sending it.
- The heat table is Georgia's. The air guidance is national (U.S.). The app works anywhere Open-Meteo has data, but the guidance is written for U.S. schools.

## Run it locally

You need Node.js 20.19 or newer (22.12+ also works).

```bash
npm install
npm run dev        # start the dev server
npm test           # run the unit tests (Vitest)
npm run lint       # oxlint
npm run build      # typecheck and build to dist/
```

The message writer runs as a Vercel Function (`api/notice.ts`). To try it locally, link the project with `vercel link`, run `vercel env pull` to get an OIDC token, then `vercel dev`. Set `AI_GATEWAY_MODEL` to use a different model.

The tests in `src/lib/*.test.ts` check every threshold edge in both tables (for example 81.9 F vs 82.0 F, AQI 100 vs 101), the WBGT formulas against published worked examples, the summary sentences, and the shareable link parsing.

## Project layout

```
src/lib/wbgt.ts       WBGT estimate (NWS globe formula, Stull wet bulb, FAO-56 wind)
src/lib/guidance.ts   GHSA and EPA tables, word for word, with source links
src/lib/verdict.ts    hourly calls, grouping, and the summary sentence
src/lib/api.ts        Open-Meteo, Photon, and Nominatim requests, joining forecast and air data
src/lib/url.ts        shareable link state
src/lib/notice.ts     message writer rules: input checks, fixed facts, prompt, draft check
api/notice.ts         Vercel Function that calls the model and runs the draft check
src/components/       search form, timeline, hour cards, method section, print card
```

## Built during the hackathon, and credits

Started December 20, 2026 for Syntax Hacks 2026 and unihacks. Everything in this repository was written during the hackathon, starting from an empty Vite template. The git history shows the build step by step.

Built by Sriyan Bodla with help from Claude (Anthropic) AI coding tools. Claude helped write code, tests, and this README. Every guidance threshold was copied from the primary source documents linked above, not from memory.

Open-source tools and assets used:

- [React](https://react.dev/), [Vite](https://vite.dev/), [TypeScript](https://www.typescriptlang.org/), [Vitest](https://vitest.dev/), [oxlint](https://oxc.rs/)
- Fonts through [Fontsource](https://fontsource.org/): [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) by the Braille Institute, and [Fraunces](https://github.com/undercasetype/Fraunces) by Undercase Type, both under the SIL Open Font License
- Weather and air data by [Open-Meteo.com](https://open-meteo.com/), school search by [Photon](https://photon.komoot.io/) and [Nominatim](https://nominatim.org/) with data from OpenStreetMap contributors
