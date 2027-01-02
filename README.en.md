# Flowatt

🇳🇱 [Nederlands](README.md) · 🇬🇧 English

> [!WARNING]
> **Alpha release.** This card was built for one specific setup (Sigenergy home battery, evcc, dynamic energy contract, P1/water meter) and is only now being made generic. Expect rough edges: empty blocks when an entity is missing, options that may still change, and few error messages. Use at your own risk and report problems via *Issues*.
>
> The card's interface is **Dutch only** for now. Every entity must be configured yourself; nothing is auto-detected except the weather entity and the per-device list from the Energy dashboard.

An energy dashboard for Home Assistant in a single card, built for a wall tablet (iPad/Android) and phone. Every block can be switched on and off, reordered, or placed on its own on another dashboard.

**Blocks**

| Block | Contents |
|---|---|
| `header` | Title, 4-day weather forecast and clock |
| `flow` | Live energy flows (solar, grid, home battery, EV charger → house), with popups: **Huis** (house) → power usage per device, **Thuisaccu** (home battery) → gauges, energy statistics (day/week/month) and the last 24 hours |
| `car` | Car: battery, range, charging power, charge plan and evcc mode buttons |
| `solar` | Solar forecast today/tomorrow with actual yield, irradiance and reliability |
| `prices` | Dynamic electricity prices per 15 minutes (today/tomorrow), tap for the price at a given time |
| `usage` | Today: net electricity usage, electricity balance, gas usage and gas cost |
| `water` | Water usage per day (7/30 days) with live flow |
| `gas` | Gas usage per day (7/30 days) with price or outside temperature as a line |

## Installation

### Via the Marketplace (Home Assistant 2026.11+) or HACS
1. **Settings → Marketplace** (or HACS) → ⋮ → **Add from link / Custom repository**.
2. Paste `https://github.com/Itsmmai/flowatt-card`, type **Dashboard / Lovelace**.
3. Install **Flowatt** and refresh the browser.

### Manual
1. Copy `dist/flowatt-card.js` to `/config/www/flowatt/`.
2. Add a resource: **Settings → Dashboards → ⋮ → Resources** → `/local/flowatt/flowatt-card.js?v=0.2.4`, type **JavaScript module**.

## Usage

### Full page
Looks best in a **panel** view (one card across the full width):

```yaml
views:
  - title: Energie
    path: energie
    type: panel
    cards:
      - type: custom:flowatt-card
```

Blocks can be switched on/off and reordered in the visual editor (checkboxes and ▲▼) or in YAML:

```yaml
type: custom:flowatt-card
sections: [header, flow, car, solar, prices, usage, water]   # without gas
```

Blocks are automatically placed two side by side; `header` and `usage` are always full width, and a block left on its own also becomes full width. If `gas` is off, the gas tiles in `usage` disappear as well.

### Separate cards
Every block also exists as its own card:

```yaml
type: custom:flowatt-prices-card
```

`flowatt-header-card`, `-flow-card`, `-car-card`, `-solar-card`, `-prices-card`, `-usage-card` (option `gas: false`), `-water-card`, `-gas-card`.

## Configuration

There are **no default entities**: fill in the entities of your own installation. A block without entities stays empty; switch it off via `sections`.

The easiest way is the **visual editor**: under **Entities** (Entiteiten) each enabled block has a collapsible list of search fields. Type part of the name or entity id and pick one. Only lists (`consumers`, `lights`, `calendars`) and `colors` need YAML. In YAML a minimal example looks like this:

```yaml
type: custom:flowatt-card
sections: [header, flow, prices, usage]
pv_power: sensor.pv_power
grid_power: sensor.grid_power
battery_power: sensor.battery_power
battery_soc: sensor.battery_soc
load_power: sensor.house_power
price: sensor.electricity_price
```

### General
| Option | Meaning |
|---|---|
| `sections` | List of blocks in order (see above) |
| `show_footer` | Footer line with update time and status (`true`) |
| `title`, `title_accent`, `subtitle` | Texts in the header |
| `weather` | `weather.*` entity for the forecast (empty = the first one found) |
| `battery_name` | Title of the battery popup (`Thuisaccu`) |
| `irradiance_source` | Caption under the irradiance tile, e.g. `Buienradar` |

### Colours
| Option | Meaning |
|---|---|
| `theme` | Colour set: `regie` (default, dark blue), `nacht` (black, dimmed), `grafiet` (neutral dark), `licht` (light) or `ha` (follows your Home Assistant theme). Or automatic: `auto` (follows HA's light/dark mode) or `zon` (day/night via `sun.sun`). An entity is also allowed: an `input_select` with a set name as its state, or an `input_boolean` (on = night, off = day) |
| `theme_day`, `theme_night` | Which set to use during the day and at night with `auto`, `zon` or an on/off entity (`licht` and `nacht`) |
| `colors` | Override individual colours. Applies to all sets, or to one set only if you put it under the set name |

All colours in the card, charts and popups come from the same set, so everything matches. Names you can override:
`bg1`, `bg2`, `glow`, `panel`, `surface`, `deep`, `line`, `txt`, `mut`, `dim`, `green`, `yellow`, `red`, `cyan`, `orange`,
`purple`, `teal`, `blue`, `slate`, `home`, `batt`, `gas`, `gas2`, `water`, `water2`.

```yaml
theme: zon            # light during the day, night after sunset
theme_day: licht
theme_night: nacht
colors:
  green: "#00c853"    # in all sets
  nacht:
    txt: "#b0b8c4"    # a bit softer, in the night set only
```

For a wall tablet you can also let an automation switch it, for example an `input_select.energie_thema`
with the options `licht`, `nacht`, `grafiet` and `theme: input_select.energie_thema` in the card.

### Energy flows (power in kW)
| Option | Meaning |
|---|---|
| `pv_power` | Solar power |
| `grid_power` | Grid power (+ = import, − = export) |
| `battery_power` | Battery power (+ = charging) |
| `battery_soc` | Home battery state of charge (%) |
| `load_power` | Total house consumption |
| `ems_mode` | Mode of the energy management system (display only) |

### Car and charging
`car_name` (make), `car_model`, `car_vehicle`, `car_color`, `car_image_entity` (an `image.*` entity) or `car_image`, `car_soc`, `car_range`, `car_fuel_range`, `charge_power` (kW), `charging`, `connected`, `plan_end`, `plan_time`, `session_energy`, `session_price`, `evcc_mode` (`select.*` with options `off`/`smart`/`now`).

**evcc integration (recommended)**

Requires: a running [evcc](https://evcc.io) and the **evcc integration for Home Assistant** ([marq24/ha-evcc](https://github.com/marq24/ha-evcc), installable via HACS/Marketplace). Then just pick the vehicle:

```yaml
type: custom:flowatt-card
car_vehicle: select.evcc_wallbox_vehicle_name
```

From that name the card derives the loadpoint (`evcc_wallbox`) and fills in by itself: `car_soc`, `car_range`, `charge_power`, `charging`, `connected`, `plan_end`, `plan_time`, `session_energy`, `session_price` and `evcc_mode` (e.g. `sensor.evcc_wallbox_vehicle_soc`, `select.evcc_wallbox_mode`). Only entities that exist are used. Anything you fill in yourself always takes precedence, useful for e.g. a better range from the car's own integration or `car_fuel_range` (petrol, not in evcc). If the selected vehicle doesn't exist, the car block shows a message with a link to the integration.

**Which car and which picture**
- `car_vehicle`: the evcc vehicle selector, e.g. `select.evcc_wallbox_vehicle_name`. When set, make and model follow the car evcc sees at the charger (title "Ford Kuga" → **FORD** Kuga). Otherwise `car_name` and `car_model` apply.
- Picture, in this order: `car_image` (your own path or URL, e.g. `/local/car.png`) → `car_image_entity` → automatic.
- Automatic: without a picture of your own, the card looks up a picture by make + first word of the model at imagin.studio, optionally in colour `car_color` (English colour name, e.g. `blue`, `white`, `grey`). Your browser fetches that picture from there; only make, model and colour are sent. `car_image: none` turns this off, `car_image: auto` uses the automatic picture even when there is a `car_image_entity`. No picture found → a car icon.
- These fields are also in the visual editor under **Auto**.

### Prices and solar
| Option | Meaning |
|---|---|
| `price` | Price sensor with attribute `prices: [{from, till, price}]` (e.g. Frank Energie), values in €/kWh |
| `solar_forecast` | Forecast with attribute `timeseries` (evcc *Solar forecast*) |
| `solar_today`, `solar_remaining`, `solar_tomorrow` | Forecast in kWh (e.g. Forecast.Solar) |
| `pv_today` | Energy produced today |
| `irradiance` | Irradiance (W/m²) |

### Today, gas and water
**Today's usage and costs come automatically from your Energy settings**, with the same statistics and calculation as Home Assistant's Energy tab: grid import, export, cost and compensation, gas and water, from 00:00 up to the last full hour (like the Energy tab). The header shows up to what time. Costs come from the cost sensors HA creates for the Energy tab. Nothing to configure.

The sensors below are only a fallback (when something is not in your Energy settings), or set `today_from_sensors: true` to always use them.

`grid_import_today`, `grid_export_today`, `power_cost_today`, `power_balance_today`, `gas_today`, `gas_price`, `gas_stat` (gas meter with statistics), `outside_temp`, `water_today` (m³), `water_flow` (L/min), `water_price`, `water_stat` (water meter with statistics).

Optional: `gas_price_tomorrow` is a sensor with the estimated all-in gas price in €/m³ for the next gas day (06:00 in the HA time zone). Before midnight the label is Morgen vanaf 06:00 (tomorrow from 06:00); between midnight and 06:00 it is Vandaag vanaf 06:00 (today from 06:00). From 06:00 onward it targets the following gas day. Prefer a `valid_from` attribute containing the target date (`YYYY-MM-DD`) or an ISO timestamp with time zone for 06:00. Without it, the card derives the gas day from `last_updated`; the sensor itself must only provide current forecasts. An estimate for the wrong day or without a valid timestamp is hidden. When `gas_price` contains a valid price interval starting at 06:00 for the same gas day, the confirmed price replaces the estimate. The difference from the current price is shown in cents. Without this option the gas block is unchanged.

### Heating advice: gas or heat pump?
With `heat_advice: true` the header shows an icon telling whether heating with gas (boiler) or with the heat pump/air conditioner is cheaper right now. Tap it for a popup comparing **now**, the **next 4 hours**, the **next 12 hours** and the **next 24 hours** (while tomorrow's prices are not known yet: the **rest of today**), each with how certain it is. If the cheapest option changes within a period it says *Wisselen* (switch) with the split.

Calculation, in cents per kWh of heat:
- **Gas**: gas price ÷ (`gas_kwh_per_m3` × `gas_efficiency`). If the gas price sensor has a `prices` attribute, the hourly price is used.
- **Heat pump/AC**: electricity price ÷ COP. The COP is estimated from the outdoor temperature: `cop_at_5` + `cop_slope` × (temperature − 5), limited to `cop_min`…`cop_max`. Now: `outside_temp` (or the weather entity); later: the weather entity's hourly forecast.

The label per period tells how certain the advice is: *zeker* (certain) if the advice stays the same when the COP turns out 10% (now), 15% (4 h), 20% (12 h) or 30% (24 h) higher or lower; with a smaller margin *vrij zeker*, *minder zeker* or *onzeker*.

Needs `price` (with `prices`) and `gas_price`; `outside_temp` makes it more accurate. Own solar power and home battery are not taken into account.

| Option | Meaning |
|---|---|
| `heat_advice` | Icon and popup on (`false`) |
| `heat_pump_name` | Name of the heat pump/AC (`Airco`) |
| `cop_at_5`, `cop_slope` | Estimated COP at 5 °C (`3`) and change per degree (`0.08`) |
| `cop_min`, `cop_max` | COP limits (`1.5`, `5`) |
| `gas_efficiency` | Boiler efficiency (`0.9`) |
| `gas_kwh_per_m3` | Energy content of natural gas in kWh/m³ (`9.77`) |

### Battery popup
`soh`, `cell_temp`, `pcs_temp`, `grid_status`, `running_state`, `load_today`, `batt_in_today`, `batt_out_today`, and for the energy statistics the cumulative counters `acc_pv`, `acc_load`, `acc_grid_in`, `acc_grid_out`, `acc_batt_in`, `acc_batt_out`. Gauge scale: `pv_max` (kW).

### Power usage popup
The device list comes automatically from **Settings → Energy → Individual devices**, including the hierarchy ("upstream device"). Without Energy settings the card uses `consumers: [{entity, name, icon}]`. `consumers_max` sets how many devices the popup shows, `standby_power` shows standby consumption.

## Notifications (blueprints)
The card only runs while a dashboard is open, so notifications are sent by Home Assistant itself through an automation. Ready-made blueprints live in [`blueprints/`](blueprints/) (their texts are in Dutch).

### Water leak
[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fwaterlek.yaml)

Sends a notification through a notify service of your choice (e.g. `notify.mobile_app_phone`, `notify.pushover`) on:
- **continuous flow**: flow above *y* L/min for more than *x* minutes (default 30 min, 0.5 L/min);
- **no zero moment**: *z* hours without a single moment of zero flow (off by default; 3–4 hours catches a running toilet);
- **existing leak sensor**: a leak detector or your water meter's own leak detection turns on (e.g. *Continuous flow leak*, *Micro leak* of a WaterP1). Only want that? Set the continuous-flow duration to 0.

While the leak continues a reminder is sent (hourly by default, 0 = off), and a "water stopped" message once the flow stops (can be turned off). Also: a short quiet period afterwards (default 15 min), entities that pause the check (e.g. "watering the garden") and room for extra actions, such as turning on an `alert` helper or closing a valve. Requires a flow sensor in L/min (the same as the card's `water_flow`) and Home Assistant 2025.4 or later.

**Water meter silent (fault).** Optional: give presence entities (e.g. `person.*` or `zone.home`) and a number of hours (e.g. 12). If someone has been home all that time while the meter measured nothing (or was unavailable), a "🚰 check the water meter" notification follows, and "✅ meter measuring again" once it does. This is not treated as a leak: it goes to its own (optional) Alert Redux alert, not to the leak status text, and the extra actions (e.g. closing a valve) are not run.

**Alerters.** Instead of (or next to) a plain notification the blueprint can also:
- fire a manual **Alert Redux** alert (`alert_redux.fire`, with `fire_data.reden` and `fire_data.bericht`) and dismiss it when it's over. Alert Redux then handles reminders, acknowledging and snoozing; create a *manual* alert in Alert Redux with e.g. `{{ fire_data.bericht }}` as message;
- keep a **status text** in an `input_text` helper, for instance for the **AlertTicker** card. While there's a leak it holds the message, afterwards "Geen lek". In AlertTicker: `entity: input_text.…`, `operator: not_contains`, `state: Geen lek`, `message: "{state}"`.

The notify service can then be left empty. Other alerters (Alert2, HA `alert`) can be hooked up through the extra actions.

Manual import: **Settings → Automations → Blueprints → Import blueprint** and paste
`https://github.com/Itsmmai/flowatt-card/blob/main/blueprints/automation/flowatt/waterlek.yaml`.

### High power usage
[![Import blueprint](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fstroomverbruik.yaml)

Sends a notification when power stays above *y* watts for more than *x* minutes (default 10 min, 5000 W), for example a forgotten heater or oven, or grid import approaching the main fuse. Works with any power sensor in W or kW: your smart meter's grid import or the total house load (the unit is detected automatically).

It only counts as over once usage stays below the threshold for a few minutes (default 5 min), so an oven cycling on and off doesn't cause a series of notifications. Otherwise the same as Water leak: reminder (every 30 minutes by default), a "✅ power usage back to normal" message, quiet period, pause entities (e.g. "car charging"), extra actions, Alert Redux and a status text (ok text "Verbruik normaal"). It re-checks after the quiet period, after a restart or reload and when a pause ends.

## Development
A single file without a build step: `dist/flowatt-card.js`. Test with `npm install && npm test` (syntax check plus a smoke test with a fake HA). A new version: bump `FW_VERSION`, update `CHANGELOG.md` and run **Actions → Release → Run workflow**. Versions below 1.0 are published as alpha/pre-release.

## License
MIT
