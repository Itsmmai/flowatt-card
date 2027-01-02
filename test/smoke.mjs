// Rooktest: laadt de kaart in een nagebootste browser met nep-HA en controleert
// dat alles zonder fouten rendert (lege config, voorbeeldconfig, alle losse kaarten).
// Gebruik: npm install && npm test
import { parseHTML } from "linkedom";
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const { window, document, customElements, HTMLElement } = parseHTML("<html><body></body></html>");
Object.assign(globalThis, { window, document, customElements, HTMLElement, Event: window.Event, CustomEvent: window.CustomEvent,
  requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout });
window.customCards = [];

const errs = [];
process.on("uncaughtException", (e) => errs.push(e.message));
process.on("unhandledRejection", (e) => errs.push(String(e)));
await import(pathToFileURL(path.join(here, "../dist/flowatt-card.js")).href);

const example = JSON.parse(fs.readFileSync(path.join(here, "example-config.json"), "utf8"));
const states = {};
for (const v of Object.values(example)) if (typeof v === "string" && /^[a-z_]+\.[a-z0-9_]+$/.test(v))
  states[v] = { state: v.startsWith("weather.") ? "sunny" : "1.5", attributes: { temperature: 5 } };
const hass = { states, connection: { subscribeMessage: async () => () => {} },
  callWS: async () => ({}), callApi: async () => [], locale: { language: "nl" }, language: "nl" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

states["select.evcc_lp_vehicle_name"] = { state: "db:1", attributes: { vehicle: { name: "Ford Kuga" } } };
states["sensor.evcc_lp_vehicle_soc"] = { state: "64", attributes: {} };
states["binary_sensor.evcc_lp_charging"] = { state: "on", attributes: {} };
const auto = { car_vehicle: "select.evcc_lp_vehicle_name", car_color: "blue" };
let fail = 0;
for (const [name, cfg] of [["leeg", {}], ["voorbeeld", example], ["auto-evcc", auto], ["evcc-ontbreekt", { car_vehicle: "select.evcc_x_vehicle_name" }]]) {
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig(cfg); el.hass = hass; await wait(200); el.hass = { ...hass }; await wait(200);
    if (!el.shadowRoot?.querySelector(".wrap")) throw new Error("geen .wrap gerenderd");
    if (name === "evcc-ontbreekt" && el.shadowRoot.querySelector("#evccnote")?.hidden) throw new Error("geen evcc-melding");
    if (name === "auto-evcc") {
      const m = el.shadowRoot.querySelector("#cmake")?.textContent, src = el.shadowRoot.querySelector("#carimg")?.getAttribute("src") || "";
      if (el.shadowRoot.querySelector("#csoc")?.textContent !== "64%") throw new Error("evcc-soc niet overgenomen");
      if (!el.shadowRoot.querySelector("#evccnote")?.hidden) throw new Error("evcc-melding zichtbaar");
      if (m !== "Ford" || !src.includes("modelFamily=kuga") || !src.includes("paintDescription=blue")) throw new Error(`auto: ${m} ${src}`);
    }
    console.log(`ok   ${name}`);
  } catch (e) { fail++; console.log(`FOUT ${name}: ${e.message}`); }
}
// kleurthema's: vaste sets, dag/nacht via zon, entiteit en eigen kleuren
const sunHass = (st) => ({ ...hass, states: { ...states, "sun.sun": { state: st, attributes: {} }, "input_select.thema": { state: "grafiet", attributes: {} } } });
for (const [cfg, h, want] of [
  [{ theme: "licht" }, hass, "licht"], [{ theme: "onzin" }, hass, "regie"],
  [{ theme: "zon" }, sunHass("below_horizon"), "nacht"], [{ theme: "zon", theme_day: "ha" }, sunHass("above_horizon"), "ha"],
  [{ theme: "auto" }, { ...hass, themes: { darkMode: true } }, "nacht"], [{ theme: "input_select.thema" }, sunHass("x"), "grafiet"],
  [{ theme: "licht", colors: { green: "#00c853", licht: { bg1: "#fff" }, bad: "x;y" } }, hass, "licht"],
]) {
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig(cfg); el.hass = h; await wait(50);
    const got = el.getAttribute("data-theme");
    if (got !== want) throw new Error(`thema ${got}, verwacht ${want}`);
    if (cfg.colors && (el.style.getPropertyValue("--green") !== "#00c853" || el.style.getPropertyValue("--bg1") !== "#fff" || el.style.getPropertyValue("--bad")))
      throw new Error("eigen kleuren niet goed toegepast");
    console.log(`ok   thema ${JSON.stringify(cfg.theme)} → ${got}`);
  } catch (e) { fail++; console.log(`FOUT thema ${JSON.stringify(cfg)}: ${e.message}`); }
}
const ed = document.createElement("flowatt-card-editor"); document.body.appendChild(ed);
try { ed.setConfig({ theme: "zon" }); if (!ed.querySelector('select[data-opt="theme_night"]')) throw new Error("geen dag/nacht-keuze");
  console.log("ok   editor"); } catch (e) { fail++; console.log(`FOUT editor: ${e.message}`); }
for (const k of ["header", "flow", "car", "solar", "prices", "usage", "water", "gas"]) {
  const el = document.createElement(`flowatt-${k}-card`); document.body.appendChild(el);
  try { el.setConfig({}); el.hass = hass; await wait(50); console.log(`ok   ${k}-card`); }
  catch (e) { fail++; console.log(`FOUT ${k}-card: ${e.message}`); }
}
{ const ed = document.createElement("flowatt-card-editor"); document.body.appendChild(ed);
  try { ed.setConfig({ car_name: "<x>" }); ed.hass = hass;
    if (!ed.querySelector('input[data-f="car_model"]')) throw new Error("geen autovelden");
    console.log("ok   editor"); } catch (e) { fail++; console.log(`FOUT editor: ${e.message}`); } }
// entiteitkiezers: alleen voor blokken die aan staan, wijziging komt in de config
{ const ed = document.createElement("flowatt-card-editor"); document.body.appendChild(ed);
  try { let got = null; ed.addEventListener("config-changed", (e) => { got = e.detail.config; });
    ed.setConfig({ sections: ["flow", "prices"], pv_power: "sensor.oud" }); ed.hass = hass;
    const inp = ed.querySelector('[data-ent="pv_power"] input');
    if (!inp || inp.value !== "sensor.oud") throw new Error("geen veld voor pv_power");
    if (ed.querySelector('[data-ent="water_flow"]')) throw new Error("waterveld zichtbaar terwijl blok uit staat");
    if (!ed.querySelector('[data-ent="price"] datalist option')) throw new Error("geen suggesties");
    inp.value = "sensor.nieuw"; inp.dispatchEvent(new Event("change"));
    if (got?.pv_power !== "sensor.nieuw") throw new Error("wijziging niet doorgegeven");
    console.log("ok   editor entiteiten"); } catch (e) { fail++; console.log(`FOUT editor entiteiten: ${e.message}`); } }
// verwarmingsadvies: goedkope stroom bij 5 °C → airco; dure stroom → gas
for (const [eur, want, allSure] of [[0.30, "hp", true], [0.90, "gas", true], [0.62, "gas", false]]) {
  const t0 = Date.now() - 60000, slots = [...Array(24)].map((_, i) => ({ from: new Date(t0 + i * 900000).toISOString(), till: new Date(t0 + (i + 1) * 900000).toISOString(), price: eur }));
  const h = { ...hass, states: { ...states, "sensor.ep": { state: String(eur), attributes: { prices: slots } }, "sensor.gp": { state: "1.7", attributes: {} }, "sensor.tb": { state: "5", attributes: {} } } };
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ heat_advice: true, price: "sensor.ep", gas_price: "sensor.gp", outside_temp: "sensor.tb" }); el.hass = h; await wait(50); el.hass = { ...h }; await wait(50);
    const chip = el.shadowRoot.querySelector("#heatchip");
    if (!chip || chip.hidden) throw new Error("geen verwarmingsicoon");
    if (!chip.classList.contains(want)) throw new Error(`advies ${chip.className}, verwacht ${want}`);
    el._openPop("heat"); await wait(20);
    if (el.shadowRoot.querySelectorAll(".hcard").length !== 4) throw new Error("popup mist periodes");
    const sure = el.shadowRoot.querySelectorAll(".sure.s0").length;
    if (allSure ? sure !== 4 : sure === 4) throw new Error(`zekerheid: ${sure}x zeker bij ${eur}`);
    console.log(`ok   verwarmingsadvies ${eur} → ${want}`);
  } catch (e) { fail++; console.log(`FOUT verwarmingsadvies ${eur}: ${e.message}`); }
}
// hele klok vastzetten (Date.now én new Date() zonder argumenten), daarna herstellen
const RealDate = Date;
const freezeAt = (time) => {
  const fixed = new RealDate(time).getTime();
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
  return () => { globalThis.Date = RealDate; };
};
const freezeClock = (h, m) => {
  const d = new RealDate(); d.setHours(h, m, 0, 0);
  return freezeAt(d);
};

// dagtotalen uit de Energie-statistieken (zoals de Energie-tab), nieuw en oud netbron-formaat
for (const [naam, grid] of [
  ["nieuw formaat", { type: "grid", stat_energy_from: "sensor.imp", stat_energy_to: "sensor.exp", entity_energy_price: "sensor.p" }],
  ["oud formaat", { type: "grid", flow_from: [{ stat_energy_from: "sensor.imp", stat_cost: "sensor.imp_cost" }], flow_to: [{ stat_energy_to: "sensor.exp", stat_compensation: "sensor.exp_compensation" }] }],
]) {
  const stats = { "sensor.imp": 15.178, "sensor.exp": 0.865, "sensor.imp_cost": 4.9617, "sensor.exp_compensation": 0.2198, "sensor.gas": 1.5188, "sensor.gas_cost": 2.6577, "sensor.water": 0.169, "sensor.water_cost": 0.3476 };
  const prefs = { energy_sources: [grid,
    { type: "gas", stat_energy_from: "sensor.gas", entity_energy_price: "sensor.gp" },
    { type: "water", stat_energy_from: "sensor.water", entity_energy_price: "sensor.wp" }] };
  const info = { cost_sensors: { "sensor.imp": "sensor.imp_cost", "sensor.exp": "sensor.exp_compensation", "sensor.gas": "sensor.gas_cost", "sensor.water": "sensor.water_cost" } };
  const h = { ...hass, callWS: async (m) => m.type === "energy/get_prefs" ? prefs : m.type === "energy/info" ? info
    : m.type === "recorder/statistic_during_period" ? { change: stats[m.statistic_id] } : {} };
  // klok vast op 14:30 vandaag: tussen 00:00 en 01:00 is er nog geen heel uur en zijn de totalen terecht 0
  const restore = freezeClock(14, 30);
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ sections: ["usage", "water", "gas"], power_balance_today: "sensor.oud", gas_today: "sensor.oud" }); el.hass = h; await wait(100); el.hass = { ...h }; await wait(100);
    const t = (id) => el.shadowRoot.querySelector(id)?.textContent;
    if (t("#ucost") !== "€ 4,74") throw new Error(`saldo ${t("#ucost")}`);
    if (t("#unet") !== "14,31 kWh") throw new Error(`netto ${t("#unet")}`);
    if (t("#ugascost") !== "€ 2,66" || t("#ugaslbl") !== "Gaskosten") throw new Error(`gas ${t("#ugaslbl")} ${t("#ugascost")}`);
    if (t("#ugas") !== "1,52 m³") throw new Error(`gas m3 ${t("#ugas")}`);
    console.log(`ok   dagtotalen uit statistieken (${naam})`);
  } catch (e) { fail++; console.log(`FOUT dagtotalen ${naam}: ${e.message}`); }
  finally { restore(); }
}

// gasprijs vandaag in de grafiek = tarief van de prijssensor, niet kosten ÷ m³ (scheef bij weinig verbruik)
{ const restore = freezeClock(10, 30);
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const y = d0.getTime() - 86400000;
  const prefs = { energy_sources: [{ type: "gas", stat_energy_from: "sensor.gas", stat_cost: "sensor.gas_cost" }] };
  const stats = { "sensor.gas": 0.04, "sensor.gas_cost": 0.0636 };
  const h = { ...hass, states: { ...states, "sensor.gp": { state: "1.55694", attributes: {} } },
    callWS: async (m) => m.type === "energy/get_prefs" ? prefs
      : m.type === "recorder/statistic_during_period" ? { change: stats[m.statistic_id] }
      : m.type === "recorder/statistics_during_period" ? { "sensor.gstat": [{ start: y, change: 0.9 }], "sensor.gp": [{ start: y, state: 1.55694 }] } : {} };
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ sections: ["gas"], gas_stat: "sensor.gstat", gas_price: "sensor.gp" }); el.hass = h; await wait(100); el.hass = { ...h }; await wait(100);
    const pl = [...el.shadowRoot.querySelectorAll("#gaschart .pl")].map((x) => x.textContent);
    if (pl[pl.length - 1] !== "€ 1,56") throw new Error(`prijs vandaag ${pl.join(" | ")}`);
    const sub = el.shadowRoot.querySelector("#gasnowsub")?.textContent || "";
    if (!sub.includes("€ 0,06 vandaag")) throw new Error(`kosten vandaag: ${sub}`);
    console.log("ok   gasprijs vandaag uit prijssensor");
  } catch (e) { fail++; console.log(`FOUT gasprijs vandaag: ${e.message}`); }
  finally { restore(); } }
{ // tussen 00:00 en 01:00: nog geen heel uur, dus 0 zonder statistieken op te vragen
  const restore = freezeClock(0, 20);
  let asked = 0;
  const prefs = { energy_sources: [{ type: "grid", stat_energy_from: "sensor.imp", stat_cost: "sensor.imp_cost" }] };
  const h = { ...hass, callWS: async (m) => m.type === "energy/get_prefs" ? prefs : m.type === "recorder/statistic_during_period" ? (asked++, { change: 9 }) : {} };
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ sections: ["usage"] }); el.hass = h; await wait(100); el.hass = { ...h }; await wait(100);
    const t = (id) => el.shadowRoot.querySelector(id)?.textContent;
    if (asked) throw new Error("statistieken opgevraagd voor het eerste hele uur");
    if (t("#ucost") !== "€ 0,00") throw new Error(`saldo ${t("#ucost")}`);
    console.log("ok   dagtotalen vóór 01:00");
  } catch (e) { fail++; console.log(`FOUT dagtotalen vóór 01:00: ${e.message}`); }
  finally { restore(); }
}
{ // met today_from_sensors: de losse sensoren
  const h = { ...hass, states: { ...states, "sensor.saldo": { state: "3.21", attributes: {} } } };
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ sections: ["usage"], today_from_sensors: true, power_balance_today: "sensor.saldo" }); el.hass = h; await wait(60);
    if (el.shadowRoot.querySelector("#ucost").textContent !== "€ 3,21") throw new Error(el.shadowRoot.querySelector("#ucost").textContent);
    console.log("ok   dagtotalen uit losse sensoren"); } catch (e) { fail++; console.log(`FOUT dagtotalen sensoren: ${e.message}`); } }
// prijsbron zonder 'till' (alleen starttijden)
{ const t0 = Date.now() - 60000, slots = [...Array(8)].map((_, i) => ({ start: new Date(t0 + i * 3600000).toISOString(), value: 0.25 }));
  const h = { ...hass, states: { ...states, "sensor.ep2": { state: "0.25", attributes: { prices: slots } }, "sensor.gp": { state: "1.7", attributes: {} } } };
  const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ heat_advice: true, price: "sensor.ep2", gas_price: "sensor.gp" }); el.hass = h; await wait(50); el.hass = { ...h }; await wait(50);
    const chip = el.shadowRoot.querySelector("#heatchip");
    if (!chip || chip.hidden || !chip.classList.contains("hp")) throw new Error(`advies ${chip?.className}`);
    if (chip.getAttribute("tabindex") !== "0") throw new Error("icoon niet bereikbaar met toetsenbord");
    console.log("ok   verwarmingsadvies zonder till"); } catch (e) { fail++; console.log(`FOUT verwarmingsadvies zonder till: ${e.message}`); } }
{ const el = document.createElement("flowatt-card"); document.body.appendChild(el);
  try { el.setConfig({ heat_advice: true }); el.hass = hass; await wait(50);
    if (!el.shadowRoot.querySelector("#heatchip")?.hidden) throw new Error("icoon zichtbaar zonder prijzen");
    console.log("ok   verwarmingsadvies zonder prijzen"); } catch (e) { fail++; console.log(`FOUT verwarmingsadvies leeg: ${e.message}`); } }
{ const ed = document.createElement("flowatt-card-editor"); document.body.appendChild(ed);
  try { let got = null; ed.addEventListener("config-changed", (e) => { got = e.detail.config; });
    ed.setConfig({ heat_advice: true }); ed.hass = hass;
    const inp = ed.querySelector('input[data-f="cop_at_5"]'); if (!inp) throw new Error("geen COP-veld");
    inp.value = "3,4"; inp.dispatchEvent(new Event("change"));
    if (got?.cop_at_5 !== 3.4) throw new Error(`COP niet als getal opgeslagen: ${got?.cop_at_5}`);
    console.log("ok   editor verwarmingsadvies"); } catch (e) { fail++; console.log(`FOUT editor verwarmingsadvies: ${e.message}`); } }
// Gasprijs morgen: zonder optie geen blok, bij schatting en bij definitieve
// dagprijs correct label/verschil, oude gasdag telt niet als morgen.
{
  const restore = freezeClock(14, 30);
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate()+1); tomorrow.setHours(6,0,0,0);
  const old = new Date(tomorrow); old.setDate(old.getDate()-1);
  const slot = (from, price) => ({from:from.toISOString(), till:new Date(+from+3600000).toISOString(), price});
  for (const [label, forecast, slots, expected, cls, enabled] of [
    ["uit", "1.4", [], "", "", false],
    ["wacht", "unavailable", [slot(old, 1.6)], "Nog niet bekend", "", true],
    ["schatting", "1.4", [slot(old, 1.6)], "Geschat", "cheaper", true],
    ["definitief", "1.4", [slot(tomorrow, 1.7)], "Definitief", "dearer", true],
    ["definitief zonder schatting", "unavailable", [slot(tomorrow, 1.5)], "Definitief", "", true],
  ]) {
    const h = {...hass, states:{...states, "sensor.gp":{state:"1.5",attributes:{prices:slots}}, "sensor.pred":{state:forecast,attributes:{},last_updated:new Date().toISOString()}}};
    const el = document.createElement("flowatt-gas-card"); document.body.appendChild(el);
    try {
      el.setConfig({gas_price:"sensor.gp", ...(enabled ? {gas_price_tomorrow:"sensor.pred"} : {})}); el.hass=h; await wait(60);
      const box = el.shadowRoot.querySelector("#gasnext");
      if (!!box !== enabled) throw new Error("blok zichtbaar/onzichtbaar onjuist");
      if (enabled) {
        const source = box.title;
        const val = el.shadowRoot.querySelector("#gaspricenext");
        if (!source.startsWith(expected)) throw new Error("bron " + source);
        if (cls && (!val.classList.contains(cls) || !el.shadowRoot.querySelector("#gaspricediff").classList.contains(cls))) throw new Error("kleur ontbreekt");
        if (label === "schatting" && (el.shadowRoot.querySelector("#gaspricediff").textContent !== "−10 ct" || !el.shadowRoot.querySelector("#gasnextlabel").textContent.endsWith("geschat"))) throw new Error("inline verschil of schatlabel ontbreekt");
        if (label === "definitief" && !val.textContent.includes("1,700")) throw new Error("definitieve prijs niet gebruikt: " + val.textContent);
        if (label === "wacht" && val.textContent !== "–") throw new Error("verouderde prijs getoond");
      }
      console.log("ok   gasprijs morgen " + label);
    } catch (e) { fail++; console.log("FOUT gasprijs morgen " + label + ": " + e.message); }
  }
  restore();
}
{
  const restore = freezeClock(1, 0);
  const next = new Date(); next.setHours(6,0,0,0);
  const h = {...hass, states:{...states,
    "sensor.gp":{state:"1.578",attributes:{prices:[{from:next.toISOString(), till:new Date(+next+3600000).toISOString(), price:1.557}]}},
    "sensor.pred":{state:"1.55698",attributes:{}}
  }};
  const el = document.createElement("flowatt-gas-card"); document.body.appendChild(el);
  try {
    el.setConfig({gas_price:"sensor.gp",gas_price_tomorrow:"sensor.pred"}); el.hass=h; await wait(60);
    const t = (id) => el.shadowRoot.querySelector(id)?.textContent;
    if (t("#gasnextlabel") !== "Vandaag vanaf 06:00" || el.shadowRoot.querySelector("#gasnext").title !== "Definitief" || !t("#gaspricenext").includes("1,557") || t("#gaspricediff") !== "−2 ct")
      throw new Error("verkeerde gasdag na middernacht");
    console.log("ok   gasprijs na middernacht");
  } catch(e) { fail++; console.log("FOUT gasprijs na middernacht: " + e.message); }
  finally { restore(); }
}

// Datum, tijdzone en prijsvalidatie: test vast op kalenderdata, onafhankelijk van de testmachine.
{
  const tz = { time_zone: "Europe/Amsterdam" };
  const slot = (from, price, till = new RealDate(+new RealDate(from) + 3600000).toISOString()) => ({ from, till, price });
  const forecast = (state, attributes = {}, last_updated) => ({ state, attributes, last_updated });
  const start = "2027-01-03T06:00:00+01:00", before = "2027-01-03T05:59:59+01:00", after = "2027-01-03T06:00:00+01:00";
  const previous = "2027-01-02T13:00:00+01:00", afternoon = "2027-01-02T14:00:00+01:00";
  const cases = [
    ["expliciete dag", afternoon, forecast("1.40", {valid_from:"2027-01-03"}), [], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["expliciet tijdstip", afternoon, forecast("1.4", {valid_from:start}), [], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["oude expliciete datum", afternoon, forecast("1.4", {valid_from:"2027-01-02"}, afternoon), [], "Nog niet bekend", "Morgen vanaf 06:00 · nog niet bekend", "–", ""],
    ["legacy zonder tijdstempel", afternoon, forecast("1.4"), [], "Nog niet bekend", "Morgen vanaf 06:00 · nog niet bekend", "–", ""],
    ["legacy vlak voor middernacht", "2027-01-02T23:59:59+01:00", forecast("1.4", {}, previous), [], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["legacy na middernacht", "2027-01-03T00:00:00+01:00", forecast("1.4", {}, previous), [], "Geschat", "Vandaag vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["legacy 05:59:59", before, forecast("1.4", {}, previous), [], "Geschat", "Vandaag vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["legacy 06:00 stale", after, forecast("1.4", {}, previous), [], "Nog niet bekend", "Morgen vanaf 06:00 · nog niet bekend", "–", ""],
    ["expliciet 06:00 stale", after, forecast("1.4", {valid_from:start}, after), [], "Nog niet bekend", "Morgen vanaf 06:00 · nog niet bekend", "–", ""],
    ["nieuwe gasdag 06:00", after, forecast("1.4", {valid_from:"2027-01-04"}), [], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["definitief vóór 06:00", before, forecast("1.4", {valid_from:"2027-01-03"}), [slot(start, 1.7)], "Definitief", "Vandaag vanaf 06:00", "€ 1,700/m³", "+20 ct"],
    ["definitief na 06:00", after, forecast("1.4", {valid_from:"2027-01-04"}), [slot(start, 1.7), slot("2027-01-04T06:00:00+01:00", 1.6)], "Definitief", "Morgen vanaf 06:00", "€ 1,600/m³", "+10 ct"],
    ["slot ongeldige prijzen", afternoon, forecast("1.4", {valid_from:"2027-01-03"}), [slot(start, false), slot(start, []), slot(start, " "), slot(start, "1.5abc"), slot(start, {}), slot(start, null)], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["slot ongeldig interval", afternoon, forecast("1.4", {valid_from:"2027-01-03"}), [slot(start, 1.7, start), slot("2027-01-03T06:00:05+01:00", 1.8), slot("2027-01-03T06:00:00", 1.8, "2027-01-03T07:00:00+01:00")], "Geschat", "Morgen vanaf 06:00 · geschat", "€ 1,400/m³", "−10 ct"],
    ["nul is geldige prijs", afternoon, forecast("unavailable"), [slot(start, 0)], "Definitief", "Morgen vanaf 06:00", "€ 0,000/m³", "−150 ct"],
    ["ongeldige schatting", afternoon, forecast("1.4abc", {valid_from:"2027-01-03"}), [], "Nog niet bekend", "Morgen vanaf 06:00 · nog niet bekend", "–", ""],
    ["zomertijd", "2027-03-27T14:00:00+01:00", forecast("1.4", {valid_from:"2027-03-28"}), [slot("2027-03-28T04:00:00Z", 1.7)], "Definitief", "Morgen vanaf 06:00", "€ 1,700/m³", "+20 ct"],
    ["wintertijd", "2027-10-30T14:00:00+02:00", forecast("1.4", {valid_from:"2027-10-31"}), [slot("2027-10-31T05:00:00Z", 1.7)], "Definitief", "Morgen vanaf 06:00", "€ 1,700/m³", "+20 ct"],
  ];
  for (const [name, time, pred, prices, source, label, price, delta] of cases) {
    const restore = freezeAt(time);
    const h = {...hass, config:tz, states:{...states, "sensor.gp":{state:"1.5", attributes:{prices}}, "sensor.pred":pred}};
    const el = document.createElement("flowatt-gas-card"); document.body.appendChild(el);
    try {
      el.setConfig({gas_price:"sensor.gp", gas_price_tomorrow:"sensor.pred"}); el.hass=h; await wait(60);
      const t = (id) => el.shadowRoot.querySelector(id)?.textContent;
      const got = [el.shadowRoot.querySelector("#gasnext").title,t("#gasnextlabel"),t("#gaspricenext"),t("#gaspricediff")];
      const want = [source,label,price,delta];
      if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(JSON.stringify(got) + " verwacht " + JSON.stringify(want));
      console.log("ok   gasdag " + name);
    } catch(e) { fail++; console.log("FOUT gasdag " + name + ": " + e.message); }
    finally { el.remove(); restore(); }
  }
}
await wait(300);
if (errs.length) { fail += errs.length; console.log("async fouten:", errs.slice(0, 5)); }
console.log(fail ? `${fail} fout(en)` : "alles ok");
process.exit(fail ? 1 : 0);
