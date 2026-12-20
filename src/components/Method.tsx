import {
  AIR_BANDS,
  AQI_BASICS_SOURCE,
  EPA_SCHOOLS_SOURCE,
  EPA_SYMPTOMS,
  GHSA_SOURCE,
  HEAT_BANDS,
} from '../lib/guidance'
import { VerdictPill } from './Hours'

const METHOD_SOURCES = [
  { title: 'Open-Meteo weather forecast API (temperature, humidity, dew point, pressure, wind, sunlight)', url: 'https://open-meteo.com/en/docs' },
  { title: 'Open-Meteo air quality API (U.S. AQI from the CAMS forecast)', url: 'https://open-meteo.com/en/docs/air-quality-api' },
  { title: 'Dimiceli and Piltz, Estimation of Black Globe Temperature for Calculation of the WBGT Index (NWS Tulsa)', url: 'https://www.weather.gov/media/tsa/pdf/WBGTpaper2.pdf' },
  { title: 'Stull (2011), Wet-Bulb Temperature from Relative Humidity and Air Temperature', url: 'https://doi.org/10.1175/JAMC-D-11-0143.1' },
  { title: 'State Climate Office of North Carolina, Verification of WBGT for the NC ECONet (checks the same two formulas against real sensors)', url: 'https://econet.climate.ncsu.edu/wp-content/uploads/2021/05/WBGT.pdf' },
  { title: 'FAO-56, chapter 3, equation 47 (wind at 10 m to wind at 2 m)', url: 'https://www.fao.org/4/x0490e/x0490e07.htm' },
]

export function HonestyNote() {
  return (
    <p className="honesty">
      <strong>These are estimates, not measurements.</strong> Heat and air values come from forecast models.
      They do not replace an on-site WBGT meter, an athletic trainer, or your school or district policy.
      This app does not check for lightning or storms.
    </p>
  )
}

export function Method() {
  return (
    <section className="method" aria-labelledby="method-h">
      <h2 id="method-h">How the verdict works</h2>
      <ol className="steps">
        <li>We get the hourly forecast for your spot from Open-Meteo: air temperature, humidity, dew point, pressure, wind, and sunlight, plus the U.S. Air Quality Index.</li>
        <li>Open-Meteo does not forecast WBGT (wet bulb globe temperature), the heat number coaches use. We estimate it with a National Weather Service formula for the black globe and a published wet bulb formula. Forecast wind at 10 m is scaled down to 2 m, where players are.</li>
        <li>We place each hour's WBGT in the Georgia High School Association heat table, and each hour's AQI in the EPA guidance for schools.</li>
        <li>The stricter of the two decides the hour: GO, MODIFY, or MOVE INDOORS.</li>
      </ol>

      <h3>Heat: GHSA WBGT table</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th scope="col">WBGT (°F)</th><th scope="col">Verdict</th><th scope="col">GHSA guidance (word for word)</th></tr>
          </thead>
          <tbody>
            {Object.values(HEAT_BANDS).map((b) => (
              <tr key={b.level}>
                <th scope="row">{b.range}</th>
                <td><VerdictPill verdict={b.verdict} /></td>
                <td>{b.quote}{b.football && <span className="football"> {b.football}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cite">
        Source: <a href={GHSA_SOURCE.url} target="_blank" rel="noreferrer">{GHSA_SOURCE.title}</a>. GHSA writes this
        table for practices and conditioning in Georgia. Other states use their own tables, so check yours.
      </p>

      <h3>Air: EPA guidance for schools</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th scope="col">AQI</th><th scope="col">Verdict</th><th scope="col">EPA guidance (word for word)</th></tr>
          </thead>
          <tbody>
            {Object.values(AIR_BANDS).map((b) => (
              <tr key={b.level}>
                <th scope="row">{b.range}<span className="cat">{b.label}</span></th>
                <td><VerdictPill verdict={b.verdict} /></td>
                <td>{b.quote.join(' ')}{b.note && <span className="football"> ({b.note})</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cite">
        Sources: <a href={EPA_SCHOOLS_SOURCE.url} target="_blank" rel="noreferrer">{EPA_SCHOOLS_SOURCE.title}</a>, and AQI
        ranges from <a href={AQI_BASICS_SOURCE.url} target="_blank" rel="noreferrer">{AQI_BASICS_SOURCE.title}</a>.
      </p>
      <p className="cite"><strong>Watch for symptoms.</strong> {EPA_SYMPTOMS}</p>

      <h3>Limits</h3>
      <ul className="limits">
        <li>WBGT here is an estimate from forecast weather. When fed measured weather, this pair of formulas was usually within about 1°C (about 2°F) of real WBGT sensors in a North Carolina test, with the biggest misses in strong midday sun. Forecast weather adds its own error. Shade, turf, pavement, and local wind can change things a lot.</li>
        <li>Outside Europe, air quality comes from the CAMS global forecast, which uses grid squares about 45 km wide and 3 hour steps. It can miss a nearby wildfire, a busy road, or a local inversion. Particle AQI uses a 24 hour rolling average, so it moves slowly.</li>
        <li>Georgia's rule (GHSA 2.67) requires a scientifically approved WBGT instrument at practice. Use a real meter on site, and use this app to plan ahead.</li>
        <li>No lightning, storm, or cold weather checks.</li>
      </ul>

      <h3>Sources for the data and formulas</h3>
      <ul className="sources">
        {METHOD_SOURCES.map((s) => (
          <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>
        ))}
      </ul>
    </section>
  )
}
