/*
 * flowatt-card — wandtablet-dashboard (energie, auto, prijzen, agenda, licht)
 * Eén bestand, geen dependencies. Laden als resource: /local/flowatt/flowatt-card.js
 * Gebruik:  type: custom:flowatt-card   (alle entiteiten hebben defaults, overschrijfbaar)
 */
const FW_VERSION = "0.5.0";

const FW_DEFAULTS = {
  sections: ["header", "flow", "car", "solar", "prices", "usage", "water", "gas"],
  show_footer: true,
  // kleuren: vaste set (regie, nacht, grafiet, licht, ha), "auto" (volgt HA licht/donker),
  // "zon" (dag/nacht via sun.sun) of een entiteit (input_select met setnaam, of aan/uit = nacht/dag)
  theme: "regie", theme_day: "licht", theme_night: "nacht",
  colors: {},                    // eigen kleuren, bv. { green: "#00c853" } of per set { licht: { green: ... } }
  title: "Energie",
  title_accent: "Regie",
  subtitle: "Slimme energie, optimaal in balans",
  weather: null,                 // leeg = eerste weather.* entiteit
  battery_name: "Thuisaccu",     // titel accu-popup
  irradiance_source: "",         // onderschrift instralingstegel
  // vermogen (kW)
  pv_power: null, grid_power: null, battery_power: null, battery_soc: null,
  load_power: null, ems_mode: null,
  // auto / laden
  car_name: "Auto", car_model: "", car_image_entity: null, car_image: null,
  car_vehicle: null,             // evcc-voertuigkeuze (select.evcc_<laadpunt>_vehicle_name): naam volgt de auto aan de lader
  car_color: "",                 // kleur voor de automatische foto (bv. blue, white, grey)
  car_soc: null, car_range: null, car_fuel_range: null, charge_power: null,
  charging: null, connected: null, plan_end: null, plan_time: null,
  session_energy: null, session_price: null, evcc_mode: null,
  // prijzen & prognose
  price: null, solar_forecast: null, solar_today: null, pv_today: null,
  solar_remaining: null, solar_tomorrow: null, irradiance: null,
  gas_stat: null, outside_temp: null,
  // verbruik vandaag
  // dagtotalen en kosten komen uit de Energie-statistieken (zoals de Energie-tab);
  // de losse sensoren hieronder zijn alleen terugval, of met today_from_sensors: true
  today_from_sensors: false,
  grid_import_today: null, grid_export_today: null, power_cost_today: null,
  power_balance_today: null, gas_today: null, gas_price: null, gas_price_tomorrow: null,
  standby_power: null, consumers_max: 30, consumers: [],
  // water
  water_today: null, water_flow: null, water_price: null, water_stat: null,
  // accu-details
  running_state: null, soh: null, cell_temp: null, pcs_temp: null, grid_status: null,
  load_today: null, batt_in_today: null, batt_out_today: null,
  acc_pv: null, acc_load: null, acc_grid_in: null, acc_grid_out: null,
  acc_batt_in: null, acc_batt_out: null,
  pv_max: 5,
  // verwarmingsadvies: gas (cv-ketel) of warmtepomp/airco, op basis van stroom- en gasprijs
  heat_advice: false, heat_pump_name: "Airco",
  gas_efficiency: 0.9,           // rendement cv-ketel (0-1)
  gas_kwh_per_m3: 9.77,          // energie-inhoud aardgas (bovenwaarde)
  cop_at_5: 3, cop_slope: 0.08,  // geschatte COP bij 5 °C buiten, en verandering per graad
  cop_min: 1.5, cop_max: 5,
  calendars: [], calendar_days: 7, calendar_max: 4, lights: [],
};

// laad-entiteiten van de evcc-integratie (https://github.com/marq24/ha-evcc); {p} = bv. evcc_wallbox
const FW_EVCC_MAP = {
  car_soc: "sensor.{p}_vehicle_soc", car_range: "sensor.{p}_vehicle_range",
  charge_power: "sensor.{p}_charge_power", charging: "binary_sensor.{p}_charging",
  connected: "binary_sensor.{p}_connected", plan_end: "sensor.{p}_plan_projected_end",
  plan_time: "sensor.{p}_effective_plan_time", session_energy: "sensor.{p}_session_energy",
  session_price: "sensor.{p}_session_price", evcc_mode: "select.{p}_mode",
};
const FW_EVCC_LINK = "https://github.com/marq24/ha-evcc";

const FW_THEMES = {
  regie: "Regie (donkerblauw)",
  nacht: "Nacht (zwart, gedimd)",
  grafiet: "Grafiet (neutraal donker)",
  licht: "Licht",
  ha: "Volg Home Assistant-thema",
};
const FW_THEME_MODES = {
  auto: "Automatisch: licht/donker van Home Assistant",
  zon: "Automatisch: dag/nacht volgens de zon",
};

const WEATHER_ICONS = {
  "clear-night": "mdi:weather-night", cloudy: "mdi:weather-cloudy", exceptional: "mdi:alert-circle-outline",
  fog: "mdi:weather-fog", hail: "mdi:weather-hail", lightning: "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy", partlycloudy: "mdi:weather-partly-cloudy",
  pouring: "mdi:weather-pouring", rainy: "mdi:weather-rainy", snowy: "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy", sunny: "mdi:weather-sunny", windy: "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

const nl = (v, d = 0) =>
  Number(v).toLocaleString("nl-NL", { minimumFractionDigits: d, maximumFractionDigits: d });
const pad = (n) => String(n).padStart(2, "0");
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const DAYS = ["zo", "ma", "di", "wo", "do", "vr", "za"];
const MONTHS = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

const d0Plus = (d0, i) => d0 + i * 900000;

class FlowattCard extends HTMLElement {
  setConfig(config) {
    this._user = { ...(config || {}) };
    this._config = { ...FW_DEFAULTS, ...this._user };
    this._built = false;
    this._priceKey = this._solarKey = this._gasKey = this._waterKey = this._skKey = null;
    this._useT = 0;
    this._colKey = null;
    this._applyTheme();
    if (this._hass) { this._build(); this._update(); }
    this._forecast = null;
    this._events = null;
  }

  static getStubConfig() { return {}; }
  static getConfigElement() { return document.createElement("flowatt-card-editor"); }
  getCardSize() { return 20; }
  getGridOptions() { return { columns: "full", rows: "auto" }; }

  set hass(hass) {
    this._hass = hass;
    this._applyEvcc();
    this._applyTheme();
    if (!this._built) this._build();
    if (!this._weatherSub && this._wid()) this._subscribeWeather();
    if (this._config.heat_advice && !this._hourSub && this._wid()) this._subscribeHourly();
    const now = Date.now();
    if (!this._lastEvents || now - this._lastEvents > 15 * 60 * 1000) {
      this._lastEvents = now;
      this._loadEvents();
    }
    if (!this._lastHist || now - this._lastHist > 5 * 60 * 1000) {
      this._lastHist = now;
      this._loadHistory();
    }
    if (!this._lastGas || now - this._lastGas > 30 * 60 * 1000) {
      this._lastGas = now;
      this._loadGas();
    }
    if (!this._pending) {
      this._pending = true;
      requestAnimationFrame(() => { this._pending = false; this._update(); });
    }
  }

  connectedCallback() {
    clearInterval(this._clock);
    this._clock = setInterval(() => this._tick(), 1000);
  }

  disconnectedCallback() {
    clearInterval(this._clock);
    if (this._weatherSub) { this._weatherSub.then((u) => u && u()).catch(() => {}); this._weatherSub = null; }
    if (this._hourSub) { this._hourSub.then((u) => u && u()).catch(() => {}); this._hourSub = null; }
  }

  // ---------- kleurthema ----------
  _themeName() {
    const c = this._config || {};
    let t = String(c.theme || "regie").trim().toLowerCase();
    if (t.includes(".")) {
      const st = String(this._st(t)?.state ?? "").trim().toLowerCase();
      t = st === "on" ? "_nacht" : st === "off" ? "_dag" : st;
    }
    if (t === "auto") t = this._hass?.themes?.darkMode ? "_nacht" : "_dag";
    else if (t === "zon") t = this._st("sun.sun")?.state === "below_horizon" ? "_nacht" : "_dag";
    if (t === "_nacht") t = String(c.theme_night || "nacht").toLowerCase();
    else if (t === "_dag") t = String(c.theme_day || "licht").toLowerCase();
    return t in FW_THEMES ? t : "regie";
  }

  _applyTheme() {
    const t = this._themeName();
    if (this.getAttribute("data-theme") !== t) this.setAttribute("data-theme", t);
    const col = this._config?.colors && typeof this._config.colors === "object" ? this._config.colors : {};
    const key = `${t}|${JSON.stringify(col)}`;
    if (key === this._colKey || !this.style) return;
    this._colKey = key;
    (this._colSet || []).forEach((k) => this.style.removeProperty(k));
    this._colSet = [];
    const put = (obj) => Object.entries(obj || {}).forEach(([k, v]) => {
      if (v === null || typeof v === "object" || !/^[a-z0-9_-]+$/i.test(k) || /[;{}<>]/.test(String(v))) return;
      const prop = `--${k.toLowerCase().replace(/_/g, "-")}`;
      this.style.setProperty(prop, String(v));
      this._colSet.push(prop);
    });
    put(col);                                         // voor alle sets
    if (col[t] && typeof col[t] === "object") put(col[t]); // alleen voor de actieve set
  }

  // ---------- helpers ----------
  _st(id) { return id ? this._hass?.states[id] : undefined; }
  _num(id) {
    const s = this._st(id);
    if (!s) return null;
    const v = parseFloat(s.state);
    return Number.isFinite(v) ? v : null;
  }
  _$(sel) { return this.shadowRoot.querySelector(sel); }
  _set(sel, txt) { const el = this._$(sel); if (el && el.textContent !== txt) el.textContent = txt; }
  _moreInfo(entityId) {
    if (!entityId) return;
    this.dispatchEvent(new CustomEvent("hass-more-info", { bubbles: true, composed: true, detail: { entityId } }));
  }
  _watt(kw) {
    if (kw === null) return "–";
    const w = Math.abs(kw * 1000);
    return w >= 10000 ? `${nl(w / 1000, 1)} kW` : `${nl(w)} W`;
  }

  _wid() {
    const w = this._config.weather, st = this._hass?.states || {};
    if (w) return st[w] ? w : null;
    return Object.keys(st).find((k) => k.startsWith("weather.")) || null;
  }

  // ---------- data ----------
  _subscribeWeather() {
    try {
      this._weatherSub = this._hass.connection.subscribeMessage(
        (msg) => { this._forecast = msg.forecast || []; this._renderWeather(); },
        { type: "weather/subscribe_forecast", forecast_type: "daily", entity_id: this._wid() }
      );
      this._weatherSub.catch(() => { this._weatherSub = null; });
    } catch (e) { this._weatherSub = null; }
  }

  _subscribeHourly() {
    try {
      this._hourSub = this._hass.connection.subscribeMessage(
        (msg) => { this._hourly = msg.forecast || []; this._heatKey = null; },
        { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: this._wid() }
      );
      this._hourSub.catch(() => { this._hourSub = null; this._hourly = []; });
    } catch (e) { this._hourSub = null; }
  }

  async _loadEvents() {
    const cals = this._config.calendars || [];
    if (!cals.length || !this._hass) return;
    const start = new Date();
    const end = new Date(start.getTime() + this._config.calendar_days * 86400000);
    const q = `start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;
    const all = [];
    await Promise.all(cals.map(async (c) => {
      try {
        const evs = await this._hass.callApi("GET", `calendars/${c}?${q}`);
        const calName = this._st(c)?.attributes.friendly_name || c;
        evs.forEach((e) => {
          const allDay = !!e.start.date;
          const s = new Date(e.start.dateTime || `${e.start.date}T00:00:00`);
          all.push({ summary: e.summary, start: s, allDay, cal: calName, loc: e.location });
        });
      } catch (e) { /* kalender niet bereikbaar */ }
    }));
    all.sort((a, b) => a.start - b.start);
    this._events = all.slice(0, this._config.calendar_max);
    this._renderEvents();
  }

  _forecastSeries() {
    // evcc solar forecast: {start_utc, deltas_in_minutes[], values[] (W)}
    const ts = this._st(this._config.solar_forecast)?.attributes?.timeseries;
    if (!ts || !ts.values) return [];
    let t = new Date(ts.start_utc).getTime();
    const out = [];
    ts.values.forEach((v, i) => {
      out.push({ t, w: v });
      t += (ts.deltas_in_minutes?.[i] ?? 15) * 60000;
    });
    return out;
  }

  // ---------- build ----------
  _build() {
    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
    const c = this._config;
    const lights = (c.lights || []).map((l, i) => `
      <button class="light" data-light="${i}">
        <span class="lname">${l.name || l.entity}</span>
        <span class="lbulb"><ha-icon icon="mdi:lightbulb"></ha-icon></span>
      </button>`).join("");

    const solo = !!c._solo;
    const _e = (t) => String(t ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    const bname = _e(c.battery_name || "Thuisaccu");
    const order = (Array.isArray(c.sections) ? c.sections : FW_DEFAULTS.sections).filter((k) => k in FW_SECTIONS);
    const showGas = c.gas !== false && (solo || order.includes("gas"));
    const SEC = {
      header: `
        <header class="panel head">
          <div class="brand">
            <div class="logo"><ha-icon icon="mdi:home-lightning-bolt-outline"></ha-icon></div>
            <div>
              <div class="title">${c.title}<span>${c.title_accent}</span></div>
              <div class="subtitle">${c.subtitle}</div>
            </div>
          </div>
          <div class="weather" id="weather"></div>
          ${c.heat_advice ? `<div class="heat" id="heatchip" data-pop="heat" role="button" tabindex="0" aria-label="Verwarmingsadvies" hidden><ha-icon id="heaticon" icon="mdi:fire"></ha-icon><div><b id="heatwhat">–</b><small id="heatsub"></small></div></div>` : ""}
          <div class="live"><span class="dot"></span>LIVE<div id="clock">--:--:--</div></div>
        </header>`,
      flow: `
        <section class="panel flow" id="flowpanel">
          <h2><ha-icon icon="mdi:flash"></ha-icon>Live energiestromen</h2>
          <div class="flowbox">
            <svg viewBox="0 0 400 300" preserveAspectRatio="none" class="flowsvg">
              <defs>
                <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
              </defs>
              ${[0, 1, 2, 3].map((i) => {
                const y = 37 + i * 75;
                return `<path class="track" d="M150 ${y} C 250 ${y}, 270 150, 335 150"/>
                        <path class="fl" id="fl${i}" filter="url(#glow)" d="M150 ${y} C 250 ${y}, 270 150, 335 150"/>`;
              }).join("")}
            </svg>
            <div class="node n0" data-more="pv_power"><ha-icon icon="mdi:solar-power-variant"></ha-icon><div><small>Zonnepanelen</small><b id="v0">–</b><small id="s0">Zonopbrengst</small></div></div>
            <div class="node n1" data-more="grid_power"><ha-icon icon="mdi:transmission-tower"></ha-icon><div><small>Net</small><b id="v1">–</b><small id="s1">–</small></div></div>
            <div class="node n2" data-pop="acc"><ha-icon id="batticon" icon="mdi:battery"></ha-icon><div><small>Thuisaccu</small><b id="v2">–</b><small id="s2">–</small></div></div>
            <div class="node n3" data-more="charge_power"><ha-icon icon="mdi:ev-station"></ha-icon><div><small>Laadpaal</small><b id="v3">–</b><small id="s3">–</small></div></div>
            <div class="house" data-pop="use"><ha-icon icon="mdi:home-outline"></ha-icon><span>HUIS</span><b id="vh">–</b></div>
          </div>
        </section>`,
      car: `
        <section class="panel car">
          <div class="carhead">
            <div class="carname"><b id="cmake"></b> <span id="cmodel"></span></div>
            <div class="modes" id="modes">
              <button data-mode="off"><ha-icon icon="mdi:power"></ha-icon>Uit</button>
              <button data-mode="smart"><ha-icon icon="mdi:brain"></ha-icon>Slim</button>
              <button data-mode="now"><ha-icon icon="mdi:flash"></ha-icon>Nu</button>
            </div>
          </div>
          <div class="evccnote" id="evccnote" hidden>Voertuig <b>${_e(c.car_vehicle)}</b> niet gevonden. Installeer de <a href="${FW_EVCC_LINK}" target="_blank" rel="noopener">evcc-integratie</a> (HACS) en kies het evcc-voertuig.</div>
          <div class="carimg"><img id="carimg" alt=""><ha-icon class="carfb" icon="mdi:car-side"></ha-icon><div class="plug" id="plug"></div></div>
          <div class="tiles3">
            <div class="tile" data-more="car_soc"><small>Accu</small><b><ha-icon id="carbatt" icon="mdi:battery"></ha-icon><span id="csoc">–</span></b></div>
            <div class="tile" data-more="car_range"><small>Actieradius</small><b><ha-icon icon="mdi:road-variant"></ha-icon><span id="crange">–</span></b><small id="cfuel" class="sub"></small></div>
            <div class="tile" data-more="charge_power"><small>Laadvermogen</small><b><ha-icon icon="mdi:lightning-bolt"></ha-icon><span id="cpow">–</span></b></div>
          </div>
          <div class="tiles3 low">
            <div data-more="plan_end"><small>Klaar om</small><b id="cready">–</b></div>
            <div data-more="session_energy"><small>Ingeladen</small><b id="cenergy">–</b></div>
            <div data-more="session_price"><small>Laadsessie</small><b id="cprice">–</b></div>
          </div>
        </section>`,
      solar: `
        <section class="panel solar duo">
          <h2><ha-icon icon="mdi:white-balance-sunny"></ha-icon>Zonneprognose
            <span class="tabs" data-tabs="solar"><button data-day="today" class="on">Vandaag</button><button data-day="tomorrow">Morgen</button></span></h2>
          <div class="bigprice" data-more="pv_today"><b id="fbig">–</b><span id="fbigu">kWh opgewekt</span><small id="fbigsub"></small></div>
          <div class="stats">
            <div class="st" data-more="irradiance"><small>Instraling nu</small><b id="firr">–</b><em>${_e(c.irradiance_source || "")}</em></div>
            <div class="st"><small>Piek</small><b id="fpk">–</b><em id="fpkt"></em></div>
            <div class="st"><small id="fl3">Nog verwacht</small><b id="frest">–</b><em id="fl3s"></em></div>
          </div>
          <div class="chart tall" id="solarchart"></div>
          <div class="axis" id="solaraxis"></div>
          <div class="legend"><span><i class="c-sun"></i>Prognose</span><span><i class="c-act"></i>Werkelijk</span></div>
          <div class="foot1 src" id="fsrc">Bron: evcc / Forecast.Solar</div>
        </section>`,
      prices: `
        <section class="panel prices duo">
          <h2><ha-icon icon="mdi:currency-eur"></ha-icon>Stroomprijzen
            <span class="tabs" data-tabs="price"><button data-day="today" class="on">Vandaag</button><button data-day="tomorrow">Morgen</button></span></h2>
          <div class="bigprice" data-more="price"><b id="pnow">–</b><span>ct/kWh nu</span><small id="pnext"></small></div>
          <div class="stats">
            <div class="st"><small>Laagst</small><b id="plo">–</b><em id="plot"></em></div>
            <div class="st"><small>Hoogst</small><b id="phi">–</b><em id="phit"></em></div>
            <div class="st"><small>Gemiddeld</small><b id="pavg">–</b><em id="pavgt"></em></div>
          </div>
          <div class="chart tall" id="pricechart"></div>
          <div class="axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>00:00</span></div>
          <div class="legend">
            <span><i class="c-now"></i>Nu</span><span><i class="c-sun"></i>Zon</span>
            <span><i class="c-cheap"></i>Goedkoop</span><span><i class="c-both"></i>Beide</span><span><i class="c-norm"></i>Normaal</span>
          </div>
          <div class="foot1" id="pchips"></div>
        </section>`,
      usage: `
        <section class="panel usage">
          <h2><ha-icon icon="mdi:flash"></ha-icon>${showGas ? "Stroom &amp; gas" : "Stroom"}<em id="uasof">Vandaag</em></h2>
          <div class="grid2${showGas ? "" : " two"}">
            <div class="ut" data-more="grid_import_today"><small><ha-icon icon="mdi:flash"></ha-icon>Stroomverbruik netto</small><b id="unet" class="green">–</b><small id="unetsub" class="sub"></small></div>
            <div class="ut" data-more="power_balance_today"><small><ha-icon icon="mdi:currency-eur"></ha-icon>Stroomsaldo</small><b id="ucost" class="cyan">–</b><small id="ucostsub" class="sub"></small></div>
            ${showGas ? `
            <div class="ut" data-more="gas_today"><small><ha-icon icon="mdi:fire"></ha-icon>Gasverbruik</small><b id="ugas" class="orange">–</b></div>
            <div class="ut" data-more="gas_price"><small><ha-icon icon="mdi:currency-eur"></ha-icon><span id="ugaslbl">Gaskosten (indicatief)</span></small><b id="ugascost" class="orange">–</b><small id="ugassub" class="sub"></small></div>
            ` : ""}
          </div>
        </section>`,
      water: `
        <section class="panel waterp">
          <h2><ha-icon icon="mdi:water"></ha-icon>Waterverbruik
            <span class="tabs" data-tabs="waterrange"><button data-day="7" class="on">7 dagen</button><button data-day="30">30 dagen</button></span></h2>
          <div class="bigprice" data-more="water_today"><b id="wnow">–</b><span>liter vandaag</span><small id="wsub"></small></div>
          <div class="chart tall" id="waterchart"></div>
          <div class="axis" id="wateraxis"></div>
          <div class="legend"><span><i class="c-water"></i>Verbruik</span><span class="wlive" id="wlive" data-more="water_flow"></span></div>
          <div class="chips" id="waterchips"></div>
        </section>`,
      gas: `
        <section class="panel gasp">
          <h2><ha-icon icon="mdi:fire"></ha-icon>Gasverbruik
            <span class="tabs" data-tabs="gasrange"><button data-day="7" class="on">7 dagen</button><button data-day="30">30 dagen</button></span></h2>
          <div class="bigprice" data-more="gas_today"><b id="gasnow">–</b><span>m³ vandaag</span><small id="gasnowsub"></small></div>
          ${c.gas_price_tomorrow ? `<div class="gas-next" id="gasnext">
            <div><small>Gasprijs nu</small><b id="gaspricecurrent">–</b></div>
            <div><small id="gasnextlabel">Morgen vanaf 06:00</small><div class="gas-price-inline"><b id="gaspricenext">–</b><span id="gaspricediff"></span></div></div>
          </div>` : ""}
          <div class="chart tall" id="gaschart"></div>
          <div class="axis" id="gasaxis"></div>
          <div class="legend"><span><i class="c-gas"></i>Verbruik</span>
            <span class="tabs small" data-tabs="gasline" title="lijn in de grafiek"><button data-day="price" class="on">Prijs</button><button data-day="temp">Buitentemp.</button></span></div>
          <div class="chips" id="gaschips"></div>
        </section>`,
    };
    // indeling: brede blokken vullen een rij, de rest per twee; een blok dat alleen overblijft wordt breed
    const placed = [];
    let pending = null;
    order.forEach((k) => {
      if (FW_SECTIONS[k][1]) { if (pending) { placed.push([pending, "wide"]); pending = null; } placed.push([k, "wide"]); }
      else if (pending) { placed.push([pending, ""], [k, ""]); pending = null; }
      else pending = k;
    });
    if (pending) placed.push([pending, solo ? "" : "wide"]);
    const layout = placed.map(([k, cls]) => SEC[k].replace('class="panel ', `class="panel ${cls} `)).join("\n");
    this.shadowRoot.innerHTML = `
      <style>${FW_STYLE}</style>
      <div class="wrap ${solo ? "solo" : "full"}">
        ${layout}
        ${!solo && c.show_footer !== false ? `
        <footer>
          <div id="updated">Bijgewerkt –</div>
          <div class="status"><span id="ems">EMS: –</span><span id="evccmode">Laden: –</span></div>
        </footer>
        ` : ""}
        <div class="modal" id="modal" hidden>
          <div class="mbox">
            <button class="mclose" id="mclose"><ha-icon icon="mdi:close"></ha-icon></button>
            <div class="mpage usep" id="m-use">
              <h2><ha-icon icon="mdi:flash-outline"></ha-icon>Stroomverbruik nu<em id="ucount"></em></h2>
              <div class="bigprice" data-more="load_power"><b id="uload">–</b><span>W in huis</span><small id="usub"></small></div>
              <div class="stack" id="ustack"></div>
              <div class="ulist" id="ulist"></div>
              <div class="foot1 src" id="ufoot"></div>
                </div>
            ${c.heat_advice ? `<div class="mpage" id="m-heat">
              <h2><ha-icon icon="mdi:thermometer"></ha-icon>Verwarmen: gas of ${_e(c.heat_pump_name || "Airco")}?<em id="hsub"></em></h2>
              <div class="hnow" id="hnow"></div>
              <div class="hgrid" id="hgrid"></div>
              <div class="foot1 src" id="hfoot"></div>
            </div>` : ""}
            <div class="mpage" id="m-acc">
              <h2><ha-icon icon="mdi:home-battery"></ha-icon>${bname}<em id="aems"></em></h2>
              <div class="gauges">
                <div class="gauge" id="g-pv" data-more="pv_power"></div>
                <div class="gauge" id="g-load" data-more="load_power"></div>
                <div class="gauge" id="g-soc" data-more="battery_soc"></div>
                <div class="gauge" id="g-grid" data-more="grid_power"></div>
              </div>
              <div class="skhead"><h3>Energiestatistieken</h3>
                <span class="sknav"><button id="sk-prev">‹</button><b id="sk-date"></b><button id="sk-next">›</button></span>
                <span class="tabs" data-tabs="skper"><button data-day="day" class="on">Dag</button><button data-day="week">Week</button><button data-day="month">Maand</button></span></div>
              <div id="sankey"></div>
              <h3>Afgelopen 24 uur</h3>
              <div class="chart a24" id="a24"></div>
              <div class="axis" id="a24axis"></div>
              <div class="legend"><span><i class="c-sun"></i>Zon</span><span><i style="background:var(--home)"></i>Thuis</span><span><i style="background:var(--batt)"></i>Accu (+ laden)</span><span><i class="c-act"></i>Laadstand %</span></div>
              <div class="chips" id="ahealth"></div>
            </div>
          </div>
        </div>
      </div>`;

    // events
    this.shadowRoot.querySelectorAll("[data-more]").forEach((el) =>
      el.addEventListener("click", (e) => { e.stopPropagation(); this._moreInfo(this._config[el.dataset.more]); }));
    this.shadowRoot.querySelectorAll("[data-light]").forEach((el) =>
      el.addEventListener("click", () => {
        const l = this._config.lights[+el.dataset.light];
        this._hass.callService("light", "toggle", { entity_id: l.entity });
      }));
    this.shadowRoot.querySelectorAll("[data-mode]").forEach((el) =>
      el.addEventListener("click", () => {
        this._hass.callService("select", "select_option", { entity_id: this._config.evcc_mode, option: el.dataset.mode });
      }));
    this.shadowRoot.querySelectorAll("[data-tabs]").forEach((grp) =>
      grp.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (btn.disabled) return;
        const g = grp.dataset.tabs, v = btn.dataset.day;
        if (g === "price") { this._priceDay = v; this._priceKey = null; }
        else if (g === "solar") { this._solarDay = v; this._solarKey = null; }
        else if (g === "gasrange") { this._gasDays = +v; this._gasKey = null; }
        else if (g === "gasline") { this._gasLine = v; this._gasKey = null; }
        else if (g === "waterrange") { this._waterDays = +v; this._waterKey = null; }
        else if (g === "skper") { this._skPer = v; this._skOff = 0; this._accT = 0; grp.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === btn)); }
        this._update();
      })));
    this.shadowRoot.querySelectorAll("[data-pop]").forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); this._openPop(el.dataset.pop); }));
    this.shadowRoot.querySelector("#mclose")?.addEventListener("click", () => this._closePop());
    this.shadowRoot.querySelector("#heatchip")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this._openPop("heat"); }
    });
    this.shadowRoot.querySelector("#modal")?.addEventListener("click", (e) => { if (e.target.id === "modal") this._closePop(); });
    this.shadowRoot.querySelector("#sk-prev")?.addEventListener("click", () => { this._skOff = (this._skOff || 0) - 1; this._accT = 0; this._update(); });
    this.shadowRoot.querySelector("#sk-next")?.addEventListener("click", () => { this._skOff = Math.min(0, (this._skOff || 0) + 1); this._accT = 0; this._update(); });
    const pc = this.shadowRoot.querySelector("#pricechart");
    if (pc) {
      pc.addEventListener("pointerdown", (e) => { this._pdown = true; this._priceTip(e); });
      pc.addEventListener("pointermove", (e) => { if (this._pdown || e.pointerType === "mouse") this._priceTip(e); });
      const up = () => { this._pdown = false; };
      pc.addEventListener("pointerup", up);
      pc.addEventListener("pointercancel", up);
      pc.addEventListener("pointerleave", (e) => { up(); if (e.pointerType === "mouse") this._hideTip(); });
    }
    this._built = true;
    this._renderWeather();
    this._renderEvents();
  }

  // ---------- update ----------
  _tick() {
    if (!this.shadowRoot) return;
    const d = new Date();
    this._set("#clock", `${hhmm(d)}:${pad(d.getSeconds())}`);
    // grafieken elk kwartier verschuiven
    const q = Math.floor(d.getTime() / 900000);
    if (q !== this._lastQ && this._hass) { this._lastQ = q; this._priceKey = null; this._solarKey = null; this._update(); }
  }

  _flow(i, kw, colorClass, reverse) {
    const el = this._$(`#fl${i}`);
    if (!el) return;
    const active = kw !== null && Math.abs(kw) >= 0.02;
    const speed = active ? Math.max(0.6, 3.2 - Math.log10(Math.abs(kw) * 1000 + 1) * 0.8) : 0;
    el.setAttribute("class", `fl ${colorClass} ${active ? "on" : ""} ${reverse ? "rev" : ""}`);
    el.style.animationDuration = `${speed.toFixed(2)}s`;
  }

  _update() {
    if (!this._hass || !this._built) return;
    const c = this._config;

    // --- energiestromen ---
    const pv = this._num(c.pv_power);
    const grid = this._num(c.grid_power);
    const batt = this._num(c.battery_power);
    const soc = this._num(c.battery_soc);
    const load = this._num(c.load_power);
    const ev = this._num(c.charge_power);

    this._set("#v0", this._watt(pv));
    this._flow(0, pv, "yellow", false);

    this._set("#v1", this._watt(grid));
    this._set("#s1", grid === null ? "–" : grid >= 0 ? "Netafname" : "Teruglevering");
    this._flow(1, grid, grid !== null && grid < 0 ? "green" : "red", grid !== null && grid < 0);

    this._set("#v2", soc === null ? "–" : `${nl(soc)} %`);
    this._set("#s2", batt === null ? "–" : Math.abs(batt) < 0.02 ? "Rust" : `${batt > 0 ? "Laden" : "Ontladen"} ${this._watt(batt)}`);
    this._flow(2, batt, "cyan", batt !== null && batt > 0);
    const bi = this._$("#batticon");
    if (bi && soc !== null) bi.setAttribute("icon", `mdi:battery${soc >= 95 ? "" : soc < 5 ? "-outline" : "-" + Math.round(soc / 10) * 10}`.replace("-0", "-outline"));

    const charging = this._st(c.charging)?.state === "on";
    const connected = this._st(c.connected)?.state === "on";
    this._set("#v3", ev === null ? "–" : this._watt(ev));
    this._set("#s3", charging ? "Auto laadt" : connected ? "Auto aangesloten" : "Geen auto");
    this._flow(3, ev, "green", true);

    this._set("#vh", this._watt(load));

    // --- auto ---
    const csoc = this._num(c.car_soc);
    this._set("#csoc", csoc === null ? "–" : `${nl(csoc)}%`);
    const cb = this._$("#carbatt");
    if (cb && csoc !== null) cb.setAttribute("icon", charging ? "mdi:battery-charging" : `mdi:battery-${Math.max(10, Math.round(csoc / 10) * 10)}`.replace("battery-100", "battery"));
    const cr = this._num(c.car_range);
    this._set("#crange", cr === null ? "–" : `${nl(cr)} km`);
    const fr = this._num(c.car_fuel_range);
    this._set("#cfuel", fr === null ? "" : `+ ${nl(fr)} km benzine`);
    this._set("#cpow", ev === null ? "–" : `${nl(ev, 1)} kW`);
    const pe = this._st(c.plan_end)?.state;
    const pt = this._st(c.plan_time)?.state;
    const ready = [pe, pt].map((s) => (s && !["unknown", "unavailable"].includes(s) ? new Date(s) : null)).find((d) => d && !isNaN(d));
    this._set("#cready", ready ? hhmm(ready) : "–");
    const se = this._num(c.session_energy);
    this._set("#cenergy", se === null ? "–" : `${nl(se, 2)} kWh`);
    const sp = this._num(c.session_price);
    this._set("#cprice", sp === null ? "–" : `€ ${nl(sp, 2)}`);
    const car = this._car();
    const note = this._$("#evccnote");
    if (note) note.hidden = !c.car_vehicle || !!this._st(c.car_vehicle);
    this._set("#cmake", car.make);
    this._set("#cmodel", car.model);
    const img = this._$("#carimg");
    if (img) {
      if (!img._ercErr) {
        img._ercErr = true;
        img.addEventListener("error", () => img.parentElement?.classList.add("noimg"));
        img.addEventListener("load", () => img.parentElement?.classList.remove("noimg"));
      }
      if (!car.img) { img.removeAttribute("src"); img.parentElement?.classList.add("noimg"); }
      else if (img.getAttribute("src") !== car.img) img.setAttribute("src", car.img);
    }
    const plug = this._$("#plug");
    if (plug) plug.className = `plug ${charging ? "charging" : connected ? "connected" : ""}`;
    const mode = this._st(c.evcc_mode)?.state;
    this.shadowRoot.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));

    // --- verbruik ---
    if (!c.today_from_sensors && (!this._todayTry || Date.now() - this._todayTry > 300000
      || (this._todayHour && Math.floor(Date.now() / 3600000) * 3600000 !== this._todayHour && Date.now() - this._todayTry > 60000))) this._loadToday();
    const T = this._todayVals();
    const imp = T.imp, exp = T.exp;
    this._set("#uasof", T.from ? `Vandaag tot ${hhmm(new Date(this._todayHour))}` : "Vandaag");
    this._set("#unet", imp === null ? "–" : `${nl(imp - (exp || 0), 2)} kWh`);
    this._set("#unetsub", imp === null ? "" : `↓ ${nl(imp, 1)} afname · ↑ ${nl(exp || 0, 1)} terug`);
    if (T.impCost !== null) {
      this._set("#ucost", `€ ${nl(T.impCost - (T.expComp || 0), 2)}`);
      this._set("#ucostsub", `kosten € ${nl(T.impCost, 2)}${T.expComp ? ` · terug € ${nl(T.expComp, 2)}` : ""}`);
    } else {
      const bal = this._num(c.power_balance_today), cost = this._num(c.power_cost_today);
      this._set("#ucost", bal === null ? "–" : `€ ${nl(bal, 2)}`);
      this._set("#ucostsub", cost === null ? "" : `kosten € ${nl(cost, 2)}`);
    }
    const gas = T.gas, gp = this._num(c.gas_price);
    this._set("#ugas", gas === null ? "–" : `${nl(gas, 2)} m³`);
    if (T.gasCost !== null) {
      this._set("#ugaslbl", "Gaskosten");
      this._set("#ugascost", `€ ${nl(T.gasCost, 2)}`);
      this._set("#ugassub", gas ? `gem. € ${nl(T.gasCost / gas, 3)}/m³` : "");
    } else {
      this._set("#ugaslbl", "Gaskosten (indicatief)");
      this._set("#ugascost", gas === null || gp === null ? "–" : `€ ${nl(gas * gp, 2)}`);
      this._set("#ugassub", gp === null ? "" : `à € ${nl(gp, 3)}/m³`);
    }

    // --- lampen ---
    this.shadowRoot.querySelectorAll("[data-light]").forEach((el) => {
      const s = this._st(this._config.lights[+el.dataset.light].entity);
      el.classList.toggle("on", s?.state === "on");
      el.classList.toggle("na", !s || s.state === "unavailable");
    });

    // --- grafieken ---
    if (this._$("#pricechart")) this._renderPrices();
    if (this._config.heat_advice) this._renderHeat();
    if (this._$("#solarchart")) this._renderSolar();
    if (this._$("#gasnext")) this._renderGasNext();
    if (this._$("#gaschart")) this._renderGas();
    if (this._$("#ulist")) this._renderUse();
    if (this._$("#waterchart")) this._renderWater();
    this._renderAcc();

    // --- footer ---
    this._set("#updated", `Bijgewerkt ${hhmm(new Date())} · Flowatt v${FW_VERSION}`);
    const ems = this._st(c.ems_mode)?.state;
    this._set("#ems", `EMS: ${ems ? ems.replace(/_/g, " ") : "–"}`);
    const modeNl = { off: "uit", smart: "slim", now: "direct", pv: "zon", minpv: "min+zon" }[mode] || mode || "–";
    this._set("#evccmode", `Laden: ${modeNl} (evcc)`);
  }

  // evcc-koppeling: met car_vehicle = select.<prefix>_vehicle_name vult de kaart alle laad-entiteiten
  // van de evcc-integratie (marq24/ha-evcc) zelf in, tenzij je ze in de config zelf opgeeft.
  _applyEvcc() {
    const c = this._config, m = /^select\.(.+)_vehicle_name$/.exec(c.car_vehicle || "");
    if (!m || !this._hass) return;
    for (const [k, id] of Object.entries(FW_EVCC_MAP)) {
      if (this._user[k]) continue;
      const e = id.replace("{p}", m[1]);
      const v = this._hass.states[e] ? e : null;
      if (c[k] !== v) c[k] = v;
    }
  }

  // naam en foto van de auto: evcc-voertuig > car_name/car_model; foto: eigen pad > image-entiteit > automatisch
  _car() {
    const c = this._config;
    const v = this._st(c.car_vehicle)?.attributes?.vehicle;
    const title = String(v?.name || v?.originObject?.title || "").trim();
    let make = c.car_name || "Auto", model = c.car_model || "";
    if (title) { const w = title.split(/\s+/); make = w[0]; model = w.slice(1).join(" "); }
    const own = c.car_image && !["auto", "none"].includes(c.car_image) ? c.car_image : null;
    const ent = c.car_image !== "auto" ? this._st(c.car_image_entity)?.attributes?.entity_picture : null;
    let img = own || ent || null;
    if (!img && c.car_image !== "none" && make && make !== "Auto" && model) {
      const q = new URLSearchParams({ customer: "img", make: make.toLowerCase(),
        modelFamily: model.split(/\s+/)[0].toLowerCase(), zoomType: "fullscreen", angle: "23", width: "800" });
      if (c.car_color) q.set("paintDescription", String(c.car_color).toLowerCase());
      img = `https://cdn.imagin.studio/getImage?${q}`;
    }
    return { make, model, img };
  }

  _dayStart(offset = 0) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + offset);
    return d.getTime();
  }

  async _loadHistory() {
    const c = this._config;
    if (!this._hass?.callWS) return;
    const ids = [c.pv_power, c.solar_forecast].filter(Boolean);
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: new Date(this._dayStart(0)).toISOString(),
        end_time: new Date().toISOString(),
        entity_ids: ids.filter(Boolean), minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      const conv = (arr) => (arr || [])
        .map((x) => ({
          t: x.lu !== undefined ? x.lu * 1000 : new Date(x.last_updated || x.last_changed).getTime(),
          v: parseFloat(x.s !== undefined ? x.s : x.state),
        }))
        .filter((x) => Number.isFinite(x.v) && Number.isFinite(x.t))
        .sort((p, q) => p.t - q.t);
      this._hist = { pv: conv(res[c.pv_power]), fc: conv(res[c.solar_forecast]) };
      this._solarKey = null;
      this._priceKey = null;
      this._update();
    } catch (e) { /* geen historie beschikbaar */ }
  }

  _stepAt(series, t) {
    let v = null;
    for (const x of series) { if (x.t <= t) v = x.v; else break; }
    return v;
  }

  // 96 kwartierslots voor een dag: f = prognose (W), a = werkelijk (W, alleen vandaag)
  _solarSlots(off) {
    const d0 = this._dayStart(off), now = Date.now();
    const fut = this._forecastSeries();
    const fcH = this._hist?.fc || [], pvH = this._hist?.pv || [];
    const f = [], a = [];
    for (let i = 0; i < 96; i++) {
      const t = d0 + i * 900000, mid = t + 450000;
      const fs = fut.find((x) => x.t <= mid && mid < x.t + 900000);
      let fv = fs ? fs.w : null;
      if (fv === null && off === 0 && mid <= now + 900000) fv = this._stepAt(fcH, mid);
      f.push(fv);
      if (off === 0 && t < now && pvH.length) {
        const smp = [t + 150000, t + 450000, t + 750000].filter((x) => x <= now)
          .map((x) => this._stepAt(pvH, x)).filter((x) => x !== null);
        a.push(smp.length ? (smp.reduce((p, q) => p + q, 0) / smp.length) * 1000 : null);
      } else a.push(null);
    }
    return { f, a };
  }

  _syncTabs(group, day, tomorrowAvailable) {
    const grp = this.shadowRoot.querySelector(`[data-tabs="${group}"]`);
    if (!grp) return;
    grp.querySelectorAll("button").forEach((b) => {
      if (b.dataset.day === "tomorrow") b.disabled = !tomorrowAvailable;
      b.classList.toggle("on", b.dataset.day === day);
    });
  }

  _renderPrices() {
    const c = this._config;
    const st = this._st(c.price);
    const prices = st?.attributes?.prices;
    if (!prices) return;
    const now = Date.now();
    const all = prices.map((p) => ({ from: new Date(p.from).getTime(), till: new Date(p.till).getTime(), price: p.price }));
    const d1 = this._dayStart(1), d2 = this._dayStart(2);
    const hasTom = all.some((p) => p.from >= d1 && p.from < d2);
    if (this._priceDay === "tomorrow" && !hasTom) this._priceDay = "today";
    const off = this._priceDay === "tomorrow" ? 1 : 0;
    this._syncTabs("price", off ? "tomorrow" : "today", hasTom);

    const key = `${off}|${st.last_updated}|${this._st(c.solar_forecast)?.last_updated}|${this._lastQ}|${this._hist?.fc?.length}`;
    if (key === this._priceKey) return;
    this._priceKey = key;

    const cur = all.find((p) => p.from <= now && now < p.till);
    this._set("#pnow", cur ? nl(cur.price * 100, 2) : "–");
    const nxt = cur ? all.find((p) => p.from === cur.till) : null;
    this._set("#pnext", nxt ? `volgend kwartier ${nl(nxt.price * 100, 1)} ct ${nxt.price > cur.price ? "↑" : nxt.price < cur.price ? "↓" : "→"}` : "");

    const d0 = this._dayStart(off);
    const slots = new Array(96).fill(null);
    all.forEach((p) => {
      for (let t = p.from; t < (p.till || p.from + 900000); t += 900000) {
        const i = Math.round((t - d0) / 900000);
        if (i >= 0 && i < 96) slots[i] = p.price;
      }
    });
    const vals = slots.filter((v) => v !== null);
    if (!vals.length) { this._$("#pricechart").innerHTML = `<div class="nodata">Nog geen prijzen</div>`; return; }
    const sorted = [...vals].sort((p, q) => p - q);
    const cheapLim = sorted[Math.floor(sorted.length * 0.25)];
    const min = sorted[0], max = sorted[sorted.length - 1];
    const avg = vals.reduce((p, q) => p + q, 0) / vals.length;
    const sun = this._solarSlots(off).f;
    this._pslots = { d0, slots, sun, cheapLim, cur: cur ? cur.price : null };

    const W = 960, H = 200, bw = W / 96;
    const lo = Math.min(0, min), span = (max - lo) || 1;
    const y = (v) => H - ((v - lo) / span) * (H - 8);
    const zy = y(0);
    const nowIdx = off === 0 ? Math.floor((now - d0) / 900000) : -1;
    let grid = "";
    for (let h = 3; h < 24; h += 3) grid += `<line class="grid" x1="${h * 4 * bw}" y1="0" x2="${h * 4 * bw}" y2="${H}" vector-effect="non-scaling-stroke"/>`;
    const bars = slots.map((v, i) => {
      if (v === null) return "";
      const isSun = (sun[i] || 0) >= 150;
      const isCheap = v <= cheapLim;
      const cls = i === nowIdx ? "now" : isSun && isCheap ? "both" : isCheap ? "cheap" : isSun ? "sun" : "norm";
      const top = Math.min(y(v), zy), h = Math.max(2, Math.abs(zy - y(v)));
      return `<rect data-i="${i}" class="b-${cls}${off === 0 && i < nowIdx ? " past" : ""}" x="${(i * bw + bw * 0.12).toFixed(1)}" y="${top.toFixed(1)}" width="${(bw * 0.76).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/>`;
    }).join("");
    let nowMark = "";
    if (nowIdx >= 0 && nowIdx < 96) {
      const frac = (now - d0) / 86400000;
      nowMark = `<line class="nowl" x1="${(frac * W).toFixed(1)}" y1="0" x2="${(frac * W).toFixed(1)}" y2="${H}" vector-effect="non-scaling-stroke"/>`;
      nowMark += "";
      this._nowFracP = frac;
    } else this._nowFracP = null;
    const zero = min < 0 ? `<line class="zero" x1="0" y1="${zy}" x2="${W}" y2="${zy}" vector-effect="non-scaling-stroke"/>` : "";
    this._$("#pricechart").innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${zero}${bars}${nowMark}</svg>` +
      `<span class="ymax">${nl(max * 100, 0)} ct</span>` +
      (this._nowFracP !== null ? `<span class="nowlbl" style="left:calc(6px + (100% - 12px) * ${this._nowFracP.toFixed(4)})">nu</span>` : "");

    // chips: laagst/hoogst/gemiddeld + goedkoopste 2 uur (vandaag: alleen vanaf nu)
    const tl = (i) => hhmm(new Date(d0 + i * 900000));
    const iMin = slots.indexOf(min), iMax = slots.indexOf(max);
    // goedkoopste aaneengesloten 2 uur in de getoonde dag (vandaag: vanaf nu, mag doorlopen in morgen)
    const q = all.filter((p) => p.till > (off === 0 ? now : d0) && p.from < d0 + 86400000 + (off === 0 ? 7200000 : 0))
      .sort((p, r) => p.from - r.from);
    let best = null;
    for (let i = 0; i + 8 <= q.length; i++) {
      const w = q.slice(i, i + 8);
      if (w[7].from - w[0].from !== 7 * 900000) continue;
      const m = w.reduce((p, r) => p + r.price, 0) / 8;
      if (!best || m < best.m) best = { from: w[0].from, m };
    }
    const tt = (t) => hhmm(new Date(t));
    this._set("#plo", `${nl(min * 100, 1)} ct`);
    this._set("#plot", `om ${tl(iMin)}`);
    this._set("#phi", `${nl(max * 100, 1)} ct`);
    this._set("#phit", `om ${tl(iMax)}`);
    this._set("#pavg", `${nl(avg * 100, 1)} ct`);
    this._set("#pavgt", off === 0 ? "vandaag" : "morgen");
    this._$("#pchips").innerHTML = best
      ? `<span class="chip best">Goedkoopste 2 uur <b>${tt(best.from)}–${tt(best.from + 7200000)}</b> · gem. ${nl(best.m * 100, 1)} ct/kWh</span>`
      : `<span class="chip">Geen blok van 2 uur meer beschikbaar</span>`;
  }

  _renderSolar() {
    const c = this._config;
    const st = this._st(c.solar_forecast);
    const fut = this._forecastSeries();
    const d1 = this._dayStart(1), d2 = this._dayStart(2);
    const hasTom = fut.some((x) => x.t >= d1 && x.t < d2);
    if (this._solarDay === "tomorrow" && !hasTom) this._solarDay = "today";
    const off = this._solarDay === "tomorrow" ? 1 : 0;
    this._syncTabs("solar", off ? "tomorrow" : "today", hasTom);

    const irr = this._num(c.irradiance);
    this._set("#firr", irr === null ? "–" : `${nl(irr)} W/m²`);
    const pvToday = this._num(c.pv_today), fcToday = this._num(c.solar_today);
    const rest = this._num(c.solar_remaining), tom = this._num(c.solar_tomorrow);
    if (off === 0) {
      this._set("#fbig", pvToday === null ? "–" : nl(pvToday, 1));
      this._set("#fbigu", "kWh opgewekt");
      this._set("#fbigsub", fcToday ? `${nl(((pvToday || 0) / fcToday) * 100)}% van prognose ${nl(fcToday, 1)} kWh` : "");
      this._set("#fl3", "Nog verwacht");
      this._set("#frest", rest === null ? "–" : `${nl(rest, 1)} kWh`);
      this._set("#fl3s", "rest van vandaag");
    } else {
      const tE = st?.attributes?.tomorrow?.energy, daE = st?.attributes?.dayAfterTomorrow?.energy;
      const tv = tom !== null ? tom : tE != null ? tE / 1000 : null;
      this._set("#fbig", tv === null ? "–" : nl(tv, 1));
      this._set("#fbigu", "kWh verwacht morgen");
      this._set("#fbigsub", fcToday && tv !== null ? `vandaag ${nl(fcToday, 1)} kWh` : "");
      this._set("#fl3", "Overmorgen");
      this._set("#frest", daE == null ? "–" : `${nl(daE / 1000, 1)} kWh`);
      this._set("#fl3s", "prognose");
    }

    const key = `${off}|${st?.last_updated}|${this._lastQ}|${this._hist?.pv?.length}`;
    if (!st || key === this._solarKey) return;
    this._solarKey = key;
    const now = Date.now(), d0 = this._dayStart(off);
    const { f, a } = this._solarSlots(off);

    // daglichtvenster (minstens 08:00–17:00)
    let lo = 32, hi = 68;
    f.forEach((v, i) => { if ((v || 0) > 1 || (a[i] || 0) > 5) { lo = Math.min(lo, i - 2); hi = Math.max(hi, i + 3); } });
    lo = Math.max(0, lo); hi = Math.min(96, hi);
    const n = hi - lo;
    const peakV = Math.max(0, ...f.map((v) => v || 0));
    const max = Math.max(200, peakV, ...a.map((v) => v || 0)) * 1.12;
    const W = 960, H = 200;
    const x = (i) => ((i - lo + 0.5) / n) * W;
    const y = (v) => H - (v / max) * (H - 4);
    const line = (arr) => {
      let d = "", open = false;
      for (let i = lo; i < hi; i++) {
        const v = arr[i];
        if (v === null || v === undefined) { open = false; continue; }
        d += `${open ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)} `; open = true;
      }
      return d;
    };
    const area = (arr) => {
      const pts = [];
      for (let i = lo; i < hi; i++) if (arr[i] !== null && arr[i] !== undefined) pts.push([x(i), y(arr[i])]);
      if (pts.length < 2) return "";
      return `M${pts[0][0].toFixed(1)} ${H} ` + pts.map((p) => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ") + ` L${pts[pts.length - 1][0].toFixed(1)} ${H} Z`;
    };
    let grid = "";
    for (let i = lo; i < hi; i++) if (i % 8 === 0) grid += `<line class="grid" x1="${x(i - 0.5).toFixed(1)}" y1="0" x2="${x(i - 0.5).toFixed(1)}" y2="${H}" vector-effect="non-scaling-stroke"/>`;
    let nowMark = "", nowLbl = "";
    if (off === 0) {
      const ni = (now - d0) / 900000;
      if (ni >= lo && ni <= hi) {
        const fx = (ni - lo) / n;
        nowMark = `<line class="nowl" x1="${(fx * W).toFixed(1)}" y1="0" x2="${(fx * W).toFixed(1)}" y2="${H}" vector-effect="non-scaling-stroke"/>`;
        nowLbl = `<span class="nowlbl" style="left:calc(6px + (100% - 12px) * ${fx.toFixed(4)})">nu</span>`;
      }
    }
    const empty = peakV <= 1 && !a.some((v) => (v || 0) > 5);
    this._$("#solarchart").innerHTML = empty
      ? `<div class="nodata">Geen zon verwacht</div>`
      : `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
          <defs>
            <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--yellow);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--yellow);stop-opacity:.04"/></linearGradient>
            <linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--green);stop-opacity:.45"/><stop offset="1" style="stop-color:var(--green);stop-opacity:.03"/></linearGradient>
          </defs>
          ${grid}
          <path d="${area(f)}" fill="url(#sg)"/><path d="${line(f)}" class="ln-f" vector-effect="non-scaling-stroke"/>
          <path d="${area(a)}" fill="url(#ag)"/><path d="${line(a)}" class="ln-a" vector-effect="non-scaling-stroke"/>
          ${nowMark}
        </svg><span class="ymax">${nl(max / 1.12, 0)} W</span>${nowLbl}`;
    this._$("#solaraxis").innerHTML = [0, 0.25, 0.5, 0.75, 1]
      .map((p) => `<span>${hhmm(new Date(d0 + Math.round(lo + p * n) * 900000))}</span>`).join("");
    const iPeak = f.indexOf(peakV);
    this._set("#fpk", peakV > 1 ? `${nl(peakV)} W` : "–");
    this._set("#fpkt", peakV > 1 ? `om ${hhmm(new Date(d0 + iPeak * 900000))}` : "geen zon");

    // bron + kalibratie + betrouwbaarheid (werkelijk vs prognose tot nu)
    const scale = st?.attributes?.scale;
    let rel = "";
    if (off === 0) {
      let fk = 0, ak = 0;
      f.forEach((v, i) => { if (v !== null && a[i] !== null) { fk += v * 0.25 / 1000; ak += a[i] * 0.25 / 1000; } });
      if (fk >= 0.1) {
        const r = ak / fk, d = Math.abs(1 - r);
        rel = ` · Betrouwbaarheid: ${d < 0.15 ? "goed" : d < 0.35 ? "redelijk" : "matig"} (${nl(r * 100)}%)`;
      }
    }
    this._set("#fsrc", `Bron: evcc / Forecast.Solar${scale ? ` · eigen kalibratie ×${nl(scale, 2)}` : ""}${rel}`);
  }

  async _loadGas() {
    const c = this._config;
    if (!this._hass?.callWS) return;
    const start = new Date(this._dayStart(-31));
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period",
        start_time: start.toISOString(),
        statistic_ids: [c.gas_stat, c.gas_price, c.outside_temp, c.water_stat].filter(Boolean),
        period: "day",
        types: ["change", "state", "mean"],
      });
      const ms = (v) => (typeof v === "number" ? v : new Date(v).getTime());
      const map = (id, field) => {
        const m = {};
        (res[id] || []).forEach((r) => { if (r[field] !== null && r[field] !== undefined) m[ms(r.start)] = r[field]; });
        return m;
      };
      this._gas = { m3: map(c.gas_stat, "change"), price: map(c.gas_price, "state"), temp: map(c.outside_temp, "mean"), water: map(c.water_stat, "change") };
      this._gasKey = null;
      this._update();
    } catch (e) { /* geen statistieken */ }
  }

  _renderGasNext() {
    const c = this._config;
    // Accepteer alleen echte eindige getallen; Number(false) en Number(" ") mogen geen prijs van € 0 worden.
    const priceValue = (raw) => {
      if (typeof raw !== "number" && (typeof raw !== "string" || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()))) return null;
      const n = Number(raw);
      return Number.isFinite(n) ? n : null;
    };
    const timeValue = (raw) => {
      // Tijdstippen moeten ondubbelzinnig zijn (ISO met tijdzone of epoch in milliseconden).
      if (typeof raw !== "number" && (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(raw))) return null;
      const d = new Date(raw);
      return Number.isFinite(+d) ? d : null;
    };
    const gas = this._st(c.gas_price), forecast = this._st(c.gas_price_tomorrow);
    const current = priceValue(gas?.state);
    // Vergelijk kalenderdagen in de HA-tijdzone, ook op de dagen waarop de klok verspringt.
    const options = { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" };
    const tz = this._hass?.config?.time_zone;
    let fmt;
    try { fmt = new Intl.DateTimeFormat("en-CA", { ...options, ...(tz ? { timeZone: tz } : {}) }); }
    catch { fmt = new Intl.DateTimeFormat("en-CA", options); }
    const parts = (date) => Object.fromEntries(fmt.formatToParts(date).map(({ type, value }) => [type, value]));
    const day = (t) => t.year + "-" + t.month + "-" + t.day;
    const targetDay = (t) => new Date(Date.UTC(+t.year, +t.month - 1, +t.day + (Number(t.hour) < 6 ? 0 : 1))).toISOString().slice(0, 10);
    const startsAtSix = (d, target) => {
      if (!d) return false;
      const p = parts(d);
      return day(p) === target && p.hour === "06" && p.minute === "00" && p.second === "00" && d.getUTCMilliseconds() === 0;
    };
    const now = new Date(), today = parts(now), nextGasDay = targetDay(today);
    const dateLabel = Number(today.hour) < 6 ? "Vandaag vanaf 06:00" : "Morgen vanaf 06:00";

    // Een expliciete doeldatum heeft voorrang. Voor bestaande sensoren zonder datum:
    // leid de bedoelde gasdag af uit last_updated, zodat een oude schatting na 06:00 vervalt.
    // Zonder expliciete datum moet de sensor zelf zorgen dat een nieuwe update niet alsnog oude data bevat.
    const attrs = forecast?.attributes ?? {};
    let forecastMatches = false;
    if (Object.prototype.hasOwnProperty.call(attrs, "valid_from")) {
      const valid = attrs.valid_from;
      forecastMatches = typeof valid === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valid)
        ? valid === nextGasDay : startsAtSix(timeValue(valid), nextGasDay);
    } else {
      const updated = timeValue(forecast?.last_updated);
      forecastMatches = updated !== null && updated <= now && targetDay(parts(updated)) === nextGasDay;
    }
    let next = forecastMatches ? priceValue(forecast?.state) : null;
    let source = next === null ? "Nog niet bekend" : "Geschat";

    // Alleen een geldig prijsinterval op de gewenste gasdag mag de schatting vervangen.
    const prices = gas?.attributes?.prices;
    if (Array.isArray(prices)) {
      for (const p of prices) {
        const from = timeValue(p?.from ?? p?.start), till = timeValue(p?.till ?? p?.end);
        const price = priceValue(p?.price ?? p?.value);
        if (!from || !till || till <= from || price === null) continue;
        if (startsAtSix(from, nextGasDay)) {
          next = price; source = "Definitief"; break;
        }
      }
    }

    const show = (v) => v === null ? "–" : "€ " + nl(v, 3) + "/m³";
    this._set("#gaspricecurrent", show(current));
    this._set("#gaspricenext", show(next));
    const delta = next !== null && current !== null ? next - current : null;
    const value = this._$("#gaspricenext");
    value.classList.toggle("cheaper", delta !== null && delta < -0.0005);
    value.classList.toggle("dearer", delta !== null && delta > 0.0005);
    const cents = delta === null ? null : Math.abs(delta) * 100;
    const diff = cents === null ? "" : cents < 0.05 ? "gelijk" : (delta < 0 ? "−" : "+") + nl(cents, cents < 0.5 ? 1 : 0) + " ct";
    const change = this._$("#gaspricediff");
    this._set("#gaspricediff", diff);
    change.classList.toggle("cheaper", delta !== null && delta < -0.0005);
    change.classList.toggle("dearer", delta !== null && delta > 0.0005);
    this._set("#gasnextlabel", dateLabel + (source === "Geschat" ? " · geschat" : source === "Nog niet bekend" ? " · nog niet bekend" : ""));
    this._$("#gasnext").title = source;
  }

  _renderGas() {
    const c = this._config, g = this._gas;
    const N = this._gasDays || 7, lineMode = this._gasLine || "price";
    this.shadowRoot.querySelectorAll('[data-tabs="gasrange"] button').forEach((b) => b.classList.toggle("on", +b.dataset.day === N));
    this.shadowRoot.querySelectorAll('[data-tabs="gasline"] button').forEach((b) => b.classList.toggle("on", b.dataset.day === lineMode));
    const TV = this._todayVals();
    // prijslijn: het tarief van de prijssensor, net als de andere dagen. Kosten ÷ m³ is bij weinig verbruik
    // onnauwkeurig (afronding meterstand, kosten per uur) en dient alleen als terugval zonder prijssensor.
    const costToday = TV.gasCost;
    const todayM3 = TV.gas, curTemp = this._num(c.outside_temp);
    const curPrice = this._num(c.gas_price) ?? (costToday !== null && todayM3 ? costToday / todayM3 : null);
    const key = `${N}|${lineMode}|${todayM3}|${curPrice}|${costToday}|${curTemp}|${g ? Object.keys(g.m3).length : 0}|${this._lastQ}`;
    if (!g || key === this._gasKey) return;
    this._gasKey = key;

    const days = [];
    for (let i = N - 1; i >= 0; i--) {
      const t = this._dayStart(-i), isToday = i === 0;
      // statistiek-starttijd kan een paar minuten afwijken van middernacht: zoek binnen ±2 uur
      const pick = (m) => { for (const k in m) if (Math.abs(+k - t) < 7200000) return m[k]; return null; };
      days.push({
        t, isToday,
        m3: isToday ? (todayM3 ?? pick(g.m3)) : pick(g.m3),
        price: isToday ? (curPrice ?? pick(g.price)) : pick(g.price),
        temp: isToday ? (curTemp ?? pick(g.temp)) : pick(g.temp),
      });
    }
    const vals = days.map((d) => d.m3).filter((v) => v !== null);
    if (!vals.length) { this._$("#gaschart").innerHTML = `<div class="nodata">Geen gasdata</div>`; return; }

    const W = 960, H = 200, top = 22;
    const bw = W / N;
    const maxM3 = Math.max(0.5, ...vals) * 1.12;
    const yb = (v) => H - (v / maxM3) * (H - top);
    let grid = "";
    for (let k = 1; k <= 3; k++) {
      const gy = H - (k / 4) * (H - top);
      grid += `<line class="grid" x1="0" y1="${gy.toFixed(1)}" x2="${W}" y2="${gy.toFixed(1)}" vector-effect="non-scaling-stroke"/>`;
    }
    const bars = days.map((d, i) => {
      if (d.m3 === null) return "";
      const h = Math.max(2, H - yb(d.m3));
      const x = i * bw + bw * (N > 14 ? 0.14 : 0.2), w = bw * (N > 14 ? 0.72 : 0.6);
      return `<rect class="gbar${d.isToday ? " today" : ""}" x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${N > 14 ? 2 : 4}"/>`;
    }).join("");

    // lijn: prijs of buitentemperatuur, eigen schaal
    const lv = days.map((d) => (lineMode === "temp" ? d.temp : d.price));
    const lvals = lv.filter((v) => v !== null);
    let line = "", dots = "", lineScale = null;
    if (lvals.length > 1) {
      let lmin = Math.min(...lvals), lmax = Math.max(...lvals);
      const mid = (lmin + lmax) / 2;
      const half = Math.max((lmax - lmin) * 0.6, lineMode === "temp" ? 6 : Math.abs(mid) * 0.15);
      lmin = mid - half; lmax = mid + half;
      lineScale = { lmin, lmax };
      const yl = (v) => top + (1 - (v - lmin) / (lmax - lmin)) * (H - top - 10);
      let open = false;
      lv.forEach((v, i) => {
        if (v === null) { open = false; return; }
        const x = (i + 0.5) * bw;
        line += `${open ? "L" : "M"}${x.toFixed(1)} ${yl(v).toFixed(1)} `; open = true;
        if (N <= 14) dots += `<i class="ldot ${lineMode}" style="left:${(((i + 0.5) / N) * 100).toFixed(2)}%;top:${((yl(v) / H) * 100).toFixed(1)}%" title="${lineMode === "temp" ? nl(v, 1) + " °C" : "€ " + nl(v, 3)}"></i>`;
      });
      line = `<path d="${line}" class="gline ${lineMode}" vector-effect="non-scaling-stroke"/>`;
    }
    const labels = N <= 14
      ? days.map((d) => `<span class="vl" style="left:${(((days.indexOf(d) + 0.5) / N) * 100).toFixed(2)}%;bottom:calc(${((H - yb(d.m3 ?? 0)) / H * 100).toFixed(1)}% - 18px)">${d.m3 === null ? "" : nl(d.m3, 1)}</span>`).join("")
      : "";
    this._$("#gaschart").innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs><linearGradient id="gg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--gas)"/><stop offset="1" style="stop-color:var(--gas2);stop-opacity:.55"/></linearGradient>
        <pattern id="gp" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" style="fill:var(--gas)" opacity=".55"/><rect width="3" height="8" style="fill:color-mix(in srgb,var(--gas) 55%,#fff)"/></pattern></defs>
        ${grid}${bars}${line}</svg>
      <div class="vls">${labels}${dots}</div>
      ${N > 14 ? `<span class="ymax">${nl(maxM3 / 1.12, 1)} m³</span>` : ""}` +
      (lineScale && N > 14 ? `<span class="ymax r ${lineMode}">${lineMode === "temp" ? `${nl(lineScale.lmax, 0)} °C` : `€ ${nl(lineScale.lmax, 2)}`}</span>` +
        `<span class="ymin r ${lineMode}">${lineMode === "temp" ? `${nl(lineScale.lmin, 0)} °C` : `€ ${nl(lineScale.lmin, 2)}`}</span>` : "") +
      (N <= 14 ? `<div class="pvl">${lv.map((v, i) => v === null ? "" : `<span class="pl ${lineMode}" style="left:${(((i + 0.5) / N) * 100).toFixed(2)}%">${lineMode === "temp" ? nl(v, 1) + "°" : "€ " + nl(v, 2)}</span>`).join("")}</div>` : "");
    const ax = this._$("#gasaxis");
    ax.style.cssText = `display:grid;grid-template-columns:repeat(${N <= 14 ? N : Math.ceil(N / 5)},1fr);text-align:center;`;
    ax.innerHTML = (N <= 14
      ? days.map((d) => `<span>${d.isToday ? "vand." : DAYS[new Date(d.t).getDay()]}</span>`)
      : days.filter((d, i) => i % 5 === (N - 1) % 5).map((d) => `<span>${new Date(d.t).getDate()} ${MONTHS[new Date(d.t).getMonth()]}</span>`)
    ).join("");

    // kerncijfers
    const full = days.filter((d) => !d.isToday && d.m3 !== null);
    const tot = days.reduce((a, d) => a + (d.m3 || 0), 0);
    // kosten vandaag zoals de Energie-tab ze rekent, als die er zijn
    const dayCost = (d) => (d.isToday && costToday !== null ? costToday : d.m3 !== null && d.price !== null ? d.m3 * d.price : null);
    const cost = days.reduce((a, d) => a + (dayCost(d) ?? 0), 0);
    const avg = full.length ? full.reduce((a, d) => a + d.m3, 0) / full.length : null;
    const td = days[days.length - 1];
    const maxDay = full.reduce((a, d) => (!a || d.m3 > a.m3 ? d : a), null);
    // verbruik per graad-dag (stookgrens 18 °C) over de volle dagen
    const dd = full.filter((d) => d.temp !== null).reduce((a, d) => a + Math.max(0, 18 - d.temp), 0);
    const ddm3 = full.filter((d) => d.temp !== null).reduce((a, d) => a + d.m3, 0);
    this._set("#gasnow", td.m3 === null ? "–" : nl(td.m3, 2));
    this._set("#gasnowsub", avg === null || td.m3 === null ? "" : `gem. ${nl(avg, 2)} m³/dag · ${dayCost(td) !== null ? `€ ${nl(dayCost(td), 2)} vandaag` : ""}`);
    this._$("#gaschips").innerHTML =
      `<span class="chip">${N} dagen <b>${nl(tot, 1)} m³</b> · € ${nl(cost, 2)}</span>` +
      (maxDay ? `<span class="chip">Meeste <b>${nl(maxDay.m3, 1)} m³</b> op ${DAYS[new Date(maxDay.t).getDay()]} ${new Date(maxDay.t).getDate()} ${MONTHS[new Date(maxDay.t).getMonth()]}</span>` : "") +
      (dd > 0.5 ? `<span class="chip">Per graaddag <b>${nl(ddm3 / dd, 2)} m³</b></span>` : "");
  }

  _hideTip() {
    const el = this.shadowRoot?.querySelector("#pricechart");
    if (!el) return;
    el.querySelector(".ptip")?.remove();
    el.querySelectorAll("rect.sel").forEach((r) => r.classList.remove("sel"));
  }

  _priceTip(e) {
    const el = this._$("#pricechart"), d = this._pslots;
    if (!el || !d) return;
    const r = el.getBoundingClientRect();
    const fx = (e.clientX - r.left - 6) / (r.width - 12);
    const i = Math.max(0, Math.min(95, Math.floor(fx * 96)));
    const v = d.slots[i];
    if (v === null || v === undefined) return;
    const t = d0Plus(d.d0, i);
    const tags = [];
    if ((d.sun[i] || 0) >= 150) tags.push(`☀️ zon ${nl(d.sun[i])} W`);
    if (v <= d.cheapLim) tags.push("goedkoop");
    let diff = "";
    if (d.cur !== null && t + 900000 > Date.now()) {
      const dc = (v - d.cur) * 100;
      diff = Math.abs(dc) < 0.05 ? "gelijk aan nu" : `${dc > 0 ? "+" : "−"}${nl(Math.abs(dc), 1)} ct t.o.v. nu`;
    }
    let tip = el.querySelector(".ptip");
    if (!tip) { tip = document.createElement("div"); tip.className = "ptip"; el.appendChild(tip); }
    tip.innerHTML = `<b>${hhmm(new Date(t))}–${hhmm(new Date(t + 900000))}</b><span><strong>${nl(v * 100, 2)}</strong> ct/kWh</span>` +
      (diff ? `<em>${diff}</em>` : "") + (tags.length ? `<em>${tags.join(" · ")}</em>` : "");
    const f = (i + 0.5) / 96;
    tip.style.left = `calc(6px + (100% - 12px) * ${f.toFixed(4)})`;
    tip.style.transform = f < 0.15 ? "translateX(-10%)" : f > 0.85 ? "translateX(-90%)" : "translateX(-50%)";
    el.querySelectorAll("rect.sel").forEach((x) => x.classList.remove("sel"));
    el.querySelector(`rect[data-i="${i}"]`)?.classList.add("sel");
    clearTimeout(this._tipT);
    this._tipT = setTimeout(() => this._hideTip(), 6000);
  }

  _watts(id) {
    const st = this._st(id);
    if (!st) return null;
    const v = parseFloat(st.state);
    if (!Number.isFinite(v)) return null;
    const u = (st.attributes.unit_of_measurement || "W").toLowerCase();
    return u === "kw" ? v * 1000 : u === "mw" ? v * 1e6 : v;
  }

  // ================= dagtotalen uit de Energie-statistieken =================
  // Zelfde bron en rekenwijze als de Energie-tab: de verandering vandaag (vanaf 00:00) van de
  // meters en de kostensensoren uit de Energie-instellingen (recorder/statistic_during_period).
  async _loadToday() {
    if (this._todayBusy || !this._hass) return;
    this._todayBusy = true;
    this._todayTry = Date.now();
    try {
      if (!this._todaySrc) {
        const prefs = await this._hass.callWS({ type: "energy/get_prefs" });
        let cost = {};
        try { cost = (await this._hass.callWS({ type: "energy/info" }))?.cost_sensors || {}; } catch (e) { /* oudere HA */ }
        const S = { imp: [], exp: [], impCost: [], expComp: [], gas: [], gasCost: [], water: [], waterCost: [] };
        const add = (k, id) => { if (id && !S[k].includes(id)) S[k].push(id); };
        for (const src of prefs?.energy_sources || []) {
          if (src.type === "grid") {
            // nieuw formaat: alles op de netbron; oud formaat: lijsten flow_from / flow_to
            for (const f of src.flow_from || [src]) if (f.stat_energy_from) { add("imp", f.stat_energy_from); add("impCost", f.stat_cost || cost[f.stat_energy_from]); }
            for (const f of src.flow_to || [src]) if (f.stat_energy_to) { add("exp", f.stat_energy_to); add("expComp", f.stat_compensation || cost[f.stat_energy_to]); }
          } else if (src.type === "gas" || src.type === "water") {
            add(src.type, src.stat_energy_from);
            add(src.type + "Cost", src.stat_cost || cost[src.stat_energy_from]);
          }
        }
        this._todaySrc = S;
      }
      const S = this._todaySrc, ids = [...new Set(Object.values(S).flat())];
      if (!ids.length) { this._today = null; return; }
      // net als de Energie-tab: alleen volle uren, van 00:00 tot het begin van dit uur
      const day0 = this._dayStart(0), hour0 = Math.floor(Date.now() / 3600000) * 3600000;
      const res = hour0 <= day0 ? ids.map((id) => [id, 0]) : await Promise.all(ids.map((id) => this._hass.callWS({
        type: "recorder/statistic_during_period", statistic_id: id,
        fixed_period: { start_time: new Date(day0).toISOString(), end_time: new Date(hour0).toISOString() },
        types: ["change"], units: { energy: "kWh", volume: "m³" },
      }).then((r) => [id, r?.change ?? 0], () => [id, undefined])));
      const val = Object.fromEntries(res);
      // een totaal telt alleen als alle bronnen ervan een waarde gaven
      const sum = (k) => {
        if (!S[k].length) return null;
        const v = S[k].map((id) => val[id]);
        return v.every((x) => typeof x === "number" && Number.isFinite(x)) ? v.reduce((a, b) => a + b, 0) : null;
      };
      this._today = Object.fromEntries(Object.keys(S).map((k) => [k, sum(k)]));
      this._todayDay = day0;
      this._todayHour = hour0;
      this._gasKey = null; this._waterKey = null;
      this._update();
    } catch (e) { this._today = null; } finally { this._todayBusy = false; }
  }

  // dagtotalen: statistiek als die er is, anders de losse sensor
  _todayVals() {
    const c = this._config;
    const T = !c.today_from_sensors && this._todayDay === this._dayStart(0) ? this._today || {} : {};
    const pick = (k, id) => (typeof T[k] === "number" ? T[k] : id === undefined ? null : this._num(id));
    return {
      from: Object.keys(T).length > 0,
      imp: pick("imp", c.grid_import_today), exp: pick("exp", c.grid_export_today),
      impCost: pick("impCost"), expComp: pick("expComp"),
      gas: pick("gas", c.gas_today), gasCost: pick("gasCost"),
      water: pick("water", c.water_today), waterCost: pick("waterCost"),
    };
  }

  // apparatenlijst uit de Energie-instellingen (zelfde bron als /energy/now), incl. hierarchie via included_in_stat
  async _loadDevs() {
    try {
      const prefs = await this._hass.callWS({ type: "energy/get_prefs" });
      const devs = (prefs.device_consumption || []).filter((d) => d.stat_rate);
      this._devs = devs.map((d) => ({
        entity: d.stat_rate, stat: d.stat_consumption, parent: d.included_in_stat || null,
        name: d.name || null,
      }));
      this._useT = 0;
      this._update();
    } catch (e) { /* geen energie-instellingen: val terug op config.consumers */ }
  }

  _devIcon(d) {
    const n = `${d.name || ""} ${d.entity}`.toLowerCase();
    const map = [["wallbox", "mdi:ev-station"], ["lader", "mdi:ev-station"], ["airco", "mdi:air-conditioner"], ["kachel", "mdi:radiator"],
      ["verwarming", "mdi:radiator"], ["infrarood", "mdi:heat-wave"], ["wasmachine", "mdi:washing-machine"], ["droger", "mdi:tumble-dryer"],
      ["vaatwasser", "mdi:dishwasher"], ["koelkast", "mdi:fridge-outline"], ["centrale", "mdi:water-boiler"], ["cv", "mdi:water-boiler"],
      ["media", "mdi:television"], ["netwerk", "mdi:lan"], ["homelab", "mdi:server"], ["server", "mdi:server"], ["nuc", "mdi:home-assistant"],
      ["homeassistant", "mdi:home-assistant"], ["deco", "mdi:router-wireless"], ["werkplek", "mdi:desktop-tower-monitor"],
      ["verlichting", "mdi:lightbulb-group"], ["light", "mdi:lightbulb-group"], ["bewaking", "mdi:cctv"], ["camera", "mdi:cctv"], ["gangkast", "mdi:server-network"]];
    const hit = map.find(([k]) => n.includes(k));
    return d.icon || (hit ? hit[1] : "mdi:power-plug");
  }

  _renderUse() {
    const now = Date.now();
    if (this._useT && now - this._useT < 2000) return;
    this._useT = now;
    const c = this._config;
    if (this._devs === undefined && !this._devsLoading) { this._devsLoading = true; this._loadDevs(); }
    const src = this._devs && this._devs.length ? this._devs : (c.consumers || []).map((x) => ({ ...x, parent: null }));
    const nameOf = (d) => d.name || (this._st(d.entity)?.attributes.friendly_name || d.entity).replace(/\s+(vermogen|power)$/i, "");
    const all = src.map((d) => ({ ...d, w: this._watts(d.entity) })).filter((d) => d.w !== null);
    const top = all.filter((d) => !d.parent);
    const kids = (d) => all.filter((k) => k.parent && k.parent === d.stat);
    const load = this._num(c.load_power);
    const loadW = load === null ? null : load * 1000;
    const measured = top.reduce((a, d) => a + Math.max(0, d.w), 0);
    const rest = loadW === null ? null : Math.max(0, loadW - measured);
    const active = top.filter((d) => d.w >= 1).sort((p, q) => q.w - p.w);
    const shown = active.slice(0, c.consumers_max || 8);
    const others = top.filter((d) => !shown.includes(d)).reduce((a, d) => a + Math.max(0, d.w), 0);
    const COLORS = ["orange", "green", "cyan", "yellow", "purple", "red", "teal", "slate"].map((k) => `var(--${k})`);
    const fmtW = (w) => (w >= 1000 ? `${nl(w / 1000, 2)} kW` : `${nl(w)} W`);
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

    this._set("#uload", loadW === null ? "\u2013" : nl(loadW));
    this._set("#usub", loadW === null ? "" : `${fmtW(measured)} gemeten \u00b7 ${fmtW(rest)} overig`);
    this._set("#ucount", `${active.length} van ${top.length} actief`);

    const total = Math.max(loadW || 0, measured, 1);
    this._$("#ustack").innerHTML =
      shown.map((d, i) => `<i style="width:${((d.w / total) * 100).toFixed(2)}%;background:${COLORS[i % COLORS.length]}"></i>`).join("") +
      (others > 0 ? `<i style="width:${((others / total) * 100).toFixed(2)}%;background:var(--dim)"></i>` : "") +
      (rest ? `<i class="rest" style="width:${((rest / total) * 100).toFixed(2)}%"></i>` : "");

    const max = Math.max(1, ...shown.map((d) => d.w));
    this._$("#ulist").innerHTML = shown.length
      ? shown.map((d, i) => {
        const ks = kids(d).filter((k) => k.w >= 1).sort((p, q) => q.w - p.w);
        const sub = ks.length ? `<div class="usub">${ks.map((k) => `<span data-ent="${k.entity}">${esc(nameOf(k))} <b>${fmtW(k.w)}</b></span>`).join("")}</div>` : "";
        return `<div class="ur${d.w >= 50 ? " hot" : ""}" data-ent="${d.entity}">
          <ha-icon icon="${this._devIcon(d)}" style="color:${COLORS[i % COLORS.length]}"></ha-icon>
          <span class="un">${esc(nameOf(d))}</span>
          <span class="ub"><i style="width:${((d.w / max) * 100).toFixed(1)}%;background:${COLORS[i % COLORS.length]}"></i></span>
          <b>${fmtW(d.w)}</b>${sub}
        </div>`;
      }).join("")
      : `<div class="empty">Niets actief gemeten</div>`;
    this._$("#ulist").querySelectorAll("[data-ent]").forEach((el) => el.addEventListener("click", (e) => { e.stopPropagation(); this._moreInfo(el.dataset.ent); }));

    const sb = this._watts(c.standby_power);
    this._set("#ufoot", [others > 0 ? `Overige apparaten ${fmtW(others)}` : "", rest !== null ? `Niet gemeten ${fmtW(rest)}` : "", sb !== null ? `sluimerverbruik ${fmtW(sb)}` : ""]
      .filter(Boolean).join(" \u00b7 ") + (this._devs && this._devs.length ? " \u00b7 bron: Energie-instellingen" : ""));
  }

  // ================= verwarmingsadvies =================
  // Warmteprijs = wat 1 kWh warmte kost. Gas: gasprijs / (kWh per m3 x ketelrendement).
  // Warmtepomp/airco: stroomprijs / COP, met COP geschat uit de buitentemperatuur.
  _heatCalc() {
    const c = this._config;
    const num = (v, d) => { const x = parseFloat(v); return Number.isFinite(x) ? x : d; };
    // zonder 'till' loopt een prijs tot de volgende (of een kwartier, als laatste)
    const list = (id) => {
      const l = (this._st(id)?.attributes?.prices || [])
        .map((p) => ({ from: new Date(p.from ?? p.start).getTime(), till: new Date(p.till ?? p.end).getTime(), price: parseFloat(p.price ?? p.value) }))
        .filter((p) => Number.isFinite(p.price) && Number.isFinite(p.from))
        .sort((a, b) => a.from - b.from);
      l.forEach((p, i) => { if (!Number.isFinite(p.till) || p.till <= p.from) p.till = l[i + 1] ? l[i + 1].from : p.from + 900000; });
      return l;
    };
    const now = Date.now();
    const el = list(c.price).filter((p) => p.till > now);
    const gasNow = this._num(c.gas_price);
    if (!el.length || gasNow === null) return null;
    const gasList = list(c.gas_price);
    const gasAt = (t) => { const g = gasList.find((p) => p.from <= t && t < p.till); return g ? g.price : gasNow; };
    const kwh = num(c.gas_kwh_per_m3, 9.77), eff = num(c.gas_efficiency, 0.9);
    const gasHeat = (t) => gasAt(t) / (kwh * eff);
    const c5 = num(c.cop_at_5, 3), sl = num(c.cop_slope, 0.08), cmin = num(c.cop_min, 1.5), cmax = num(c.cop_max, 5);
    const cop = (T) => (T === null ? c5 : Math.min(cmax, Math.max(cmin, c5 + sl * (T - 5))));
    let tNow = this._num(c.outside_temp);
    if (tNow === null) { const w = parseFloat(this._st(this._wid())?.attributes?.temperature); tNow = Number.isFinite(w) ? w : null; }
    const fc = (this._hourly || []).map((f) => ({ t: new Date(f.datetime).getTime(), temp: parseFloat(f.temperature) }))
      .filter((f) => Number.isFinite(f.t) && Number.isFinite(f.temp));
    const tempAt = (t) => {
      if (t - now < 3600000 || !fc.length) return tNow;
      let best = null;
      for (const f of fc) if (!best || Math.abs(f.t + 1800000 - t) < Math.abs(best.t + 1800000 - t)) best = f;
      return Math.abs(best.t + 1800000 - t) <= 3 * 3600000 ? best.temp : tNow;
    };
    const MARGIN = 0.003; // 0,3 ct: daaronder "gelijk"
    const pick = (hp, gas) => (hp < gas - MARGIN ? "hp" : hp > gas + MARGIN ? "gas" : "eq");
    // zekerheid: houdt het advies stand als de COP (incl. temperatuurverwachting) m% hoger of lager uitvalt?
    const SURE = ["zeker", "vrij zeker", "minder zeker", "onzeker"];
    const level = (r, m) => {
      if (r.advice === "mix") return 2;
      if (r.advice === "eq") return 3;
      const holds = (f) => pick(r.hp / (1 - m * f), r.gas) === r.advice && pick(r.hp / (1 + m * f), r.gas) === r.advice;
      return holds(1) ? 0 : holds(0.5) ? 1 : holds(0.25) ? 2 : 3;
    };
    const win = (end) => {
      let w = 0, sp = 0, sh = 0, sg = 0, sc = 0, st = 0, wt = 0, cheap = 0, last = now;
      for (const p of el) {
        const a = Math.max(p.from, now), b = Math.min(p.till, end), d = b - a;
        if (d <= 0) continue;
        const mid = (a + b) / 2, T = tempAt(mid), k = cop(T), h = p.price / k, g = gasHeat(mid);
        w += d; sp += p.price * d; sh += h * d; sg += g * d; sc += k * d; last = b;
        if (T !== null) { st += T * d; wt += d; }
        if (h < g) cheap += d;
      }
      if (!w) return null;
      const hp = sh / w, gas = sg / w, share = cheap / w;
      // deels het een, deels het ander: dan is wisselen het goedkoopst
      const advice = share > 0.15 && share < 0.85 ? "mix" : pick(hp, gas);
      return { price: sp / w, hp, gas, cop: sc / w, temp: wt ? st / wt : null, share, end: last, short: last < end - 60000, advice };
    };
    const cur = el.find((p) => p.from <= now && now < p.till) || el[0];
    // eerstvolgende omslag binnen 4 uur
    const advAt = (p) => { const m = (Math.max(p.from, now) + p.till) / 2; return pick(p.price / cop(tempAt(m)), gasHeat(m)); };
    const a0 = advAt(cur);
    let sw = null;
    for (const p of el) { if (p.from <= now || p.from > now + 4 * 3600000) continue; const a = advAt(p); if (a !== a0 && a !== "eq") { sw = { t: p.from, advice: a }; break; } }
    // 24 uur als de prijzen zo ver bekend zijn (meestal na 13:00), anders tot middernacht
    const lastTill = el[el.length - 1].till;
    const P = [
      { k: "now", label: "Nu", m: 0.1, r: win(cur.till) },
      { k: "h4", label: "Komende 4 uur", m: 0.15, r: win(now + 4 * 3600000) },
      { k: "h12", label: "Komende 12 uur", m: 0.2, r: win(now + 12 * 3600000) },
      lastTill >= now + 24 * 3600000 - 60000
        ? { k: "h24", label: "Komende 24 uur", m: 0.3, r: win(now + 24 * 3600000) }
        : { k: "day", label: "Rest van vandaag", m: 0.3, r: win(this._dayStart(1)) },
    ];
    P.forEach((p) => { p.lvl = p.r ? level(p.r, p.m) : 3; p.sure = SURE[p.lvl]; });
    return { tNow, periods: P, sw, forecast: fc.length > 0 };
  }

  _renderHeat() {
    const chip = this._$("#heatchip");
    const pg = this._$("#hgrid");
    if (!chip && !pg) return;
    const c = this._config;
    const key = `${this._lastQ}|${this._st(c.price)?.last_updated}|${this._st(c.gas_price)?.last_updated}|${this._st(c.outside_temp)?.state}|${c.outside_temp ? "" : this._st(this._wid())?.last_updated}|${this._hourly?.length}|${this._pop}`;
    if (key === this._heatKey) return;
    this._heatKey = key;
    const H = this._heatCalc();
    if (chip) chip.hidden = !H || !H.periods[0].r;
    if (!H || !H.periods[0].r) return;
    const name = c.heat_pump_name || "Airco";
    const _e = (t) => String(t ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    const ICON = { hp: "mdi:heat-pump-outline", gas: "mdi:fire", eq: "mdi:scale-balance", mix: "mdi:swap-horizontal" };
    const WORD = { hp: name, gas: "Gas", eq: "Gelijk", mix: "Wisselen" };
    const ct = (v) => nl(v * 100, 1);
    const n = H.periods[0].r;
    const diff = Math.abs(n.gas - n.hp);
    if (chip) {
      chip.className = `heat ${n.advice}`;
      chip.setAttribute("aria-label", `Verwarmingsadvies: ${n.advice === "eq" ? "gas en " + name + " ongeveer gelijk" : WORD[n.advice] + " goedkoper"}`);
      this._$("#heaticon").setAttribute("icon", ICON[n.advice]);
    }
    this._set("#heatwhat", n.advice === "eq" ? "Gas ≈ " + name : `${WORD[n.advice]} goedkoper`);
    this._set("#heatsub", H.sw ? `vanaf ${hhmm(new Date(H.sw.t))} ${WORD[H.sw.advice].toLowerCase()}` : n.advice === "eq" ? "nu" : `${ct(diff)} ct/kWh warmte`);
    if (!pg || this._pop !== "heat") return;
    this._set("#hsub", H.tNow === null ? "" : ` · buiten ${nl(H.tNow, 1)} °C`);
    this._$("#hnow").className = `hnow ${n.advice}`;
    this._$("#hnow").innerHTML = `<ha-icon icon="${ICON[n.advice]}"></ha-icon>
      <div><b>${n.advice === "eq" ? `Nu maakt het weinig uit` : n.advice === "hp" ? `Nu is de ${_e(name).toLowerCase()} goedkoper` : `Nu is gas goedkoper`}</b>
      <span>${_e(name)} ${ct(n.hp)} ct · gas ${ct(n.gas)} ct per kWh warmte${n.advice === "eq" ? "" : ` · scheelt ${ct(diff)} ct`}</span>
      ${H.sw ? `<span>Vanaf ${hhmm(new Date(H.sw.t))} is ${H.sw.advice === "gas" ? "gas" : "de " + _e(name).toLowerCase()} goedkoper</span>` : ""}</div>`;
    const max = Math.max(...H.periods.filter((p) => p.r).map((p) => Math.max(p.r.hp, p.r.gas))) * 1.08;
    const bar = (lbl, v, cls) => `<div class="hbar"><span>${lbl}</span><i><em class="${cls}" style="width:${Math.max(3, (v / max) * 100).toFixed(1)}%"></em></i><b>${ct(v)}</b></div>`;
    pg.innerHTML = H.periods.map((p) => {
      const r = p.r;
      if (!r) return `<div class="hcard"><h4>${p.label}</h4><small class="hrow"></small><div class="hsure"></div><div class="nodata">Geen prijzen</div><small class="hsplit"></small><div></div><div></div><div></div></div>`;
      const split = `${_e(name).toLowerCase()} ${nl(r.share * 100)}% · gas ${nl((1 - r.share) * 100)}%`;
      return `<div class="hcard ${r.advice}">
        <h4>${p.label}</h4>
        <small class="hrow">tot ${hhmm(new Date(r.end))}${r.short ? " (prijzen tot hier)" : ""}</small>
        <div class="hsure"><span class="sure s${p.lvl}">${p.sure}</span></div>
        <div class="hadv"><ha-icon icon="${ICON[r.advice]}"></ha-icon><b>${WORD[r.advice]}</b></div>
        <small class="hsplit">${r.advice === "eq" || r.share === 0 || r.share === 1 ? "" : split}</small>
        ${bar(_e(name), r.hp, "hp")}${bar("Gas", r.gas, "gas")}
        <div class="hmeta"><span>stroom ${ct(r.price)} ct</span><span>COP ≈ ${nl(r.cop, 1)}</span>${r.temp === null ? "" : `<span>${p.k === "now" ? "" : "gem. "}${nl(r.temp, 1)} °C</span>`}</div>
      </div>`;
    }).join("");
    const kwh = parseFloat(c.gas_kwh_per_m3) || 9.77, eff = parseFloat(c.gas_efficiency) || 0.9;
    const c5 = parseFloat(c.cop_at_5) || 3, sl = parseFloat(c.cop_slope); const slope = Number.isFinite(sl) ? sl : 0.08;
    this._set("#hfoot", `Bedragen in ct per kWh warmte. Gas: gasprijs ÷ (${nl(kwh, 2)} kWh/m³ × ${nl(eff * 100)}% ketelrendement). ${name}: stroomprijs ÷ COP; COP geschat uit de buitentemperatuur (${nl(c5, 1)} bij 5 °C, ${nl(slope, 2)} per graad). Stroomprijzen liggen vast; de onzekerheid zit in de temperatuurverwachting${H.forecast ? "" : " (geen uurverwachting beschikbaar: huidige temperatuur gebruikt)"} en de COP-schatting. Zeker = het advies blijft hetzelfde als de COP 10% (nu) tot 30% (24 uur) anders uitvalt. Eigen zonnestroom en thuisaccu zijn niet meegerekend.`);
  }

  // ================= popups =================
  _openPop(kind) {
    this._pop = kind;
    const m = this._$("#modal");
    if (!m) return;
    m.hidden = false;
    m.querySelectorAll(".mpage").forEach((p) => { p.hidden = p.id !== `m-${kind}`; });
    if (kind === "acc") { this._accT = 0; this._skKey = null; this._a24Key = null; this._loadAcc24(); }
    this._useT = 0;
    this._heatKey = null;
    this._update();
  }

  _closePop() {
    this._pop = null;
    const m = this._$("#modal");
    if (m) m.hidden = true;
  }

  // ================= water =================
  _renderWater() {
    const c = this._config, g = this._gas;
    const N = this._waterDays || 7;
    this.shadowRoot.querySelectorAll('[data-tabs="waterrange"] button').forEach((b) => b.classList.toggle("on", +b.dataset.day === N));
    const TW = this._todayVals();
    const todayM3 = TW.water, flow = this._num(c.water_flow);
    const price = TW.waterCost !== null && TW.water ? TW.waterCost / TW.water : this._num(c.water_price);
    const wl = this._$("#wlive");
    if (wl) {
      wl.classList.toggle("on", (flow || 0) > 0);
      wl.innerHTML = `<ha-icon icon="mdi:water"></ha-icon>${flow === null ? "–" : nl(flow, 1)} L/min nu`;
    }
    const key = `${N}|${todayM3}|${price}|${g?.water ? Object.keys(g.water).length : 0}|${this._lastQ}`;
    if (!g || !g.water || key === this._waterKey) return;
    this._waterKey = key;
    const days = [];
    for (let i = N - 1; i >= 0; i--) {
      const t = this._dayStart(-i), isToday = i === 0;
      const pick = (m) => { for (const k in m) if (Math.abs(+k - t) < 7200000) return m[k]; return null; };
      const m3 = isToday ? (todayM3 ?? pick(g.water)) : pick(g.water);
      days.push({ t, isToday, l: m3 === null ? null : m3 * 1000 });
    }
    const vals = days.map((d) => d.l).filter((v) => v !== null);
    if (!vals.length) { this._$("#waterchart").innerHTML = `<div class="nodata">Geen waterdata</div>`; return; }
    const W = 960, H = 200, top = 22, bw = W / N;
    const maxL = Math.max(20, ...vals) * 1.12;
    const yb = (v) => H - (v / maxL) * (H - top);
    let grid = "";
    for (let k = 1; k <= 3; k++) { const gy = H - (k / 4) * (H - top); grid += `<line class="grid" x1="0" y1="${gy.toFixed(1)}" x2="${W}" y2="${gy.toFixed(1)}" vector-effect="non-scaling-stroke"/>`; }
    const bars = days.map((d, i) => {
      if (d.l === null) return "";
      const h = Math.max(2, H - yb(d.l));
      const x = i * bw + bw * (N > 14 ? 0.14 : 0.2), w = bw * (N > 14 ? 0.72 : 0.6);
      return `<rect class="wbar${d.isToday ? " today" : ""}" x="${x.toFixed(1)}" y="${(H - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${N > 14 ? 2 : 4}"/>`;
    }).join("");
    const labels = N <= 14
      ? days.map((d, i) => `<span class="vl w" style="left:${(((i + 0.5) / N) * 100).toFixed(2)}%;bottom:calc(${((H - yb(d.l ?? 0)) / H * 100).toFixed(1)}% - 18px)">${d.l === null ? "" : nl(d.l)}</span>`).join("")
      : "";
    this._$("#waterchart").innerHTML =
      `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <defs><linearGradient id="wg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--water)"/><stop offset="1" style="stop-color:var(--water2);stop-opacity:.55"/></linearGradient>
        <pattern id="wp" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" style="fill:var(--water)" opacity=".5"/><rect width="3" height="8" style="fill:color-mix(in srgb,var(--water) 55%,#fff)"/></pattern></defs>
        ${grid}${bars}</svg><div class="vls">${labels}</div>${N > 14 ? `<span class="ymax">${nl(maxL / 1.12)} L</span>` : ""}`;
    const ax = this._$("#wateraxis");
    ax.style.cssText = `display:grid;grid-template-columns:repeat(${N <= 14 ? N : Math.ceil(N / 5)},1fr);text-align:center;`;
    ax.innerHTML = (N <= 14
      ? days.map((d) => `<span>${d.isToday ? "vand." : DAYS[new Date(d.t).getDay()]}</span>`)
      : days.filter((d, i) => i % 5 === (N - 1) % 5).map((d) => `<span>${new Date(d.t).getDate()} ${MONTHS[new Date(d.t).getMonth()]}</span>`)).join("");
    const full = days.filter((d) => !d.isToday && d.l !== null);
    const tot = days.reduce((a, d) => a + (d.l || 0), 0);
    const avg = full.length ? full.reduce((a, d) => a + d.l, 0) / full.length : null;
    const td = days[days.length - 1];
    const maxDay = full.reduce((a, d) => (!a || d.l > a.l ? d : a), null);
    this._set("#wnow", td.l === null ? "–" : nl(td.l));
    this._set("#wsub", avg === null ? "" : `gem. ${nl(avg)} L/dag${price !== null && td.l !== null ? ` · € ${nl((td.l / 1000) * price, 2)} vandaag` : ""}`);
    this._$("#waterchips").innerHTML =
      `<span class="chip">${N} dagen <b>${tot >= 1000 ? `${nl(tot / 1000, 2)} m³` : `${nl(tot)} L`}</b>${price !== null ? ` · € ${nl((tot / 1000) * price, 2)}` : ""}</span>` +
      (maxDay ? `<span class="chip">Meeste <b>${nl(maxDay.l)} L</b> op ${DAYS[new Date(maxDay.t).getDay()]} ${new Date(maxDay.t).getDate()} ${MONTHS[new Date(maxDay.t).getMonth()]}</span>` : "") +
      (avg !== null ? `<span class="chip">≈ <b>${nl(avg / 60, 1)}</b> douchebeurten/dag</span>` : "");
  }

  // ================= accu-popup =================
  async _loadAcc24() {
    const c = this._config;
    const ids = [c.pv_power, c.load_power, c.battery_power, c.battery_soc];
    try {
      const res = await this._hass.callWS({
        type: "history/history_during_period",
        start_time: new Date(Date.now() - 24 * 3600000).toISOString(),
        end_time: new Date().toISOString(),
        entity_ids: ids.filter(Boolean), minimal_response: true, no_attributes: true, significant_changes_only: false,
      });
      const conv = (arr) => (arr || []).map((x) => ({
        t: x.lu !== undefined ? x.lu * 1000 : new Date(x.last_updated || x.last_changed).getTime(),
        v: parseFloat(x.s !== undefined ? x.s : x.state),
      })).filter((x) => Number.isFinite(x.v)).sort((p, q) => p.t - q.t);
      this._a24 = ids.map((id) => conv(res[id]));
      this._a24At = Date.now();
      this._a24Key = null;
      this._accT = 0;
      this._update();
    } catch (e) { /* geen historie */ }
  }

  _gauge(frac, color, zero = null) {
    const r = 40, C = 2 * Math.PI * r, arc = 0.75 * C;
    frac = Math.max(0, Math.min(1, frac || 0));
    let dash, off;
    if (zero === null) { dash = arc * frac; off = 0; }
    else { const a = Math.min(frac, zero), b = Math.max(frac, zero); dash = arc * (b - a); off = -arc * a; }
    const zeroTick = zero === null ? "" : (() => {
      const ang = (135 + 270 * zero) * Math.PI / 180;
      return `<line x1="${50 + 33 * Math.cos(ang)}" y1="${50 + 33 * Math.sin(ang)}" x2="${50 + 47 * Math.cos(ang)}" y2="${50 + 47 * Math.sin(ang)}" style="stroke:color-mix(in srgb,var(--ink) 50%,transparent)" stroke-width="1.5"/>`;
    })();
    return `<svg viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="${r}" fill="none" style="stroke:color-mix(in srgb,var(--ink) 8%,transparent)" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${arc.toFixed(1)} ${C.toFixed(1)}" transform="rotate(135 50 50)"/>
      <circle cx="50" cy="50" r="${r}" fill="none" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${Math.max(0.01, dash).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(135 50 50)"
        style="stroke:${color};filter:drop-shadow(0 0 4px ${color})"/>${zeroTick}</svg>`;
  }

  _periodRange(per, off) {
    const d = new Date(); d.setHours(0, 0, 0, 0);
    let s, e, label;
    if (per === "week") {
      const dow = (d.getDay() + 6) % 7;
      s = new Date(d); s.setDate(d.getDate() - dow + off * 7);
      e = new Date(s); e.setDate(s.getDate() + 7);
      const l = new Date(e); l.setDate(e.getDate() - 1);
      label = `${s.getDate()} ${MONTHS[s.getMonth()]} – ${l.getDate()} ${MONTHS[l.getMonth()]}`;
    } else if (per === "month") {
      s = new Date(d.getFullYear(), d.getMonth() + off, 1);
      e = new Date(d.getFullYear(), d.getMonth() + off + 1, 1);
      label = s.toLocaleDateString("nl-NL", { month: "long", year: "numeric" });
    } else {
      s = new Date(d); s.setDate(d.getDate() + off);
      e = new Date(s); e.setDate(s.getDate() + 1);
      label = off === 0 ? "vandaag" : off === -1 ? "gisteren" : `${DAYS[s.getDay()]} ${s.getDate()} ${MONTHS[s.getMonth()]}`;
    }
    return { s, e, label };
  }

  async _loadSankey(per, off) {
    const c = this._config;
    const { s, e } = this._periodRange(per, off);
    const ids = [c.acc_pv, c.acc_batt_out, c.acc_grid_in, c.acc_batt_in, c.acc_load, c.acc_grid_out];
    try {
      const res = await this._hass.callWS({
        type: "recorder/statistics_during_period", start_time: s.toISOString(), end_time: e.toISOString(),
        statistic_ids: ids.filter(Boolean), period: per === "day" ? "hour" : "day", types: ["change"], units: { energy: "kWh" },
      });
      const sum = (id) => (res[id] || []).reduce((a, r) => a + (r.change || 0), 0);
      const v = { pv: sum(c.acc_pv), bout: sum(c.acc_batt_out), gin: sum(c.acc_grid_in), bin: sum(c.acc_batt_in), load: sum(c.acc_load), gout: sum(c.acc_grid_out) };
      this._skCache = this._skCache || {};
      this._skCache[`${per}|${off}`] = { v, at: Date.now() };
      this._skKey = null; this._accT = 0; this._update();
    } catch (err) { /* geen statistieken */ }
  }

  _drawSankey(v) {
    const fmt = (x) => `${nl(x, x >= 100 ? 0 : x >= 10 ? 1 : 2)} kWh`;
    const srcs = [{ k: "Zon", v: v.pv, c: "var(--sk-sun)" }, { k: "Accu", v: v.bout, c: "var(--sk-batt)" }, { k: "Net", v: v.gin, c: "var(--sk-grid)" }].filter((x) => x.v > 0.005);
    const tgts = [{ k: "Accu", v: v.bin, c: "var(--sk-batt)" }, { k: "Huis", v: v.load, c: "var(--sk-home)" }, { k: "Teruglevering", v: v.gout, c: "var(--sk-out)" }].filter((x) => x.v > 0.005);
    if (!srcs.length || !tgts.length) return `<div class="nodata">Geen data voor deze periode</div>`;
    // toewijzing: zon → huis, accu, net · accu → huis, net · net → huis, accu
    const rem = {}; tgts.forEach((t) => { rem[t.k] = t.v; });
    const order = { Zon: ["Huis", "Accu", "Teruglevering"], Accu: ["Huis", "Teruglevering"], Net: ["Huis", "Accu"] };
    const flows = [];
    srcs.forEach((sx) => {
      let left = sx.v;
      (order[sx.k] || []).forEach((tk) => {
        if (left <= 0 || !(tk in rem) || (sx.k === "Accu" && tk === "Accu")) return;
        const f = Math.min(left, rem[tk]);
        if (f > 0.001) { flows.push({ s: sx, t: tgts.find((t) => t.k === tk), v: f }); left -= f; rem[tk] -= f; }
      });
    });
    // tweede ronde: bestemmingen die nog niets kregen (meetverschillen, accu-handel) vullen uit wat bronnen over hebben
    const second = { Teruglevering: ["Accu", "Zon"], Accu: ["Net", "Zon"], Huis: ["Net", "Accu", "Zon"] };
    tgts.forEach((t) => {
      if (rem[t.k] <= 0.001) return;
      (second[t.k] || []).forEach((sk) => {
        const sx = srcs.find((x) => x.k === sk);
        if (!sx || rem[t.k] <= 0.001) return;
        const used = flows.filter((f) => f.s === sx).reduce((a, f) => a + f.v, 0);
        const f = Math.min(rem[t.k], Math.max(0, sx.v - used) || rem[t.k]);
        const ex = flows.find((x) => x.s === sx && x.t === t);
        if (ex) ex.v += f; else flows.push({ s: sx, t, v: f });
        rem[t.k] -= f;
      });
    });
    const H = 300, gap = 12, nMax = Math.max(srcs.length, tgts.length), minH = 58;
    const sumL = srcs.reduce((a, x) => a + x.v, 0), sumR = tgts.reduce((a, x) => a + x.v, 0);
    const avail = H - gap * (nMax - 1);
    const kL = (H - gap * (srcs.length - 1)) / sumL, kR = (H - gap * (tgts.length - 1)) / sumR;
    const k = Math.min(kL, kR, avail / Math.max(sumL, sumR));
    const place = (arr, sum) => {
      // hoogte naar verhouding, met minimum voor leesbaarheid; daarna opschalen tot volle hoogte
      let hs = arr.map((x) => Math.max(minH, x.v * k));
      const tot = hs.reduce((a, h) => a + h, 0) + gap * (arr.length - 1);
      const f = H / tot; hs = hs.map((h) => h * f);
      let y = 0;
      arr.forEach((x, i) => { x.y = y; x.h = hs[i]; x.oy = 0; x.pct = (x.v / sum) * 100; y += hs[i] + gap; });
    };
    place(srcs, sumL); place(tgts, sumR);
    srcs.forEach((x) => { x.fsum = Math.max(x.v, flows.filter((f) => f.s === x).reduce((a, f) => a + f.v, 0)); });
    tgts.forEach((x) => { x.fsum = Math.max(x.v, flows.filter((f) => f.t === x).reduce((a, f) => a + f.v, 0)); });
    const X1 = 300, X2 = 700, MX = 500;
    let paths = "", dots = "";
    flows.forEach((f, i) => {
      const hs = (f.v / f.s.fsum) * f.s.h, ht = (f.v / f.t.fsum) * f.t.h;
      const y0 = f.s.y + f.s.oy, y1 = y0 + hs; f.s.oy += hs;
      const z0 = f.t.y + f.t.oy, z1 = z0 + ht; f.t.oy += ht;
      const gid = `sk${i}`;
      paths += `<defs><linearGradient id="${gid}" x1="0" x2="1"><stop offset="0" style="stop-color:${f.s.c};stop-opacity:.55"/><stop offset="1" style="stop-color:${f.t.c};stop-opacity:.55"/></linearGradient></defs>
        <path d="M${X1} ${y0} C${MX} ${y0},${MX} ${z0},${X2} ${z0} L${X2} ${z1} C${MX} ${z1},${MX} ${y1},${X1} ${y1} Z" fill="url(#${gid})"/>`;
      const cy0 = (y0 + y1) / 2, cz0 = (z0 + z1) / 2;
      dots += `<circle r="4" style="fill:${f.s.c}" opacity=".9"><animateMotion dur="${(3 + i * 0.4).toFixed(1)}s" repeatCount="indefinite" path="M${X1} ${cy0} C${MX} ${cy0},${MX} ${cz0},${X2} ${cz0}"/></circle>`;
    });
    const node = (x, side) => `<div class="snode ${side}" style="top:${x.y.toFixed(1)}px;height:${x.h.toFixed(1)}px;background:${x.c}">
        <span class="spill">${x.k}</span><b>${fmt(x.v)}</b>${x.h > 84 ? `<small>${nl(x.pct)}%</small>` : ""}</div>`;
    return `<div class="sankey" style="height:${H}px">
      <svg viewBox="0 0 1000 ${H}" preserveAspectRatio="none">${paths}${dots}</svg>
      ${srcs.map((x) => node(x, "l")).join("")}${tgts.map((x) => node(x, "r")).join("")}</div>`;
  }

  _renderAcc() {
    if (this._pop !== "acc") return;
    const now = Date.now();
    if (this._accT && now - this._accT < 2000) return;
    this._accT = now;
    const c = this._config;
    const pv = this._num(c.pv_power), load = this._num(c.load_power), soc = this._num(c.battery_soc);
    const batt = this._num(c.battery_power), grid = this._num(c.grid_power);
    const kw = (v) => (v === null ? "–" : nl(Math.abs(v), 2));
    const d = (id) => { const v = this._num(id); return v === null ? "–" : `${nl(v, 1)} kWh`; };
    const ems = this._st(c.ems_mode)?.state, run = this._st(c.running_state)?.state;
    this._set("#aems", [ems ? `EMS: ${ems.replace(/_/g, " ")}` : "", run ? run.replace(/_/g, " ") : ""].filter(Boolean).join(" · "));
    const socCol = soc === null ? "var(--dim)" : soc < 20 ? "var(--red)" : soc < 50 ? "var(--orange)" : "var(--green)";
    const gridCol = grid !== null && grid < 0 ? "var(--green)" : (grid || 0) > 5 ? "var(--red)" : "var(--orange)";
    const G = (id, svg, val, unit, label, sub, more) => {
      const el = this._$(id); if (!el) return;
      el.innerHTML = `<div class="gsvg">${svg}<div class="gv"><b>${val}</b><small>${unit}</small></div></div><div class="gl">${label}</div><div class="gs">${sub}</div>`;
      el.dataset.more = more;
    };
    G("#g-pv", this._gauge((pv || 0) / (c.pv_max || 5), "var(--yellow)"), kw(pv), "kW", "Zon", `${d(c.pv_today)} vandaag`, "pv_power");
    G("#g-load", this._gauge((load || 0) / (c.load_max || 10), (load || 0) > 7 ? "var(--red)" : (load || 0) > 4 ? "var(--orange)" : "var(--cyan)"), kw(load), "kW", "Thuis", `${d(c.load_today)} vandaag`, "load_power");
    G("#g-soc", this._gauge((soc || 0) / 100, socCol), soc === null ? "–" : nl(soc), "%", "Accu",
      batt === null || Math.abs(batt) < 0.02 ? "in rust" : `${batt > 0 ? "laden" : "ontladen"} ${kw(batt)} kW`, "battery_soc");
    const gmin = -(c.grid_export_max || 6), gmax = c.grid_max || 10;
    G("#g-grid", this._gauge(((grid || 0) - gmin) / (gmax - gmin), gridCol, (0 - gmin) / (gmax - gmin)), kw(grid), "kW",
      grid !== null && grid < 0 ? "Net · teruglevering" : "Net · afname", `${d(c.grid_import_today)} afgenomen`, "grid_power");

    // gezondheid
    const t = (id, dec = 1, u = "") => { const v = this._num(id); return v === null ? "–" : `${nl(v, dec)}${u}`; };
    const gs = this._st(c.grid_status)?.state;
    this._$("#ahealth").innerHTML =
      `<span class="chip" data-more2="${c.soh}"><ha-icon icon="mdi:heart-pulse"></ha-icon>Gezondheid <b>${t(c.soh, 0, "%")}</b></span>` +
      `<span class="chip" data-more2="${c.cell_temp}"><ha-icon icon="mdi:thermometer"></ha-icon>Cel <b>${t(c.cell_temp, 1, " °C")}</b></span>` +
      `<span class="chip" data-more2="${c.pcs_temp}"><ha-icon icon="mdi:thermometer-lines"></ha-icon>Omvormer <b>${t(c.pcs_temp, 1, " °C")}</b></span>` +
      `<span class="chip${gs && gs !== "on_grid" ? " warn" : ""}" data-more2="${c.grid_status}"><ha-icon icon="mdi:power-plug"></ha-icon>Net <b>${gs === "on_grid" ? "verbonden" : gs ? gs.replace(/_/g, " ") : "–"}</b></span>` +
      `<span class="chip"><ha-icon icon="mdi:battery-charging-outline"></ha-icon>Vandaag <b>+${d(c.batt_in_today)}</b> / <b>−${d(c.batt_out_today)}</b></span>`;
    this._$("#ahealth").querySelectorAll("[data-more2]").forEach((el) => { el.onclick = () => this._moreInfo(el.dataset.more2); });

    // stroomdiagram
    const per = this._skPer || "day", off = this._skOff || 0;
    const { label } = this._periodRange(per, off);
    this._set("#sk-date", label);
    const nx = this._$("#sk-next"); if (nx) nx.disabled = off >= 0;
    let v = null;
    if (per === "day" && off === 0) {
      v = { pv: this._num(c.pv_today) || 0, bout: this._num(c.batt_out_today) || 0, gin: this._num(c.grid_import_today) || 0,
        bin: this._num(c.batt_in_today) || 0, load: this._num(c.load_today) || 0, gout: this._num(c.grid_export_today) || 0 };
    } else {
      const ck = `${per}|${off}`, hit = this._skCache?.[ck];
      if (hit) v = hit.v;
      if (!hit || (off === 0 && Date.now() - hit.at > 5 * 60000)) {
        if (this._skLoading !== ck) { this._skLoading = ck; this._loadSankey(per, off).finally(() => { this._skLoading = null; }); }
      }
    }
    const skKey = v ? `${per}|${off}|${Object.values(v).map((x) => x.toFixed(2)).join(",")}` : `${per}|${off}|loading`;
    if (skKey !== this._skKey) {
      this._skKey = skKey;
      this._$("#sankey").innerHTML = v ? this._drawSankey(v) : `<div class="nodata" style="height:300px">Laden…</div>`;
    }

    // afgelopen 24 uur
    if (this._a24 && Date.now() - (this._a24At || 0) > 5 * 60000 && !this._a24Loading) {
      this._a24Loading = true; this._loadAcc24().finally(() => { this._a24Loading = false; });
    }
    if (this._a24 && this._a24Key !== this._a24At) {
      this._a24Key = this._a24At;
      const [hPv, hLoad, hBatt, hSoc] = this._a24;
      const t0 = Date.now() - 24 * 3600000, NB = 144, step = 600000;
      const series = (h, scale = 1) => {
        const out = [];
        for (let i = 0; i < NB; i++) { const v2 = this._stepAt(h, t0 + i * step + step / 2); out.push(v2 === null ? null : v2 * scale); }
        return out;
      };
      const sPv = series(hPv), sLoad = series(hLoad), sBatt = series(hBatt), sSoc = series(hSoc);
      const all = [...sPv, ...sLoad, ...sBatt].filter((x) => x !== null);
      const ymin = Math.min(0, ...all), ymax = Math.max(1, ...all) * 1.1;
      const W = 960, H = 200;
      const x = (i) => (i / (NB - 1)) * W;
      const y = (v2) => H - ((v2 - ymin) / (ymax - ymin)) * (H - 6) - 3;
      const ys = (v2) => H - (v2 / 100) * (H - 6) - 3;
      const line = (arr, fy) => { let dd = "", open = false; arr.forEach((v2, i) => { if (v2 === null) { open = false; return; } dd += `${open ? "L" : "M"}${x(i).toFixed(1)} ${fy(v2).toFixed(1)} `; open = true; }); return dd; };
      const area = (arr) => { const pts = arr.map((v2, i) => (v2 === null ? null : [x(i), y(v2)])).filter(Boolean); if (pts.length < 2) return ""; return `M${pts[0][0]} ${y(0)} ` + pts.map((p) => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ") + ` L${pts[pts.length - 1][0]} ${y(0)} Z`; };
      let grid2 = "";
      for (let hh = 0; hh <= 24; hh += 6) grid2 += `<line class="grid" x1="${(hh / 24) * W}" y1="0" x2="${(hh / 24) * W}" y2="${H}" vector-effect="non-scaling-stroke"/>`;
      this._$("#a24").innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid2}
        ${ymin < 0 ? `<line class="zero" x1="0" y1="${y(0)}" x2="${W}" y2="${y(0)}" vector-effect="non-scaling-stroke"/>` : ""}
        <path d="${area(sPv)}" style="fill:color-mix(in srgb,var(--yellow) 25%,transparent)"/><path d="${line(sPv, y)}" fill="none" style="stroke:var(--yellow)" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <path d="${line(sLoad, y)}" fill="none" style="stroke:var(--home)" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <path d="${line(sBatt, y)}" fill="none" style="stroke:var(--batt)" stroke-width="2" vector-effect="non-scaling-stroke"/>
        <path d="${line(sSoc, ys)}" fill="none" style="stroke:var(--green)" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>
        </svg><span class="ymax">${nl(ymax / 1.1, 1)} kW</span><span class="ymax r soc">100%</span>`;
      this._$("#a24axis").innerHTML = [0, 6, 12, 18, 24].map((hh) => `<span>${hh === 24 ? "nu" : hhmm(new Date(t0 + hh * 3600000))}</span>`).join("");
    }
  }

  _renderWeather() {
    const el = this.shadowRoot?.querySelector("#weather");
    if (!el) return;
    const f = (this._forecast || []).slice(0, 4);
    if (!f.length) {
      const w = this._st(this._wid());
      el.innerHTML = w ? `<div class="wd"><small>Nu</small><ha-icon icon="${WEATHER_ICONS[w.state] || "mdi:weather-cloudy"}"></ha-icon><b>${nl(w.attributes.temperature ?? 0)}°</b></div>` : "";
      return;
    }
    el.innerHTML = f.map((d, i) => {
      const dt = new Date(d.datetime);
      return `<div class="wd"><small>${i === 0 ? "Vandaag" : DAYS[dt.getDay()]}</small>
        <ha-icon icon="${WEATHER_ICONS[d.condition] || "mdi:weather-cloudy"}"></ha-icon>
        <b>${nl(d.temperature ?? 0)}° / ${nl(d.templow ?? 0)}°</b>
        <small>${nl(d.precipitation ?? 0, 1)} mm</small></div>`;
    }).join("");
  }

  _renderEvents() {
    const el = this.shadowRoot?.querySelector("#events");
    if (!el) return;
    if (this._events === null) return;
    if (!this._events.length) { el.innerHTML = `<div class="empty">Niets gepland</div>`; return; }
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
    el.innerHTML = this._events.map((e) => `
      <div class="ev">
        <div class="when"><b>${DAYS[e.start.getDay()]} ${e.start.getDate()} ${MONTHS[e.start.getMonth()]}</b><span>${e.allDay ? "hele dag" : hhmm(e.start)}</span></div>
        <div class="what"><b>${esc(e.summary)}</b><span>${esc(e.cal)}</span></div>
      </div>`).join("");
  }
}

const FW_STYLE = `
:host { display:block;
  /* thema "regie" (standaard) — alle kleuren van de kaart komen uit deze variabelen */
  --bg1:#16233a; --bg2:#0e1726; --glow:#24406b; --panel:rgba(40,58,88,.55); --surface:#142034; --deep:#0b1220;
  --modal1:#1a2942; --modal2:#111b2d; --line:rgba(140,175,230,.18); --txt:#e8eef8; --mut:#9fb0c8; --dim:#55657d;
  --ink:#ffffff; --shade:#000000; --strong:#ffffff; --on-accent:#1b2030; --sk-mix:#c9cfda;
  --green:#5ee06b; --yellow:#f7d23e; --red:#ff5a4f; --cyan:#46c8f5; --orange:#ff9f40; --purple:#d7a6ff;
  --teal:#43d6a6; --blue:#5aa9ff; --slate:#7f95bf; --home:#b388ff; --batt:#26c6da;
  --gas:#ffb347; --gas2:#ff7a2f; --water:#5ec8ff; --water2:#2f6fff;
  /* afgeleid, volgt automatisch het thema */
  --sk-sun:color-mix(in srgb,var(--yellow) 70%,var(--sk-mix)); --sk-batt:color-mix(in srgb,var(--teal) 70%,var(--sk-mix));
  --sk-grid:color-mix(in srgb,var(--blue) 60%,var(--sk-mix)); --sk-home:color-mix(in srgb,var(--purple) 70%,var(--sk-mix));
  --sk-out:color-mix(in srgb,var(--slate) 55%,var(--sk-mix)); --blue-lbl:color-mix(in srgb,var(--blue) 70%,var(--txt));
  font-family: Inter, -apple-system, "SF Pro Text", "Segoe UI", Roboto, sans-serif; color:var(--txt); }
:host([data-theme="nacht"]) {
  --bg1:#07090d; --bg2:#000000; --glow:#0e1522; --panel:rgba(18,22,30,.85); --surface:#0e1219; --deep:#05070a;
  --modal1:#0d1117; --modal2:#05070a; --line:rgba(255,255,255,.08); --txt:#c9d1dc; --mut:#7d8796; --dim:#3d4552;
  --ink:#ffffff; --shade:#000000; --strong:#c9d1dc; --on-accent:#10141b; --sk-mix:#8a929e;
  --green:#4cb85a; --yellow:#d9b53a; --red:#d9534a; --cyan:#3ea9cf; --orange:#d98a3a; --purple:#b393d9;
  --teal:#3bb592; --blue:#4d8fd9; --slate:#6b7a96; --home:#9a7fd9; --batt:#2aa9b8;
  --gas:#d99a45; --gas2:#c4692e; --water:#4ea9d9; --water2:#2c5fc9; }
:host([data-theme="grafiet"]) {
  --bg1:#24272c; --bg2:#17191d; --glow:#33373e; --panel:rgba(52,56,64,.6); --surface:#25282e; --deep:#121417;
  --modal1:#2a2d33; --modal2:#1c1e22; --line:rgba(255,255,255,.1); --txt:#eceef1; --mut:#a2a8b3; --dim:#5d636d;
  --sk-mix:#cfd2d8; }
:host([data-theme="licht"]) {
  --bg1:#f4f7fb; --bg2:#e3e9f2; --glow:#d6e4f7; --panel:rgba(255,255,255,.82); --surface:#eef2f8; --deep:#dfe6f0;
  --modal1:#ffffff; --modal2:#eef2f8; --line:rgba(40,70,120,.16); --txt:#1b2536; --mut:#5b6b82; --dim:#a3b0c2;
  --ink:#1b2536; --shade:#4a5a78; --strong:#1b2536; --on-accent:#1b2536; --sk-mix:#ffffff;
  --green:#25a046; --yellow:#d9a400; --red:#e0433a; --cyan:#1b9fd6; --orange:#ec7a12; --purple:#9b5de5;
  --teal:#13a884; --blue:#2f7fe0; --slate:#6c7fa3; --home:#8a5cf0; --batt:#0ea5b7;
  --gas:#f08c1a; --gas2:#e0601a; --water:#2fa6e8; --water2:#2457d6; }
:host([data-theme="ha"]) {
  --bg1:var(--primary-background-color,#111); --bg2:var(--primary-background-color,#111); --glow:transparent;
  --panel:var(--ha-card-background,var(--card-background-color,#1c1c1c)); --surface:var(--secondary-background-color,#202020);
  --deep:var(--primary-background-color,#111); --modal1:var(--card-background-color,#1c1c1c); --modal2:var(--card-background-color,#1c1c1c);
  --line:var(--divider-color,rgba(127,127,127,.2)); --txt:var(--primary-text-color,#e1e1e1); --mut:var(--secondary-text-color,#9b9b9b);
  --dim:var(--disabled-text-color,#6f6f6f); --ink:var(--primary-text-color,#e1e1e1); --strong:var(--primary-text-color,#e1e1e1);
  --sk-mix:#ffffff;
  --green:var(--success-color,#43a047); --yellow:var(--amber-color,#ffc107); --red:var(--error-color,#db4437);
  --cyan:var(--info-color,#039be5); --orange:var(--warning-color,#ffa600); --purple:var(--purple-color,#926bc7);
  --teal:var(--teal-color,#009688); --blue:var(--primary-color,#03a9f4); --slate:var(--blue-grey-color,#607d8b);
  --home:var(--purple-color,#926bc7); --batt:var(--energy-battery-out-color,#4db6ac);
  --gas:var(--orange-color,#ff9800); --gas2:var(--deep-orange-color,#ff6f22); --water:var(--energy-water-color,#00bcd4); --water2:var(--blue-color,#2196f3); }
* { box-sizing:border-box; }
ha-icon { --mdc-icon-size:20px; }
.wrap { transition:background .6s; min-height:100vh; padding:14px; background: radial-gradient(1200px 600px at 20% -10%, var(--glow) 0%, transparent 60%), linear-gradient(180deg,var(--bg1),var(--bg2));
  display:grid; gap:12px; grid-template-columns: 1fr 1fr;
  grid-template-areas: "head head" "flow car" "solar prices" "usage usage" "agenda lights" "foot foot"; }
.panel { background:var(--panel); border:1px solid var(--line); border-radius:18px; padding:14px 16px;
  box-shadow: inset 0 1px 0 color-mix(in srgb,var(--ink) 6%,transparent), 0 8px 24px color-mix(in srgb,var(--shade) 25%,transparent); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); min-width:0; }
h2 { font-size:17px; font-weight:700; margin:0 0 10px; display:flex; align-items:center; gap:8px; }
h2 ha-icon { color:var(--yellow); --mdc-icon-size:20px; }
h2 em { margin-left:auto; font-style:normal; font-size:13px; font-weight:500; color:var(--mut); }
small { color:var(--mut); font-size:12px; }
[data-more] { cursor:pointer; }

.head { grid-area:head; display:flex; align-items:center; gap:16px; }
.brand { display:flex; align-items:center; gap:12px; }
.logo { width:48px; height:48px; border-radius:14px; display:grid; place-items:center; background:linear-gradient(145deg,color-mix(in srgb,var(--green) 22%,var(--bg1)),color-mix(in srgb,var(--green) 12%,var(--bg2))); border:1px solid color-mix(in srgb,var(--green) 40%,transparent); }
.logo ha-icon { --mdc-icon-size:30px; color:var(--green); }
.title { font-size:26px; font-weight:800; letter-spacing:-.5px; }
.title span { color:var(--green); }
.subtitle { font-size:13px; color:var(--mut); border-bottom:2px solid var(--green); display:inline-block; padding-bottom:2px; }
.weather { margin-left:auto; display:flex; gap:18px; }
.wd { display:flex; flex-direction:column; align-items:center; gap:1px; min-width:58px; }
.wd ha-icon { color:var(--yellow); --mdc-icon-size:24px; }
.wd b { font-size:13px; }
.heat { display:flex; align-items:center; gap:8px; margin-left:14px; padding:6px 12px; border-radius:14px; cursor:pointer;
  border:1px solid var(--line); background:color-mix(in srgb,var(--surface) 70%,transparent); }
.heat[hidden] { display:none; }
.heat:focus-visible { outline:2px solid var(--cyan); outline-offset:2px; }
.heat ha-icon { --mdc-icon-size:26px; color:var(--mut); }
.heat.gas ha-icon { color:var(--orange); } .heat.hp ha-icon { color:var(--cyan); }
.heat div { display:flex; flex-direction:column; line-height:1.15; }
.heat b { font-size:14px; white-space:nowrap; } .heat small { font-size:11px; color:var(--mut); white-space:nowrap; }
.hnow { display:flex; align-items:center; gap:14px; padding:12px 16px; border-radius:16px; border:1px solid var(--line);
  background:color-mix(in srgb,var(--surface) 70%,transparent); }
.hnow ha-icon { --mdc-icon-size:42px; color:var(--mut); }
.hnow.gas ha-icon { color:var(--orange); } .hnow.hp ha-icon { color:var(--cyan); }
.hnow div { display:flex; flex-direction:column; gap:3px; } .hnow b { font-size:18px; } .hnow span { font-size:13px; color:var(--mut); }
.hgrid { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-top:12px; }
.hcard { padding:10px 12px; border-radius:14px; border:1px solid var(--line); background:color-mix(in srgb,var(--surface) 55%,transparent); display:flex; flex-direction:column; gap:6px; }
@supports (grid-template-rows: subgrid) {
  .hgrid { row-gap:0; }
  .hcard { display:grid; grid-row:span 8; grid-template-rows:subgrid; row-gap:6px; align-content:start; margin-bottom:10px; }
  .hcard > * { align-self:start; }
}
.hcard h4 { margin:0; font-size:14px; }
.hrow { font-size:11px; color:var(--mut); }
.hsure { margin-top:-2px; }
.hsplit { font-size:11px; color:var(--mut); margin-top:-4px; min-height:0; }
.hsplit:empty { margin-top:-6px; }

.sure { font-size:10px; font-weight:700; padding:2px 7px; border-radius:8px; text-transform:uppercase; letter-spacing:.3px; white-space:nowrap; }
.sure.s0 { background:color-mix(in srgb,var(--green) 22%,transparent); color:var(--green); }
.sure.s1 { background:color-mix(in srgb,var(--teal) 22%,transparent); color:var(--teal); }
.sure.s2 { background:color-mix(in srgb,var(--orange) 22%,transparent); color:var(--orange); }
.sure.s3 { background:color-mix(in srgb,var(--red) 20%,transparent); color:var(--red); }
.hadv { display:flex; align-items:center; gap:6px; } .hadv ha-icon { --mdc-icon-size:22px; color:var(--mut); }
.hcard.gas .hadv ha-icon { color:var(--orange); } .hcard.hp .hadv ha-icon { color:var(--cyan); } .hcard.mix .hadv ha-icon { color:var(--yellow); }
.hadv b { font-size:16px; }
.hbar { display:grid; grid-template-columns:52px 1fr 34px; align-items:center; gap:6px; font-size:12px; }
.hbar span { color:var(--mut); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .hbar b { text-align:right; }
.hbar i { height:8px; border-radius:4px; background:color-mix(in srgb,var(--shade) 30%,transparent); overflow:hidden; display:block; }
.hbar em { display:block; height:100%; border-radius:4px; } .hbar em.hp { background:var(--cyan); } .hbar em.gas { background:var(--orange); }
.hmeta { display:flex; flex-wrap:wrap; gap:4px 10px; font-size:11px; color:var(--mut); }
.live { text-align:right; color:var(--green); font-weight:800; font-size:15px; }
.live #clock { color:var(--txt); font-weight:600; font-size:13px; font-variant-numeric:tabular-nums; }
.dot { display:inline-block; width:9px; height:9px; border-radius:50%; background:var(--green); margin-right:6px; box-shadow:0 0 8px var(--green); animation:pulse 2s infinite; }
@keyframes pulse { 50% { opacity:.35; } }

.flow { grid-area:flow; }
.flowbox { position:relative; height:300px; }
.flowsvg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.track { fill:none; stroke:color-mix(in srgb,var(--ink) 6%,transparent); stroke-width:6; stroke-linecap:round; }
.fl { fill:none; stroke-width:6; stroke-linecap:round; stroke-dasharray:0 14; opacity:.12; }
.fl.on { opacity:1; animation: dash 1.5s linear infinite; }
.fl.rev { animation-direction: reverse; }
@keyframes dash { to { stroke-dashoffset:-28; } }
.fl.yellow { stroke:var(--yellow); } .fl.red { stroke:var(--red); } .fl.green { stroke:var(--green); } .fl.cyan { stroke:var(--cyan); }
.node { position:absolute; left:0; width:38%; height:58px; transform:translateY(-50%); display:flex; align-items:center; gap:8px; padding:6px 12px;
  border-radius:30px; background:color-mix(in srgb,var(--surface) 85%,transparent); border:1px solid var(--line); box-shadow: 0 4px 12px color-mix(in srgb,var(--shade) 30%,transparent); }
.node > div { display:flex; flex-direction:column; line-height:1.15; min-width:0; }
.node small { font-size:10.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.node b { font-size:17px; white-space:nowrap; }
.n0 { top:12.3%; } .n0 ha-icon { color:var(--yellow); }
.n1 { top:37.3%; } .n1 ha-icon { color:var(--red); }
.n2 { top:62.3%; } .n2 ha-icon { color:var(--cyan); }
.n3 { top:87.3%; } .n3 ha-icon { color:var(--green); }
.house { position:absolute; right:0; top:50%; transform:translateY(-50%); width:16%; display:flex; flex-direction:column; align-items:center; color:var(--green); }
.house ha-icon { --mdc-icon-size:44px; filter: drop-shadow(0 0 8px color-mix(in srgb,var(--green) 60%,transparent)); }
.house span { font-weight:800; font-size:14px; }
.house b { color:var(--txt); font-size:13px; white-space:nowrap; }

.car { grid-area:car; display:flex; flex-direction:column; gap:10px;
  background: radial-gradient(500px 260px at 50% 45%, color-mix(in srgb,var(--cyan) 18%,transparent), transparent 70%), var(--panel); }
.carhead { display:flex; align-items:center; gap:8px; }
.carname { font-size:18px; font-weight:800; text-transform:uppercase; letter-spacing:.5px; }
.carname b { font-weight:800; }
.carname span { color:var(--green); text-transform:none; }
.modes { margin-left:auto; display:flex; gap:6px; }
.modes button { all:unset; cursor:pointer; display:flex; align-items:center; gap:4px; padding:6px 10px; border-radius:12px; font-size:13px; font-weight:600;
  background:color-mix(in srgb,var(--ink) 6%,transparent); border:1px solid var(--line); color:var(--mut); }
.modes button ha-icon { --mdc-icon-size:16px; }
.modes button.active { background:color-mix(in srgb,var(--green) 20%,transparent); border-color:color-mix(in srgb,var(--green) 70%,transparent); color:var(--green); box-shadow:0 0 12px color-mix(in srgb,var(--green) 30%,transparent); }
.carimg { position:relative; flex:1; min-height:150px; display:grid; place-items:center; }
.carimg img { max-width:92%; max-height:190px; object-fit:contain; filter: drop-shadow(0 14px 18px color-mix(in srgb,var(--shade) 55%,transparent)); }
.plug { position:absolute; right:6px; top:8px; width:12px; height:12px; border-radius:50%; background:var(--dim); }
.evccnote { font-size:12px; color:var(--mut); background:color-mix(in srgb,var(--orange) 12%,transparent); border:1px solid color-mix(in srgb,var(--orange) 40%,transparent); border-radius:10px; padding:6px 10px; }
.evccnote a { color:var(--cyan); }
.evccnote[hidden] { display:none; }
.carimg .carfb { display:none; --mdc-icon-size:110px; color:color-mix(in srgb,var(--ink) 18%,transparent); }
.carimg.noimg img { display:none; }
.carimg.noimg .carfb { display:block; }
.plug.connected { background:var(--cyan); box-shadow:0 0 10px var(--cyan); }
.plug.charging { background:var(--green); box-shadow:0 0 12px var(--green); animation:pulse 1.4s infinite; }
.tiles3 { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.tile { background:color-mix(in srgb,var(--surface) 75%,transparent); border:1px solid var(--line); border-radius:14px; padding:8px 10px; display:flex; flex-direction:column; align-items:center; }
.tile small { text-transform:uppercase; font-weight:700; letter-spacing:.4px; font-size:11px; }
.tile b { display:flex; align-items:center; gap:4px; font-size:19px; }
.tile b ha-icon { color:var(--green); --mdc-icon-size:22px; }
.sub { font-size:10.5px; text-transform:none !important; letter-spacing:0 !important; font-weight:500 !important; }
.low { background:color-mix(in srgb,var(--surface) 50%,transparent); border:1px solid var(--line); border-radius:14px; padding:6px 0; gap:0; }
.low > div { display:flex; flex-direction:column; align-items:center; border-right:1px solid var(--line); }
.low > div:last-child { border-right:0; }
.low b { font-size:17px; }

.solar { grid-area:solar; } .prices { grid-area:prices; }
.kv { display:flex; justify-content:space-between; font-size:13px; padding:4px 8px; border-bottom:1px solid var(--line); color:var(--mut); }
.kv b { color:var(--txt); font-size:15px; }
.chart { position:relative; height:120px; margin-top:10px; background:color-mix(in srgb,var(--deep) 45%,transparent); border-radius:10px; padding:6px; }
.chart svg { width:100%; height:100%; display:block; }
.peak { position:absolute; right:10px; top:6px; font-size:11px; color:var(--mut); }
.base { stroke:color-mix(in srgb,var(--ink) 15%,transparent); stroke-width:1; }
.axis { display:flex; justify-content:space-between; font-size:12px; color:var(--mut); margin-top:4px; padding:0 4px; font-variant-numeric:tabular-nums; }
.src { font-size:11px; color:var(--mut); margin-top:6px; }
.bigprice { display:flex; align-items:baseline; gap:6px; }
.bigprice b { font-size:26px; }
.bigprice span { color:var(--mut); font-size:13px; }
.bigprice small { margin-left:auto; }
.gas-next { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; margin:4px 0 10px; }
.gas-next > div { background:var(--surface); border:1px solid var(--line); border-radius:10px; min-width:0; padding:7px 10px; display:flex; flex-direction:column; gap:3px; }
.gas-next small { color:var(--mut); font-size:11px; }
.gas-next b { font-size:16px; font-variant-numeric:tabular-nums; overflow-wrap:anywhere; }
.gas-price-inline { display:flex; align-items:baseline; gap:5px; flex-wrap:wrap; }
.gas-price-inline b { white-space:nowrap; }
#gaspricediff { font-size:12px; font-weight:600; white-space:nowrap; color:var(--mut); }
.gas-next b.cheaper, #gaspricediff.cheaper { color:var(--green); }
.gas-next b.dearer, #gaspricediff.dearer { color:var(--red); }
.b-norm { fill:var(--slate); opacity:.75; } .b-sun { fill:var(--yellow); } .b-cheap { fill:var(--teal); } .b-both { fill:var(--purple); } .b-now { fill:var(--strong); }
.legend { display:flex; gap:14px; font-size:12px; color:var(--mut); margin-top:8px; flex-wrap:wrap; }
.legend i { display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:5px; vertical-align:-1px; }
.c-now { background:var(--strong); } .c-sun { background:var(--yellow); } .c-cheap { background:var(--teal); } .c-both { background:var(--purple); }

.usage { grid-area:usage; }
.grid2 { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; }
.ut { background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); border-radius:14px; padding:10px 12px; display:flex; flex-direction:column; gap:2px; position:relative; overflow:hidden; }
.ut::after { content:""; position:absolute; left:12px; right:12px; bottom:6px; height:2px; border-radius:2px; background:currentColor; opacity:.35; }
.ut small ha-icon { --mdc-icon-size:15px; vertical-align:-2px; margin-right:3px; }
.ut b { font-size:24px; font-weight:800; }
.green { color:var(--green); } .cyan { color:var(--cyan); } .orange { color:var(--orange); }

.agenda { grid-area:agenda; } .lightsp { grid-area:lights; }
.ev { display:flex; gap:12px; padding:8px 10px; margin-bottom:6px; border-radius:12px; background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); border-left:3px solid var(--green); }
.when { display:flex; flex-direction:column; min-width:84px; color:var(--green); font-size:13px; }
.when span { color:var(--txt); font-variant-numeric:tabular-nums; }
.what { display:flex; flex-direction:column; min-width:0; }
.what b { font-size:15px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.what span { font-size:12px; color:var(--mut); }
.empty { color:var(--mut); font-size:14px; padding:8px; }
.lights { display:grid; grid-template-columns:1fr; gap:8px; }
.light { all:unset; cursor:pointer; display:flex; align-items:center; justify-content:space-between; padding:10px 12px 10px 16px; border-radius:14px;
  background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); border-left:3px solid var(--dim); font-weight:700; font-size:16px; transition:all .2s; }
.lbulb { width:40px; height:40px; border-radius:10px; display:grid; place-items:center; background:var(--deep); color:var(--dim); transition:all .2s; }
.light.on { border-left-color:var(--yellow); background:linear-gradient(90deg, color-mix(in srgb,var(--yellow) 14%,transparent), color-mix(in srgb,var(--surface) 70%,transparent)); }
.light.on .lbulb { color:var(--yellow); box-shadow:0 0 14px color-mix(in srgb,var(--yellow) 50%,transparent); }
.light.na { opacity:.45; }

footer { grid-area:foot; text-align:center; font-size:12px; color:var(--mut); }
.status { display:flex; justify-content:center; gap:18px; color:var(--green); font-weight:600; margin-top:3px; }

.tabs { margin-left:auto; display:flex; background:color-mix(in srgb,var(--shade) 25%,transparent); border-radius:10px; padding:2px; border:1px solid var(--line); }
.tabs button { all:unset; cursor:pointer; padding:4px 10px; font-size:12px; font-weight:600; color:var(--mut); border-radius:8px; }
.tabs button.on { background:color-mix(in srgb,var(--green) 20%,transparent); color:var(--green); }
.tabs button:disabled { opacity:.35; cursor:default; }
.chart.tall { height:150px; }
.prog { height:5px; border-radius:3px; background:color-mix(in srgb,var(--ink) 8%,transparent); margin:4px 8px 2px; overflow:hidden; }
.prog i { display:block; height:100%; width:0; background:linear-gradient(90deg,var(--green),var(--yellow)); transition:width .6s; }
.c-act { background:var(--green); } .c-norm { background:var(--slate); }
.chips { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
.chip { font-size:12px; padding:4px 8px; border-radius:9px; background:color-mix(in srgb,var(--surface) 75%,transparent); border:1px solid var(--line); color:var(--mut); }
.chip b { color:var(--txt); font-weight:700; }
.chip.best { border-color:color-mix(in srgb,var(--teal) 60%,transparent); } .chip.best b { color:var(--teal); }
rect.past { opacity:.3; }
.ln-f { fill:none; stroke:var(--yellow); stroke-width:2; stroke-linejoin:round; }
.ln-a { fill:none; stroke:var(--green); stroke-width:2.5; stroke-linejoin:round; }
.nowl { stroke:var(--strong); stroke-width:1.5; stroke-dasharray:4 4; opacity:.85; }
.grid { stroke:color-mix(in srgb,var(--ink) 7%,transparent); stroke-width:1; }
.zero { stroke:color-mix(in srgb,var(--ink) 35%,transparent); stroke-width:1; }
.nowlbl { position:absolute; top:2px; font-size:10px; font-weight:700; color:var(--bg2); background:var(--strong); padding:0 5px; border-radius:6px; transform:translateX(-50%); }
.ymax { position:absolute; left:10px; top:4px; font-size:10px; color:var(--mut); }
.nodata { display:grid; place-items:center; height:100%; color:var(--mut); font-size:13px; }
.legend span:empty { display:none; }

.gasp { grid-area:lights; }
.c-gas { background:var(--gas); }
.gbar { fill:url(#gg); } .gbar.today { fill:url(#gp); }
.gline { fill:none; stroke-width:2.5; stroke-linejoin:round; } .gline.price { stroke:var(--blue); } .gline.temp { stroke:var(--cyan); stroke-dasharray:6 4; }
.vls { position:absolute; inset:6px; pointer-events:none; }
.vl { position:absolute; transform:translateX(-50%); font-size:11px; font-weight:800; color:#3a1c05; white-space:nowrap; }
.ldot { position:absolute; width:9px; height:9px; border-radius:50%; transform:translate(-50%,-50%); border:2px solid var(--bg2); }
.ldot.price { background:var(--blue); } .ldot.temp { background:var(--cyan); }
.ymax.r, .ymin.r { left:auto; right:8px; z-index:2; background:color-mix(in srgb,var(--deep) 88%,transparent); border:1px solid var(--line); border-radius:6px; padding:1px 6px; font-weight:700; } .ymin.r { top:auto; bottom:8px; position:absolute; font-size:10px; }
.ymax.r.price, .ymin.r.price { color:var(--blue-lbl); } .ymax.r.temp, .ymin.r.temp { color:var(--cyan); }
.pvl { position:absolute; top:3px; left:6px; right:6px; height:14px; pointer-events:none; }
.pl { position:absolute; transform:translateX(-50%); font-size:10.5px; font-weight:700; white-space:nowrap; }
.pl.price { color:var(--blue-lbl); } .pl.temp { color:var(--cyan); }
.legend .tabs.small { margin-left:auto; } .tabs.small button { padding:2px 8px; font-size:11px; }

.duo { display:flex; flex-direction:column; }
.duo h2 { min-height:32px; }
.duo .bigprice { height:40px; align-items:center; }
.duo .bigprice small { margin-left:auto; text-align:right; }
.stats { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin:6px 0 2px; }
.st { min-height:72px; background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); border-radius:12px; padding:8px 10px; display:flex; flex-direction:column; justify-content:center; gap:1px; min-width:0; }
.st small { font-size:11px; text-transform:uppercase; letter-spacing:.4px; font-weight:700; }
.st small, .st b, .st em { line-height:1.25; }
.st b { font-size:18px; white-space:nowrap; }
.st em { display:block; font-style:normal; font-size:11.5px; color:var(--mut); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; min-height:15px; }
.duo .chart.tall { height:170px; }
.duo .legend { min-height:18px; }
.foot1 { margin-top:auto; padding-top:8px; min-height:30px; display:flex; align-items:center; }
.foot1.src { font-size:11px; }

#pricechart { touch-action: pan-y; cursor: crosshair; }
.ptip { position:absolute; top:18px; z-index:4; pointer-events:none; display:flex; flex-direction:column; gap:1px; min-width:120px;
  background:color-mix(in srgb,var(--deep) 95%,transparent); border:1px solid color-mix(in srgb,var(--ink) 25%,transparent); border-radius:10px; padding:6px 10px; font-size:12px;
  box-shadow:0 6px 18px color-mix(in srgb,var(--shade) 45%,transparent); white-space:nowrap; }
.ptip b { color:var(--mut); font-size:11px; font-weight:700; }
.ptip strong { font-size:18px; color:var(--txt); }
.ptip em { font-style:normal; color:var(--mut); font-size:11px; }
rect.sel { opacity:1 !important; stroke:var(--strong); stroke-width:2; vector-effect:non-scaling-stroke; }

.usep { display:flex; flex-direction:column; }
.usep .bigprice { height:40px; align-items:center; }
.usep .bigprice small { margin-left:auto; text-align:right; }
.stack { display:flex; height:12px; border-radius:6px; overflow:hidden; background:color-mix(in srgb,var(--ink) 6%,transparent); margin:6px 0 10px; }
.stack i { display:block; height:100%; transition:width .8s ease; }
.stack i + i { box-shadow:inset 1px 0 0 color-mix(in srgb,var(--deep) 80%,transparent); }
.stack i.rest { background:repeating-linear-gradient(45deg, color-mix(in srgb,var(--ink) 12%,transparent) 0 4px, transparent 4px 8px); }
.ulist { display:flex; flex-direction:column; gap:5px; }
.ur { display:grid; grid-template-columns:24px minmax(0,1.3fr) minmax(0,1fr) 72px; align-items:center; gap:10px; padding:7px 10px; border-radius:10px;
  background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); cursor:pointer; }
.ur ha-icon { --mdc-icon-size:20px; }
.ur .un { font-size:14px; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.ur .ub { height:6px; border-radius:3px; background:color-mix(in srgb,var(--ink) 6%,transparent); overflow:hidden; }
.ur .ub i { display:block; height:100%; border-radius:3px; transition:width .8s ease; }
.ur > b { text-align:right; font-size:14px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.usub { grid-column:2 / -1; display:flex; flex-wrap:wrap; gap:4px 12px; font-size:11.5px; color:var(--mut); margin-top:-2px; }
.usub b { color:var(--txt); font-weight:700; }
.ur.hot { border-color:color-mix(in srgb,var(--orange) 45%,transparent); }

.waterp { grid-area:agenda; }
.c-water { background:var(--water); }
.wbar { fill:url(#wg); } .wbar.today { fill:url(#wp); }
.vl.w { color:#06233d; }
.wlive { margin-left:auto; display:flex; align-items:center; gap:4px; color:var(--mut); font-size:12px; cursor:pointer; }
.wlive ha-icon { --mdc-icon-size:16px; }
.wlive.on { color:var(--water); font-weight:700; } .wlive.on ha-icon { animation:pulse 1s infinite; }
.house, .n2 { cursor:pointer; }
.house::after { content:"details ›"; font-size:10px; color:var(--mut); margin-top:2px; }
.modal { position:fixed; inset:0; z-index:50; background:color-mix(in srgb,var(--deep) 62%,transparent); backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px);
  display:flex; align-items:flex-start; justify-content:center; padding:4vh 2vw; overflow-y:auto; }
.modal[hidden] { display:none; }
.mbox { position:relative; width:min(920px,100%); background:linear-gradient(180deg,var(--modal1),var(--modal2)); border:1px solid var(--line); border-radius:22px;
  padding:18px 20px 20px; box-shadow:0 20px 60px color-mix(in srgb,var(--shade) 60%,transparent); animation:popin .18s ease-out; }
@keyframes popin { from { transform:translateY(12px) scale(.98); opacity:0; } }
.mclose { all:unset; cursor:pointer; position:absolute; right:14px; top:14px; width:36px; height:36px; border-radius:50%; display:grid; place-items:center; background:color-mix(in srgb,var(--ink) 8%,transparent); z-index:2; }
.mpage[hidden] { display:none !important; }
.mpage h2 { padding-right:46px; }
.mpage h3 { font-size:15px; margin:16px 0 8px; }
.gauges { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; }
.gauge { background:color-mix(in srgb,var(--surface) 70%,transparent); border:1px solid var(--line); border-radius:16px; padding:8px 8px 10px; text-align:center; cursor:pointer; }
.gsvg { position:relative; max-width:150px; margin:0 auto; }
.gsvg svg { width:100%; display:block; }
.gv { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; }
.gv b { font-size:24px; line-height:1; } .gv small { font-size:11px; color:var(--mut); }
.gl { font-weight:700; font-size:13px; margin-top:-8px; } .gs { font-size:11px; color:var(--mut); }
.skhead { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-top:16px; } .skhead h3 { margin:0; }
.sknav { display:flex; align-items:center; gap:4px; margin-left:auto; background:color-mix(in srgb,var(--shade) 25%,transparent); border:1px solid var(--line); border-radius:10px; padding:2px 4px; }
.sknav button { all:unset; cursor:pointer; padding:0 8px; font-size:18px; color:var(--txt); } .sknav button:disabled { opacity:.25; cursor:default; }
.sknav b { font-size:12px; min-width:120px; text-align:center; }
.skhead .tabs { margin-left:0; }
#sankey { margin-top:10px; }
.sankey { position:relative; }
.sankey svg { position:absolute; inset:0; width:100%; height:100%; }
.snode { position:absolute; width:30%; border-radius:14px; padding:10px 14px; color:var(--on-accent); display:flex; flex-direction:column; gap:2px; overflow:hidden; box-shadow:0 4px 12px color-mix(in srgb,var(--shade) 25%,transparent); }
.snode.l { left:0; } .snode.r { right:0; }
.spill { align-self:flex-start; background:color-mix(in srgb,var(--ink) 55%,transparent); border-radius:10px; padding:1px 10px; font-size:11px; font-weight:800; letter-spacing:.5px; text-transform:uppercase; }
.snode b { font-size:22px; line-height:1.15; } .snode small { color:color-mix(in srgb,var(--on-accent) 70%,transparent); font-size:12px; font-weight:600; }
.chart.a24 { height:170px; }
.ymax.r.soc { color:var(--green); background:none; border:0; }
.chip ha-icon { --mdc-icon-size:14px; vertical-align:-2px; margin-right:3px; }
.chip.warn { border-color:var(--red); }
#ahealth { margin-top:12px; }
@media (max-width: 760px) {
  .gauges { grid-template-columns:1fr 1fr; }
  .mbox { padding:14px 12px; border-radius:18px; }
  .snode { padding:8px 10px; } .snode b { font-size:16px; }
  .spill { font-size:9px; letter-spacing:0; padding:1px 6px; }
  .modal { padding:2vh 2vw; }
}

.wrap > * { grid-area:auto; }
.wrap > .wide { grid-column:1 / -1 !important; }
.wrap.solo { min-height:0; padding:0; background:none; display:block; }
.wrap.solo > .panel { height:100%; }
.grid2.two { grid-template-columns:repeat(2,1fr) !important; }

/* telefoon / smal staand */
@media (max-width: 760px) {
  .wrap { grid-template-columns:1fr; padding:10px; gap:10px;
    grid-template-areas: "head" "flow" "car" "prices" "solar" "usage" "agenda" "lights" "foot"; }
  .head { flex-wrap:wrap; }
  .weather { order:3; width:100%; margin:0; justify-content:space-between; gap:6px; }
  .live { margin-left:auto; }
  .heat { order:4; width:100%; margin:4px 0 0; justify-content:center; box-sizing:border-box; }
  .hgrid { grid-template-columns:repeat(2,1fr); }
  .title { font-size:22px; }
  .grid2 { grid-template-columns:1fr 1fr; }
  .flowbox { height:280px; }
  .node { width:46%; }
  .modes button { padding:6px 8px; }
  .carimg { min-height:110px; }
  .tile { padding:8px 4px; }
  .tile b { font-size:16px; white-space:nowrap; }
  .tile b ha-icon { --mdc-icon-size:18px; }
  .carhead { flex-wrap:wrap; }
}
`;

// ---------- blokken: [label, breed] ----------
const FW_SECTIONS = {
  header: ["Kop (weer & klok)", true],
  flow: ["Energiestromen (+ popups)", false],
  car: ["Auto & laden", false],
  solar: ["Zonneprognose", false],
  prices: ["Stroomprijzen", false],
  usage: ["Vandaag: stroom & gas", true],
  water: ["Waterverbruik", false],
  gas: ["Gasverbruik", false],
};

const FW_CAR_FIELDS = [
  ["car_vehicle", "evcc-voertuig", ""],
  ["car_name", "Merk", "bv. Ford"],
  ["car_model", "Model", "bv. Kuga PHEV"],
  ["car_color", "Kleur", "bv. blue"],
  ["car_image", "Foto", "leeg = automatisch, of /local/auto.png, of none"],
];
const FW_HEAT_FIELDS = [
  ["heat_pump_name", "Naam", "Airco"],
  ["cop_at_5", "COP bij 5 °C", "3"],
  ["cop_slope", "COP per graad", "0.08"],
  ["gas_efficiency", "Rendement ketel", "0.9"],
];
const FW_NUM_FIELDS = ["cop_at_5", "cop_slope", "gas_efficiency", "gas_kwh_per_m3", "cop_min", "cop_max"];
// entiteitkiezers in de editor: per blok [optie, label, domeinen]
const FW_S = ["sensor"];
const FW_ENTITY_GROUPS = [
  ["header", "Kop", [["weather", "Weer (leeg = automatisch)", ["weather"]]]],
  ["header", "Verwarmingsadvies", [["price", "Stroomprijs (met attribuut prices)", FW_S], ["gas_price", "Gasprijs", FW_S], ["outside_temp", "Buitentemperatuur", FW_S]]],
  ["flow", "Energiestromen", [
    ["pv_power", "Zonnevermogen (kW)", FW_S], ["grid_power", "Netvermogen (kW, + = afname)", FW_S],
    ["battery_power", "Accuvermogen (kW, + = laden)", FW_S], ["battery_soc", "Laadstand accu (%)", FW_S],
    ["load_power", "Verbruik huis (kW)", FW_S], ["ems_mode", "EMS-modus", ["sensor", "select", "input_select"]],
  ]],
  ["flow", "Thuisaccu-popup", [
    ["soh", "Gezondheid (SoH)", FW_S], ["cell_temp", "Celtemperatuur", FW_S], ["pcs_temp", "Omvormertemperatuur", FW_S],
    ["grid_status", "Netstatus", ["sensor", "binary_sensor"]], ["running_state", "Bedrijfsstatus", FW_S],
    ["pv_today", "Zon vandaag", FW_S], ["load_today", "Verbruik vandaag", FW_S],
    ["batt_in_today", "Accu geladen vandaag", FW_S], ["batt_out_today", "Accu ontladen vandaag", FW_S],
    ["acc_pv", "Teller zon", FW_S], ["acc_load", "Teller verbruik", FW_S],
    ["acc_grid_in", "Teller netafname", FW_S], ["acc_grid_out", "Teller teruglevering", FW_S],
    ["acc_batt_in", "Teller accu laden", FW_S], ["acc_batt_out", "Teller accu ontladen", FW_S],
  ]],
  ["flow", "Huis-popup", [["load_power", "Verbruik huis (kW)", FW_S], ["standby_power", "Sluimerverbruik", FW_S]]],
  ["car", "Auto & laden", [
    ["car_image_entity", "Foto-entiteit", ["image"]], ["car_soc", "Laadstand auto (%)", FW_S],
    ["car_range", "Actieradius", FW_S], ["car_fuel_range", "Actieradius brandstof", FW_S],
    ["charge_power", "Laadvermogen (kW)", FW_S], ["charging", "Laden", ["binary_sensor", "sensor"]],
    ["connected", "Aangesloten", ["binary_sensor", "sensor"]], ["plan_end", "Laadplan klaar", FW_S],
    ["plan_time", "Laadplan tijd", FW_S], ["session_energy", "Sessie-energie", FW_S],
    ["session_price", "Sessieprijs", FW_S], ["evcc_mode", "Laadmodus (select met off/smart/now)", ["select"]],
  ], "Met een evcc-voertuig (hierboven bij Auto) vult de kaart deze zelf in. Alleen invullen om iets te overschrijven."],
  ["solar", "Zonneprognose", [
    ["pv_power", "Zonnevermogen nu (lijn werkelijk)", FW_S], ["solar_forecast", "Prognose (evcc, timeseries)", FW_S], ["solar_today", "Prognose vandaag (kWh)", FW_S],
    ["solar_remaining", "Prognose rest van vandaag", FW_S], ["solar_tomorrow", "Prognose morgen", FW_S],
    ["pv_today", "Opgewekt vandaag", FW_S], ["irradiance", "Instraling (W/m²)", FW_S],
  ]],
  ["prices", "Stroomprijzen", [["price", "Prijssensor (met attribuut prices)", FW_S]]],
  ["usage", "Vandaag", [
    ["grid_import_today", "Netafname vandaag", FW_S], ["grid_export_today", "Teruglevering vandaag", FW_S],
    ["power_cost_today", "Stroomkosten vandaag", FW_S], ["power_balance_today", "Saldo vandaag", FW_S],
    ["gas_today", "Gas vandaag", FW_S], ["gas_price", "Gasprijs", FW_S],
  ]],
  ["water", "Water", [
    ["water_today", "Water vandaag (m³)", FW_S], ["water_flow", "Doorstroming (L/min)", FW_S],
    ["water_price", "Waterprijs", FW_S], ["water_stat", "Watermeter (met statistiek)", FW_S],
  ]],
  ["gas", "Gas", [
    ["gas_stat", "Gasmeter (met statistiek)", FW_S], ["gas_today", "Gas vandaag", FW_S], ["gas_price", "Gasprijs", FW_S], ["gas_price_tomorrow", "Geschatte gasprijs morgen (all-in)", FW_S], ["outside_temp", "Buitentemperatuur", FW_S],
  ]],
];
const fwEsc = (t) => String(t ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));

class FWEditor extends HTMLElement {
  setConfig(config) { this._c = { ...config }; this._render(); }
  set hass(h) {
    const first = !this._hass;
    this._hass = h;
    this.querySelectorAll("ha-entity-picker").forEach((p) => { p.hass = h; });
    if (first && !customElements.get("ha-entity-picker")) this._render();
  }
  connectedCallback() { this._loadPicker(); }
  // ha-entity-picker wordt door HA pas geladen als een editor hem nodig heeft; laat de entities-kaart dat doen
  async _loadPicker() {
    if (customElements.get("ha-entity-picker") || this._loading) return;
    this._loading = true;
    try {
      const h = await window.loadCardHelpers?.();
      const card = h && await h.createCardElement({ type: "entities", entities: [] });
      await card?.constructor?.getConfigElement?.();
    } catch (e) { /* geen helpers: tekstvelden blijven */ }
    if (customElements.whenDefined) await Promise.race([customElements.whenDefined("ha-entity-picker"), new Promise((r) => setTimeout(r, 5000))]);
    if (customElements.get("ha-entity-picker")) this._render();
  }
  _picker(slot, k, domains, filter, ph, label) {
    if (customElements.get("ha-entity-picker")) {
      const p = document.createElement("ha-entity-picker");
      p.hass = this._hass; p.value = this._c?.[k] || ""; p.includeDomains = domains; p.allowCustomEntity = true;
      if (filter) p.entityFilter = filter;
      p.setAttribute("aria-label", label || k);
      p.addEventListener("value-changed", (ev) => { if ((ev.detail?.value || "") !== (this._c?.[k] || "")) this._patch({ [k]: ev.detail?.value || "" }); });
      slot.appendChild(p);
      return;
    }
    // terugval: tekstveld met suggesties uit de bestaande entiteiten
    const i = document.createElement("input"); i.placeholder = ph || `${domains[0]}.…`; i.value = this._c?.[k] || "";
    i.setAttribute("aria-label", label || k);
    const ids = Object.keys(this._hass?.states || {}).filter((id) => domains.includes(id.split(".")[0]) && (!filter || filter({ ...this._hass.states[id], entity_id: id }))).sort();
    if (ids.length) {
      const dl = document.createElement("datalist"); dl.id = `fw-dl-${k}`;
      dl.innerHTML = ids.map((id) => `<option value="${fwEsc(id)}">${fwEsc(this._hass.states[id]?.attributes?.friendly_name || "")}</option>`).join("");
      slot.appendChild(dl); i.setAttribute("list", dl.id);
    }
    i.addEventListener("change", () => this._patch({ [k]: i.value.trim() }));
    slot.appendChild(i);
  }
  _emit(sections) { this._patch({ sections }); }
  _patch(p) {
    const c = { ...this._c };
    for (const [k, v] of Object.entries(p)) { if (v === "" || v == null) delete c[k]; else c[k] = v; }
    this._c = c;
    this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._c }, bubbles: true, composed: true }));
    this._render();
  }
  _render() {
    const cur = Array.isArray(this._c?.sections) ? this._c.sections : FW_DEFAULTS.sections;
    const order = [...cur.filter((k) => k in FW_SECTIONS), ...Object.keys(FW_SECTIONS).filter((k) => !cur.includes(k))];
    const th = String(this._c?.theme || FW_DEFAULTS.theme);
    const isEnt = th.includes(".");
    const opts = (list, sel) => Object.entries(list).map(([k, n]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${n}</option>`).join("");
    const entOpt = isEnt ? `<option value="${th.replace(/[&<>"]/g, "")}" selected>Entiteit: ${th.replace(/[&<>"]/g, "")}</option>` : "";
    const dayNight = th === "auto" || th === "zon" || isEnt;
    this.innerHTML = `<style>
      .fw-ed { font-family: var(--paper-font-body1_-_font-family, sans-serif); }
      .fw-ed p { margin: 4px 0 10px; color: var(--secondary-text-color); font-size: 13px; }
      .fw-ed .row { display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; margin-bottom: 4px;
        border: 1px solid var(--divider-color); border-radius: 10px; }
      .fw-ed .row.off { opacity: .55; }
      .fw-ed label { display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 14px; }
      .fw-ed button { border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color);
        border-radius: 8px; width: 32px; height: 28px; cursor: pointer; margin-left: 4px; }
      .fw-ed button:disabled { opacity: .3; cursor: default; }
      .fw-ed small { color: var(--secondary-text-color); }
      .fw-ed .car { display: grid; gap: 6px; }
      .fw-ed .f { display: grid; grid-template-columns: 120px 1fr; align-items: center; cursor: default; }
      .fw-ed .f input { padding: 6px 8px; border: 1px solid var(--divider-color); border-radius: 8px; background: var(--card-background-color); color: var(--primary-text-color); }
      .fw-ed select { padding: 4px 6px; border-radius: 8px; border: 1px solid var(--divider-color);
        background: var(--card-background-color); color: var(--primary-text-color); font-size: 14px; max-width: 60%; }
      .fw-ed h4 { margin: 14px 0 6px; font-size: 14px; }
      .fw-ed details { border: 1px solid var(--divider-color); border-radius: 10px; margin-bottom: 6px; padding: 4px 10px; }
      .fw-ed summary { cursor: pointer; padding: 6px 0; font-size: 14px; }
      .fw-ed details .car { padding: 4px 0 8px; }
      .fw-ed .f ha-entity-picker, .fw-ed .f input { width: 100%; box-sizing: border-box; }
    </style>
    <div class="fw-ed">
      <h4>Kleuren</h4>
      <div class="row"><label>Kleurset</label><select data-opt="theme">${entOpt}${opts(FW_THEMES, th)}<optgroup label="Dag/nacht">${opts(FW_THEME_MODES, th)}</optgroup></select></div>
      ${dayNight ? `
      <div class="row"><label>Overdag</label><select data-opt="theme_day">${opts(FW_THEMES, this._c?.theme_day || FW_DEFAULTS.theme_day)}</select></div>
      <div class="row"><label>'s Nachts</label><select data-opt="theme_night">${opts(FW_THEMES, this._c?.theme_night || FW_DEFAULTS.theme_night)}</select></div>` : ""}
      <h4>Blokken</h4>
      <p>Zet blokken aan of uit en verschuif ze. Blokken staan per twee naast elkaar; <small>(breed)</small> vult een hele rij.</p>
      ${order.map((k, i) => `<div class="row${cur.includes(k) ? "" : " off"}">
        <label><input type="checkbox" data-k="${k}" ${cur.includes(k) ? "checked" : ""}> ${FW_SECTIONS[k][0]} ${FW_SECTIONS[k][1] ? "<small>(breed)</small>" : ""}</label>
        <span><button data-up="${i}" ${i === 0 ? "disabled" : ""}>▲</button><button data-down="${i}" ${i === order.length - 1 ? "disabled" : ""}>▼</button></span>
      </div>`).join("")}
      <h4>Auto</h4>
      <div class="car">
        ${FW_CAR_FIELDS.map(([k, l, ph]) => `<div class="f"><span>${l}</span>${k === "car_vehicle" ? `<span class="pick" data-pick="${k}"></span>` : `<input data-f="${k}" placeholder="${ph}" value="${fwEsc(this._c?.[k] ?? "")}">`}</div>`).join("")}
      </div>
      <p><small><b>Koppeling met evcc:</b> kies het evcc-voertuig (<code>select.evcc_…_vehicle_name</code>). De kaart neemt dan merk, model, accu, actieradius, laadvermogen, aangesloten/laden, laadplan, sessie en laadmodus zelf over van dat laadpunt. Nodig: een draaiende <a href="https://evcc.io" target="_blank" rel="noopener">evcc</a> en de <a href="${FW_EVCC_LINK}" target="_blank" rel="noopener">evcc-integratie (HACS: marq24/ha-evcc)</a>. Wat je zelf in YAML invult gaat altijd voor. Zonder eigen foto of image-entiteit zoekt de kaart een foto op merk, model en kleur (imagin.studio). <code>none</code> = geen foto.</small></p>
      <h4>Dagtotalen</h4>
      <div class="row"><label><input type="checkbox" data-bool="today_from_sensors" ${this._c?.today_from_sensors ? "checked" : ""}> Losse sensoren gebruiken in plaats van de Energie-statistieken</label></div>
      <p><small>Standaard komen verbruik en kosten van vandaag uit de statistieken van je Energie-instellingen, net als in de Energie-tab. De sensoren onder "Vandaag" zijn dan alleen terugval.</small></p>
      <h4>Verwarmingsadvies</h4>
      <div class="row"><label><input type="checkbox" data-bool="heat_advice" ${this._c?.heat_advice ? "checked" : ""}> Icoon in de kop: gas of ${fwEsc(this._c?.heat_pump_name || "airco")} goedkoper?</label></div>
      ${this._c?.heat_advice ? `<div class="car">${FW_HEAT_FIELDS.map(([k, l, ph]) => `<div class="f"><span>${l}</span><input data-f="${k}" placeholder="${ph}" value="${fwEsc(this._c?.[k] ?? "")}"></div>`).join("")}</div>
      <p><small>Nodig: stroomprijs (met <code>prices</code>) en gasprijs; buitentemperatuur maakt het nauwkeuriger. COP = hoeveel kWh warmte de warmtepomp per kWh stroom levert; staat in de specificaties van je toestel.</small></p>` : ""}
      <h4>Entiteiten</h4>
      <p>Per blok dat aan staat. Typ in een veld om te zoeken op naam of entiteit-id; leegmaken = niet gebruiken.</p>
      ${FW_ENTITY_GROUPS.map(([sec, title, fields, note], gi) => {
        if (!cur.includes(sec)) return "";
        const n = fields.filter(([k]) => this._c?.[k]).length;
        return `<details data-g="${gi}" ${this._open?.has(gi) ? "open" : ""}><summary>${title} <small>(${n}/${fields.length})</small></summary>
          ${note ? `<p><small>${note}</small></p>` : ""}
          <div class="car">${fields.map(([k, l]) => `<div class="f"><span>${l}</span><span class="pick" data-ent="${k}" data-g="${gi}"></span></div>`).join("")}</div>
        </details>`;
      }).join("")}
      <p><small>Lijsten (<code>consumers</code>, <code>lights</code>, <code>calendars</code>) en kleuren (<code>colors</code>) pas je aan in de code-editor (YAML).</small></p>
    </div>`;
    this.querySelectorAll("input[data-f]").forEach((el) => el.addEventListener("change", () => {
      const v = el.value.trim().replace(",", "."), k = el.dataset.f;
      this._patch({ [k]: FW_NUM_FIELDS.includes(k) && v !== "" && Number.isFinite(+v) ? +v : el.value.trim() });
    }));
    this.querySelectorAll("input[data-bool]").forEach((el) => el.addEventListener("change", () => this._patch({ [el.dataset.bool]: el.checked || "" })));
    this.querySelectorAll("[data-pick]").forEach((slot) => this._picker(slot, slot.dataset.pick, ["select"],
      (st) => st.entity_id.endsWith("_vehicle_name"), "select.evcc_wallbox_vehicle_name", "evcc-voertuig"));
    this.querySelectorAll("[data-ent]").forEach((slot) => {
      const [, , fields] = FW_ENTITY_GROUPS[+slot.dataset.g];
      const f = fields.find(([k]) => k === slot.dataset.ent);
      this._picker(slot, f[0], f[2], null, null, f[1]);
    });
    this._open = this._open || new Set();
    this.querySelectorAll("details[data-g]").forEach((d) => d.addEventListener("toggle", () => {
      if (d.open) this._open.add(+d.dataset.g); else this._open.delete(+d.dataset.g);
    }));
    this.querySelectorAll("select[data-opt]").forEach((el) => el.addEventListener("change", () => this._patch({ [el.dataset.opt]: el.value })));
    const read = (o) => o.filter((k) => this.querySelector(`input[data-k="${k}"]`)?.checked);
    this.querySelectorAll("input[data-k]").forEach((el) => el.addEventListener("change", () => this._emit(read(order))));
    this.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.up, o = [...order]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; this._emit(read(o));
    }));
    this.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => {
      const i = +b.dataset.down, o = [...order]; [o[i + 1], o[i]] = [o[i], o[i + 1]]; this._emit(read(o));
    }));
  }
}
customElements.define("flowatt-card-editor", FWEditor);

// losse kaart per blok, bv. type: custom:flowatt-gas-card
class FWSectionCard extends FlowattCard {
  setConfig(config) { super.setConfig({ ...(config || {}), sections: [this.constructor.SEC], _solo: true, show_footer: false }); }
  static getStubConfig() { return {}; }
  static getConfigElement = undefined;
  getCardSize() { return 6; }
  getGridOptions() { return { columns: 12, rows: "auto" }; }
}

customElements.define("flowatt-card", FlowattCard);
Object.keys(FW_SECTIONS).forEach((k) => {
  if (!customElements.get(`flowatt-${k}-card`)) {
    customElements.define(`flowatt-${k}-card`, class extends FWSectionCard { static SEC = k; });
  }
});
window.customCards = window.customCards || [];
window.customCards.push({ type: "flowatt-card", name: "Flowatt", description: "Volledig energiedashboard; blokken aan/uit en verschuifbaar", preview: false });
Object.keys(FW_SECTIONS).forEach((k) => window.customCards.push({ type: `flowatt-${k}-card`, name: `Flowatt · ${FW_SECTIONS[k][0]}`, description: `Los blok uit Flowatt: ${FW_SECTIONS[k][0]}` }));
console.info(`%c FLOWATT-CARD %c v${FW_VERSION} `, "background:#5ee06b;color:#0e1726;font-weight:700", "background:#16233a;color:#e8eef8");
