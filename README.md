# Flowatt

🇳🇱 Nederlands · 🇬🇧 [English](README.en.md)

> [!WARNING]
> **Alpha-versie.** Deze kaart is gebouwd voor één specifieke installatie (Sigenergy-accu, evcc, dynamisch contract, P1/watermeter) en wordt nu pas algemeen gemaakt. Verwacht ruwe randjes: lege blokken als een entiteit ontbreekt, opties die nog veranderen en weinig foutmeldingen. Gebruik op eigen risico en meld problemen via *Issues*.
>
> *English: see [README.en.md](README.en.md).*

Een energiedashboard voor Home Assistant in één kaart, gebouwd voor een wandtablet (iPad/Android) en telefoon. Alle blokken kun je aan- en uitzetten, verschuiven, of los op een ander dashboard plaatsen.

**Blokken**

| Blok | Inhoud |
|---|---|
| `header` | Titel, 4-daagse weersverwachting en klok |
| `flow` | Live energiestromen (zon, net, thuisaccu, laadpaal → huis), met popups: **Huis** → stroomverbruik per apparaat, **Thuisaccu** → meters, energiestatistieken (dag/week/maand) en de afgelopen 24 uur |
| `car` | Auto: accu, actieradius, laadvermogen, laadplan en evcc-modusknoppen |
| `solar` | Zonneprognose vandaag/morgen met werkelijke opbrengst, instraling en betrouwbaarheid |
| `prices` | Dynamische stroomprijzen per kwartier (vandaag/morgen), tik voor de prijs op een tijdstip |
| `usage` | Vandaag: netto stroomverbruik, stroomsaldo, gasverbruik en gaskosten |
| `water` | Waterverbruik per dag (7/30 dagen) met live doorstroming |
| `gas` | Gasverbruik per dag (7/30 dagen) met prijs of buitentemperatuur als lijn |

## Installatie

### Via de Marketplace (Home Assistant 2026.11+) of HACS
1. **Instellingen → Marketplace** (of HACS) → ⋮ → **Add from link / Aangepaste repository**.
2. Plak `https://github.com/Itsmmai/flowatt-card`, type **Dashboard / Lovelace**.
3. Installeer **Flowatt** en ververs de browser.


### Handmatig
1. Kopieer `dist/flowatt-card.js` naar `/config/www/flowatt/`.
2. Voeg een resource toe: **Instellingen → Dashboards → ⋮ → Resources** → `/local/flowatt/flowatt-card.js?v=0.2.4`, type **JavaScript module**.

## Gebruik

### Volledige pagina
Het mooist in een **paneel**-weergave (één kaart over de hele breedte):

```yaml
views:
  - title: Energie
    path: energie
    type: panel
    cards:
      - type: custom:flowatt-card
```

Blokken aan/uit en in volgorde zetten kan in de visuele editor (vinkjes en ▲▼) of in YAML:

```yaml
type: custom:flowatt-card
sections: [header, flow, car, solar, prices, usage, water]   # zonder gas
```

Blokken staan automatisch per twee naast elkaar; `header` en `usage` zijn altijd breed, en een blok dat alleen overblijft wordt ook breed. Staat `gas` uit, dan verdwijnen ook de gastegels uit `usage`.

### Losse kaarten
Elk blok bestaat ook als eigen kaart:

```yaml
type: custom:flowatt-prices-card
```

`flowatt-header-card`, `-flow-card`, `-car-card`, `-solar-card`, `-prices-card`, `-usage-card` (optie `gas: false`), `-water-card`, `-gas-card`.

## Instellingen

Er zijn **geen standaard-entiteiten**: vul zelf de entiteiten van jouw installatie in. Een blok zonder entiteiten blijft leeg; zet het dan uit via `sections`.

De makkelijkste manier is de **visuele editor**: onder **Entiteiten** staat per blok dat aan staat een uitklaplijst met zoekvelden. Typ een deel van de naam of het entiteit-id en kies. Alleen lijsten (`consumers`, `lights`, `calendars`) en `colors` gaan via YAML. In YAML ziet een minimaal voorbeeld er zo uit:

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

### Algemeen
| Optie | Betekenis |
|---|---|
| `sections` | Lijst met blokken in volgorde (zie boven) |
| `show_footer` | Voetregel met update-tijd en status (`true`) |
| `title`, `title_accent`, `subtitle` | Teksten in de kop |
| `weather` | `weather.*`-entiteit voor de verwachting (leeg = de eerste die gevonden wordt) |
| `battery_name` | Titel van de accu-popup (`Thuisaccu`) |
| `irradiance_source` | Onderschrift bij de instralingstegel, bv. `Buienradar` |

### Kleuren
| Optie | Betekenis |
|---|---|
| `theme` | Kleurset: `regie` (standaard, donkerblauw), `nacht` (zwart, gedimd), `grafiet` (neutraal donker), `licht` of `ha` (volgt je Home Assistant-thema). Of automatisch: `auto` (volgt licht/donker van HA) of `zon` (dag/nacht via `sun.sun`). Een entiteit mag ook: een `input_select` met een setnaam als status, of een `input_boolean` (aan = nacht, uit = dag) |
| `theme_day`, `theme_night` | Welke set overdag en 's nachts bij `auto`, `zon` of een aan/uit-entiteit (`licht` en `nacht`) |
| `colors` | Losse kleuren overschrijven. Geldt voor alle sets, of alleen voor één set als je hem onder de setnaam zet |

Alle kleuren in kaart, grafieken en popups komen uit dezelfde set, zodat alles bij elkaar past. Te overschrijven namen:
`bg1`, `bg2`, `glow`, `panel`, `surface`, `deep`, `line`, `txt`, `mut`, `dim`, `green`, `yellow`, `red`, `cyan`, `orange`,
`purple`, `teal`, `blue`, `slate`, `home`, `batt`, `gas`, `gas2`, `water`, `water2`.

```yaml
theme: zon            # overdag licht, na zonsondergang nacht
theme_day: licht
theme_night: nacht
colors:
  green: "#00c853"    # in alle sets
  nacht:
    txt: "#b0b8c4"    # alleen in de nachtset nog iets zachter
```

Voor een wandtablet kun je ook een automatisering laten schakelen, bijvoorbeeld een `input_select.energie_thema`
met de opties `licht`, `nacht`, `grafiet` en `theme: input_select.energie_thema` in de kaart.

### Energiestromen (vermogen in kW)
| Optie | Betekenis |
|---|---|
| `pv_power` | Zonnevermogen |
| `grid_power` | Netvermogen (+ = afname, − = teruglevering) |
| `battery_power` | Accuvermogen (+ = laden) |
| `battery_soc` | Laadstand thuisaccu (%) |
| `load_power` | Totaal verbruik huis |
| `ems_mode` | Modus van de energiebeheerder (alleen weergave) |

### Auto en laden
`car_name` (merk), `car_model`, `car_vehicle`, `car_color`, `car_image_entity` (een `image.*`-entiteit) of `car_image`, `car_soc`, `car_range`, `car_fuel_range`, `charge_power` (kW), `charging`, `connected`, `plan_end`, `plan_time`, `session_energy`, `session_price`, `evcc_mode` (`select.*` met opties `off`/`smart`/`now`).

**Koppeling met evcc (aanbevolen)**

Vereist: een draaiende [evcc](https://evcc.io) en de **evcc-integratie voor Home Assistant** ([marq24/ha-evcc](https://github.com/marq24/ha-evcc), te installeren via HACS/Marketplace). Kies daarna alleen het voertuig:

```yaml
type: custom:flowatt-card
car_vehicle: select.evcc_wallbox_vehicle_name
```

De kaart leidt uit die naam het laadpunt af (`evcc_wallbox`) en vult zelf in: `car_soc`, `car_range`, `charge_power`, `charging`, `connected`, `plan_end`, `plan_time`, `session_energy`, `session_price` en `evcc_mode` (bv. `sensor.evcc_wallbox_vehicle_soc`, `select.evcc_wallbox_mode`). Alleen entiteiten die bestaan worden gebruikt. Wat je zelf invult gaat altijd voor, handig voor bv. een betere actieradius uit de auto-integratie of `car_fuel_range` (benzine, niet in evcc). Bestaat het gekozen voertuig niet, dan toont het autoblok een melding met een link naar de integratie.

**Welke auto en welke foto**
- `car_vehicle`: de evcc-voertuigkeuze, bv. `select.evcc_wallbox_vehicle_name`. Is die ingevuld, dan volgen merk en model de auto die evcc aan de lader ziet (titel "Ford Kuga" → **FORD** Kuga). Anders gelden `car_name` en `car_model`.
- Foto, in deze volgorde: `car_image` (eigen pad of URL, bv. `/local/auto.png`) → `car_image_entity` → automatisch.
- Automatisch: zonder eigen foto zoekt de kaart een foto op merk + eerste woord van het model bij imagin.studio, eventueel in kleur `car_color` (Engelse kleurnaam, bv. `blue`, `white`, `grey`). Je browser haalt die foto daar op; alleen merk, model en kleur gaan mee. `car_image: none` zet dit uit, `car_image: auto` gebruikt de automatische foto ook als er een `car_image_entity` is. Geen foto gevonden → een auto-icoon.
- Deze velden staan ook in de visuele editor onder **Auto**.

### Prijzen en zon
| Optie | Betekenis |
|---|---|
| `price` | Prijssensor met attribuut `prices: [{from, till, price}]` (bv. Frank Energie), waarden in €/kWh |
| `solar_forecast` | Prognose met attribuut `timeseries` (evcc *Solar forecast*) |
| `solar_today`, `solar_remaining`, `solar_tomorrow` | Prognose in kWh (bv. Forecast.Solar) |
| `pv_today` | Opgewekte energie vandaag |
| `irradiance` | Instraling (W/m²) |

### Vandaag, gas en water
**Verbruik en kosten van vandaag komen automatisch uit je Energie-instellingen**, met dezelfde statistieken en rekenwijze als de Energie-tab van HA: netafname, teruglevering, kosten en terugleververgoeding, gas en water, van 00:00 tot het laatste hele uur (zoals de Energie-tab). In de kop van het blok staat tot hoe laat. Kosten komen uit de kostensensoren die HA zelf voor de Energie-tab maakt. Je hoeft hiervoor niets in te stellen.

De sensoren hieronder zijn alleen nog terugval (als iets niet in je Energie-instellingen staat), of zet `today_from_sensors: true` om ze altijd te gebruiken.

`grid_import_today`, `grid_export_today`, `power_cost_today`, `power_balance_today`, `gas_today`, `gas_price`, `gas_stat` (gasmeter met statistiek), `outside_temp`, `water_today` (m³), `water_flow` (L/min), `water_price`, `water_stat` (watermeter met statistiek).

Optioneel: `gas_price_tomorrow` is een sensor met de geschatte all-in gasprijs in €/m³ voor de eerstvolgende gasdag (06:00 in de HA-tijdzone). Voor middernacht heet die prijs "Morgen vanaf 06:00"; tussen middernacht en 06:00 heet hij "Vandaag vanaf 06:00". Na 06:00 wordt de volgende gasdag bedoeld. Geef bij voorkeur het attribuut `valid_from` met de geldigheidsdatum (`YYYY-MM-DD`) of een ISO-tijdstip inclusief tijdzone voor 06:00. Zonder dit attribuut leidt de kaart de gasdag af uit `last_updated`; zorg dat de sensor zelf alleen actuele voorspellingen levert. Een schatting voor de verkeerde dag of zonder geldig tijdstempel wordt niet weergegeven. Als `gas_price` een geldig prijsinterval voor dezelfde gasdag vanaf 06:00 bevat, vervangt de definitieve prijs de schatting. Het verschil met de actuele prijs staat in centen naast de nieuwe prijs. Zonder deze optie blijft het gasblok ongewijzigd.

### Verwarmingsadvies: gas of airco?
Met `heat_advice: true` staat er in de kop een icoon dat laat zien of verwarmen met gas (cv-ketel) of met de warmtepomp/airco nu goedkoper is. Tik erop voor een popup met de vergelijking voor **nu**, de **komende 4 uur**, de **komende 12 uur** en de **komende 24 uur** (zolang de prijzen voor morgen nog niet bekend zijn: de **rest van vandaag**), telkens met hoe zeker dat is. Wisselt het binnen een periode, dan staat er *Wisselen* met de verdeling.

Rekenwijze, in ct per kWh warmte:
- **Gas**: gasprijs ÷ (`gas_kwh_per_m3` × `gas_efficiency`). Heeft de gasprijssensor een attribuut `prices`, dan telt de prijs per uur mee.
- **Warmtepomp/airco**: stroomprijs ÷ COP. De COP wordt geschat uit de buitentemperatuur: `cop_at_5` + `cop_slope` × (temperatuur − 5), begrensd tussen `cop_min` en `cop_max`. Nu: `outside_temp` (of het weer); later: de uurverwachting van de weerentiteit.

Het label per periode zegt hoe zeker het advies is: *zeker* als het advies gelijk blijft wanneer de COP 10% (nu), 15% (4 uur), 20% (12 uur) of 30% (24 uur) hoger of lager uitvalt; bij een kleiner verschil *vrij zeker*, *minder zeker* of *onzeker*.

Nodig: `price` (met `prices`) en `gas_price`; `outside_temp` maakt het nauwkeuriger. Eigen zonnestroom en thuisaccu worden niet meegerekend.

| Optie | Betekenis |
|---|---|
| `heat_advice` | Icoon en popup aan (`false`) |
| `heat_pump_name` | Naam van de warmtepomp/airco (`Airco`) |
| `cop_at_5`, `cop_slope` | Geschatte COP bij 5 °C (`3`) en verandering per graad (`0.08`) |
| `cop_min`, `cop_max` | Grenzen van de COP (`1.5`, `5`) |
| `gas_efficiency` | Rendement van de cv-ketel (`0.9`) |
| `gas_kwh_per_m3` | Energie-inhoud aardgas in kWh/m³ (`9.77`) |

### Accu-popup
`soh`, `cell_temp`, `pcs_temp`, `grid_status`, `running_state`, `load_today`, `batt_in_today`, `batt_out_today`, en voor de energiestatistieken de cumulatieve tellers `acc_pv`, `acc_load`, `acc_grid_in`, `acc_grid_out`, `acc_batt_in`, `acc_batt_out`. Schaal van de meters: `pv_max` (kW).

### Stroomverbruik-popup
De apparatenlijst komt automatisch uit **Instellingen → Energie → Individuele apparaten**, inclusief de hiërarchie ("valt onder"). Zonder Energie-instellingen gebruikt de kaart `consumers: [{entity, name, icon}]`. `consumers_max` bepaalt hoeveel apparaten de popup toont, `standby_power` toont sluimerverbruik.

## Meldingen (blueprints)
De kaart werkt alleen als er een dashboard openstaat, dus meldingen verstuurt Home Assistant zelf via een automatisering. In de map [`blueprints/`](blueprints/) staan kant-en-klare blueprints.

### Waterlek
[![Blueprint importeren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fwaterlek.yaml)

Stuurt een melding via een notify-dienst naar keuze (bv. `notify.mobile_app_telefoon`, `notify.pushover`) bij:
- **continu doorstromen**: doorstroming langer dan *x* minuten boven *y* L/min (standaard 30 min, 0,5 L/min);
- **geen nulmoment**: *z* uur lang geen enkel moment zonder waterverbruik (standaard uit; 3–4 uur vangt een doorlopend toilet);
- **bestaande lek-sensor**: een lekmelder of de lekdetectie van je watermeter gaat aan (bv. *Continuous flow leak*, *Micro leak* van een WaterP1). Alleen die gebruiken? Zet de duur van continu doorstromen op 0.

Zolang het lek doorgaat komt er een herinnering (standaard elk uur, 0 = uit) en zodra het water weer stilstaat een bericht "Water gestopt" (uit te zetten). Verder: een korte stilteperiode na afloop (standaard 15 min), entiteiten waarmee je de controle pauzeert (bv. "tuin sproeien") en ruimte voor extra acties, zoals een `alert`-helper aanzetten of een kraan dichtdraaien. Nodig: een doorstromingssensor in L/min (dezelfde als `water_flow` van de kaart) en Home Assistant 2025.4 of nieuwer.

**Watermeter stil (storing).** Optioneel: geef aanwezigheid op (bv. `person.*` of `zone.home`) en een aantal uren (bv. 12). Is er al die tijd iemand thuis en meet de meter niets (of is hij onbereikbaar), dan volgt een melding "🚰 Watermeter controleren" en zodra hij weer meet "✅ Watermeter meet weer". Dit telt niet als lek: het gaat naar een eigen (optioneel) Alert Redux-alert, niet naar de lek-statustekst, en de extra acties (bv. kraan dicht) worden niet uitgevoerd.

**Alerters.** In plaats van (of naast) een gewone melding kan de blueprint ook:
- een handmatig **Alert Redux**-alert afvuren (`alert_redux.fire`, met `fire_data.reden` en `fire_data.bericht`) en beëindigen als het voorbij is. Alert Redux regelt dan herinneringen, bevestigen en snoozen; maak in Alert Redux een alert van het type *handmatig* met bijvoorbeeld als bericht `{{ fire_data.bericht }}`;
- een **statustekst** bijhouden in een `input_text`-helper, bijvoorbeeld voor de **AlertTicker**-kaart. Zolang er een lek is staat het bericht erin, daarna "Geen lek". In AlertTicker: `entity: input_text.…`, `operator: not_contains`, `state: Geen lek`, `message: "{state}"`.

De meldingsdienst mag dan leeg blijven. Andere alerters (Alert2, HA `alert`) koppel je via de extra acties.

Handmatig importeren: **Instellingen → Automatiseringen → Blueprints → Blueprint importeren** en plak
`https://github.com/Itsmmai/flowatt-card/blob/main/blueprints/automation/flowatt/waterlek.yaml`.

### Hoog stroomverbruik
[![Blueprint importeren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fstroomverbruik.yaml)

Stuurt een melding als het vermogen langer dan *x* minuten boven *y* watt blijft (standaard 10 min, 5000 W), bijvoorbeeld een vergeten kachel of oven, of een netafname die de hoofdzekering nadert. Werkt met elke vermogenssensor in W of kW: de netafname van je slimme meter of het totale huisverbruik (de eenheid wordt automatisch herkend).

Het telt pas als voorbij als het verbruik een paar minuten onder de drempel blijft (standaard 5 min), zodat een oven die aan en uit schakelt geen reeks meldingen geeft. Verder hetzelfde als bij Waterlek: herinnering (standaard elk half uur), bericht "✅ Stroomverbruik weer normaal", stilteperiode, pauze-entiteiten (bv. "auto laden"), extra acties, Alert Redux en een statustekst (ok-tekst "Verbruik normaal"). Opnieuw controleren gebeurt na de stilteperiode, na een herstart of herladen en als een pauze eindigt.

### Stroombewaking
[![Blueprint importeren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fstroombewaking.yaml)

Vier losse controles, elk met een eigen Alert Redux-alert (of een gewone melding):
- **Stroomstoring**: je omvormer of thuisaccu meldt "off grid", of je slimme meter geeft een tijd geen gegevens meer.
- **Thuisaccu bijna leeg**: de laadtoestand zakt onder een grens, eventueel alleen als de stroom op dat moment duur is.
- **Sluipverbruik 's nachts**: in een nachtvenster (standaard 02:00–05:00) zakt het verbruik nergens onder een grens.
- **Opvallend verbruik**: het afgelopen uur gebruikte het huis veel meer dan normaal op dat uur, en meer dan op dat uur in alle vergelijkingsdagen. Met pauze-entiteiten, bv. de laadpaal.

### Energieoverzicht
[![Blueprint importeren](https://my.home-assistant.io/badges/blueprint_import.svg)](https://my.home-assistant.io/redirect/blueprint_import/?blueprint_url=https%3A%2F%2Fgithub.com%2FItsmmai%2Fflowatt-card%2Fblob%2Fmain%2Fblueprints%2Fautomation%2Fflowatt%2Fenergieoverzicht.yaml)

Elke maandag een weekoverzicht en/of elke 1e een maandoverzicht naar je telefoon of Pushover: stroom van en naar het net, zon, thuisaccu, gas, gas per graaddag, water en kosten. Steeds met het verschil met de vorige periode en, als er gegevens zijn, met dezelfde periode vorig jaar. Alles komt uit de statistieken van het Energie-dashboard. Testen kan met het event `flowatt_energieoverzicht` (data `periode: week` of `maand`).

## Ontwikkeling
Eén bestand zonder build-stap: `dist/flowatt-card.js`. Testen met `npm install && npm test` (syntaxcontrole plus een rooktest met nep-HA). Een nieuwe versie: hoog `FW_VERSION` op, werk `CHANGELOG.md` bij en start **Actions → Release → Run workflow**. Versies onder 1.0 worden als alpha/pre-release gepubliceerd.

## Licentie
MIT
