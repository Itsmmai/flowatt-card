# Changelog

## 0.5.0 (alpha)
- **Gasprijs morgen** in het gasblok: nieuwe optie `gas_price_tomorrow` (sensor met de geschatte all-in gasprijs voor morgen 06:00). Het blok toont dan "Gasprijs nu" en de prijs vanaf 06:00 met het verschil in centen (groen = goedkoper, rood = duurder).
- Staat de definitieve prijs al in het attribuut `prices` van `gas_price`, dan wordt die getoond in plaats van de schatting.
- Tussen middernacht en 06:00 blijft de eerstvolgende gasprijs zichtbaar als "Vandaag vanaf 06:00".
- Ook te kiezen in de visuele editor onder Gas. Zonder deze optie blijft het gasblok zoals het was.
- Voorspellingen worden aan de eerstvolgende gasdag gekoppeld (via `valid_from` of `last_updated`); oude of ongeldige prijsgegevens worden niet als nieuwe prijs getoond. De gasdaggrenzen gebruiken de HA-tijdzone, ook rond zomer- en wintertijd.

## 0.4.1 (alpha)
- Gasblok: de prijs bij "vandaag" in de grafiek is weer het tarief van de gasprijs-sensor, net als bij de andere dagen. Sinds 0.4.0 was het gaskosten ÷ m³ van vandaag, en dat geeft bij weinig verbruik een scheve prijs (bv. € 1,59 bij een tarief van € 1,557).
- "€ … vandaag" en het weektotaal gebruiken voor vandaag de echte gaskosten uit de Energie-tab, als die er zijn.

## 0.4.0 (alpha)
- **Dagtotalen en kosten zoals de Energie-tab.** Het blok "Stroom & gas" en de gas- en waterblokken halen verbruik en kosten van vandaag nu rechtstreeks uit de statistieken van je Energie-instellingen (`recorder/statistic_during_period`), van 00:00 tot het laatste hele uur. Daardoor lopen ze gelijk met de Energie-tab. Gaskosten zijn niet meer indicatief maar echt (tegen de uurprijs). In de kop staat tot hoe laat.
- Werkt met het nieuwe en het oude formaat van de netbron; kostensensoren via `stat_cost`/`stat_compensation` of de door HA aangemaakte sensoren (`energy/info`).
- De losse dag-sensoren zijn terugval; met `today_from_sensors: true` (of het vinkje in de editor) worden ze altijd gebruikt.

## 0.3.3 (alpha)
- Verwarmingsadvies: periodes zijn nu **nu**, **komende 4 uur**, **komende 12 uur** en **komende 24 uur**. Zijn de prijzen nog niet 24 uur vooruit bekend (meestal vóór 13:00), dan wordt het laatste blok **rest van vandaag**. Marges voor *zeker*: 10%, 15%, 20% en 30%.

## 0.3.2 (alpha)
- Verwarmingsadvies: het zekerheidslabel staat in elk blok op een eigen regel, zodat de labels altijd gelijk lopen.
- Het label zegt nu hoe zeker het **advies** is, niet alleen hoe ver vooruit: blijft het advies gelijk als de COP 10% (nu), 15% (2 uur), 20% (4 uur) of 30% (rest van de dag) hoger of lager uitvalt, dan staat er *zeker*. Bij een klein verschil wordt het *vrij zeker*, *minder zeker* of *onzeker*; *Wisselen* is altijd *minder zeker*.

## 0.3.1 (alpha)
- Verwarmingsadvies: de vier blokken in de popup lopen nu gelijk (advies, balkjes en details op dezelfde hoogte), ook als een tijd- of zekerheidsregel afbreekt of de verdeling bij *Wisselen* ontbreekt.
- Prijsbronnen zonder eindtijd per prijs werken nu ook; icoon bedienbaar met het toetsenbord; advies ververst ook bij een nieuwe weertemperatuur.

## 0.3.0 (alpha)
- **Verwarmingsadvies** (`heat_advice: true`): icoon in de kop dat laat zien of verwarmen met gas of met de warmtepomp/airco nu goedkoper is, met het verschil per kWh warmte en wanneer dat omslaat. Tik erop voor een popup met nu, komende 2 uur, komende 4 uur en rest van vandaag (of vannacht), met hoe zeker elke periode is en *Wisselen* als het binnen een periode omslaat.
  - Gas: gasprijs (per uur als de sensor `prices` heeft) ÷ (kWh/m³ × ketelrendement). Warmtepomp: stroomprijs per kwartier ÷ COP, geschat uit buitentemperatuur nu en de uurverwachting van het weer.
  - Instelbaar: `heat_pump_name`, `cop_at_5`, `cop_slope`, `cop_min`, `cop_max`, `gas_efficiency`, `gas_kwh_per_m3`; aan/uit en de belangrijkste waarden ook in de visuele editor.

## 0.2.4 (alpha)
- Nieuwe blueprint **Hoog stroomverbruik** (`blueprints/automation/flowatt/stroomverbruik.yaml`): melding als het vermogen (netafname of huisverbruik, W of kW) langer dan een ingestelde tijd boven een drempel blijft. Voorbij pas als het een instelbaar aantal minuten onder de drempel blijft. Met herinnering, bericht als het voorbij is, stilteperiode, pauze-entiteiten, extra acties, Alert Redux en statustekst, en opnieuw controleren na stilteperiode, herstart, herladen of einde pauze.
  - Een melding die openstond toen de automatisering werd herladen of HA herstartte, wordt alsnog afgerond (alert beëindigd, statustekst terug) als het verbruik normaal is. Geen melding als tijdens het wachten een pauze begint, geen herinneringen tijdens een pauze, en korte dips onder de drempel schuiven de herinnering niet meer op.
- Blueprint **Waterlek**: de controle "watermeter stil" begint opnieuw na een pauze, een andere melding, een herstart of herladen (met de volle ingestelde duur), zodat een meter die stil blijft niet meer ongemerkt blijft.

## 0.2.3 (alpha)
- Blueprint **Waterlek**: nieuwe storingscontrole **watermeter stil**. Is er een ingesteld aantal uren iemand thuis terwijl de meter niets meet (of onbereikbaar is), dan volgt een melding dat de meter mogelijk kapot of uit is, en een bericht als hij weer meet. Eigen titel en eigen (optioneel) Alert Redux-alert; geen lek-statustekst en geen extra acties.

## 0.2.2 (alpha)
- Blueprint **Waterlek** robuuster:
  - Na de stilteperiode, na een herstart of herladen en als een pauze eindigt, wordt opnieuw gecontroleerd. Een lek dat in die tijd begon (of al bezig was) wordt alsnog gemeld; bij continu doorstromen na de ingestelde duur.
  - Alert, statustekst en extra acties (bv. kraan dicht) komen vóór de melding, en een mislukte melding stopt de rest niet meer.
  - Vereist nu Home Assistant 2025.4 of nieuwer.

## 0.2.1 (alpha)
- Blueprint **Waterlek** (`blueprints/automation/flowatt/waterlek.yaml`): melding bij continu doorstromen, urenlang geen nulmoment of een bestaande lek-sensor, met kiesbare notify-dienst, herinnering zolang het lek doorgaat, bericht als het voorbij is, stilteperiode, pauze-entiteiten en extra acties. Optioneel naar een Alert Redux-alert en/of een statustekst-helper (voor AlertTicker).

## 0.2.0 (alpha)
- Visuele editor: entiteiten kiezen met zoekvelden, per blok in een uitklaplijst (alleen blokken die aan staan), met teller hoeveel er ingevuld zijn. Valt terug op tekstvelden met suggesties als de kiezer van HA niet beschikbaar is.

## 0.1.0 (alpha)
- Eerste versie onder de naam **Flowatt** (voorheen EnergieRegie 0.10.0). Kaarttype `custom:flowatt-card`, losse kaarten `custom:flowatt-<blok>-card`.

# Voorgeschiedenis (als EnergieRegie)
## 0.10.0 (alpha)
- Kleurthema's: vaste sets `regie` (standaard), `nacht`, `grafiet`, `licht` en `ha` (volgt het Home Assistant-thema).
- Automatisch wisselen: `theme: auto` (licht/donker van HA) of `theme: zon` (dag/nacht via `sun.sun`), met `theme_day` en `theme_night`.
- `theme` mag ook een entiteit zijn (input_select met setnaam, of input_boolean: aan = nacht), handig voor automatiseringen.
- `colors` om losse kleuren te overschrijven, voor alle sets of per set.
- Alle kleuren in kaart, grafieken en popups komen nu uit één set variabelen; keuze ook in de visuele editor.
- Volledige evcc-koppeling: met alleen `car_vehicle` (evcc-voertuigkeuze) vult de kaart merk, model, accu, actieradius, laadvermogen, laden/aangesloten, laadplan, sessie en laadmodus zelf in uit de evcc-integratie (marq24/ha-evcc). Eigen instellingen gaan voor.
- Melding met link naar de evcc-integratie als het gekozen voertuig niet bestaat.
- Automatische autofoto op merk/model (imagin.studio), met `car_color`; `car_image: none` of `auto`.
- Zonder foto een auto-icoon in plaats van een lege plek.
- Visuele editor: velden voor evcc-voertuig, merk, model, kleur en foto.
- Autonaam wordt nu veilig weergegeven (geen HTML uit de config).

## 0.9.0 (alpha, eerste openbare versie)
- Geen persoonlijke standaard-entiteiten meer; alles moet in de kaartconfig.
- Nieuwe opties `battery_name` en `irradiance_source`.
- `weather` mag leeg blijven: de eerste `weather.*`-entiteit wordt gebruikt.
- Voetregel toont "EMS:" in plaats van een merknaam.
- Lege entiteiten worden uit history-/statistiekopvragingen gefilterd.

## 0.8.0
- Blokken aan/uit en verschuifbaar (`sections`), visuele editor met vinkjes en ▲▼.
- Elk blok ook als losse kaart (`flowatt-<blok>-card`).
- Zonder gas verdwijnen de gastegels uit "Vandaag".

## 0.7.0
- Waterblok (7/30 dagen, live doorstroming).
- Popup **Huis** (stroomverbruik per apparaat uit de Energie-instellingen) en popup **Thuisaccu** (meters, energiestatistieken, afgelopen 24 uur, gezondheid).

## 0.6.0
- Stroomverbruik per apparaat, hiërarchie uit de Energie-instellingen.

## 0.5.x
- Tik/hover in de prijsgrafiek toont de prijs per kwartier.

## 0.4.x
- Zon- en prijsblok gelijk uitgelijnd met kerncijfertegels.

## 0.3.x
- Gasblok met prijs- of temperatuurlijn en graaddagen.

## 0.2.0
- Prijzen per hele dag met nu-markering, zonneprognose met werkelijke opbrengst.

## 0.1.0
- Eerste versie.
