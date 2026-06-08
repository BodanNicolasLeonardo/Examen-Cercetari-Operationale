// Calcul pret (manual, fara formule) si verificare disponibilitate.
const { query } = require('../config/db');

function toDate(s) {
  return new Date(s + 'T12:00:00');
}

function isWeekend(dateStr) {
  const d = toDate(dateStr).getDay(); // 0=duminica, 6=sambata
  return d === 0 || d === 6;
}

// Lista de zile (YYYY-MM-DD) intre start si end, inclusiv.
function datesInRange(startStr, endStr) {
  const out = [];
  const start = toDate(startStr);
  const end = toDate(endStr);
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function numDays(startStr, endStr) {
  return datesInRange(startStr, endStr).length;
}

/**
 * Calculeaza pretul total pentru un interval, pe baza preturilor setate manual de proprietar.
 * Prioritate pret/zi: regula de sezon > pret weekend > pret de baza.
 * Daca exista o regula de durata aplicabila (min_days <= nr zile) si e mai avantajoasa,
 * se foloseste tariful fix/zi din acea regula.
 * @returns {{ total:number, days:number, perDay:Array, appliedDuration:Object|null }}
 */
function computePrice(location, rules, startStr, endStr) {
  const days = datesInRange(startStr, endStr);
  const seasonRules = (rules || []).filter((r) => r.rule_type === 'season');
  const durationRules = (rules || []).filter((r) => r.rule_type === 'duration');

  const perDay = days.map((day) => {
    const season = seasonRules.find((r) => day >= r.start_date && day <= r.end_date);
    let price;
    let label;
    if (season) {
      price = Number(season.price);
      label = season.label || 'Sezon';
    } else if (isWeekend(day)) {
      price = Number(location.weekend_price);
      label = 'Weekend';
    } else {
      price = Number(location.base_price);
      label = 'Standard';
    }
    return { day, price, label };
  });

  let total = perDay.reduce((s, d) => s + d.price, 0);

  // regula de durata: alege tariful/zi cel mai avantajos pt nr de zile curent
  let appliedDuration = null;
  const applicable = durationRules
    .filter((r) => days.length >= (r.min_days || 0))
    .sort((a, b) => Number(a.price) - Number(b.price));
  if (applicable.length) {
    const candidate = applicable[0];
    const durationTotal = Number(candidate.price) * days.length;
    if (durationTotal < total) {
      total = durationTotal;
      appliedDuration = candidate;
    }
  }

  return { total: Math.round(total * 100) / 100, days: days.length, perDay, appliedDuration };
}

/**
 * Returneaza setul de zile indisponibile pentru o locatie (blocate manual sau rezervate).
 * Rezervarile pending/confirmed/completed ocupa zilele.
 * @returns {Promise<Set<string>>}
 */
async function getUnavailableDates(locationId) {
  const blocked = await query('SELECT date FROM blocked_dates WHERE location_id = ?', [locationId]);
  const reservations = await query(
    `SELECT start_date, end_date FROM reservations
     WHERE location_id = ? AND status IN ('pending','confirmed','completed')`,
    [locationId]
  );
  const set = new Set(blocked.map((b) => b.date));
  for (const r of reservations) {
    for (const d of datesInRange(r.start_date, r.end_date)) set.add(d);
  }
  return set;
}

/**
 * Verifica daca intervalul cerut este disponibil.
 * @returns {Promise<{available:boolean, conflicts:string[]}>}
 */
async function checkAvailability(locationId, startStr, endStr) {
  const unavailable = await getUnavailableDates(locationId);
  const conflicts = datesInRange(startStr, endStr).filter((d) => unavailable.has(d));
  return { available: conflicts.length === 0, conflicts };
}

module.exports = {
  isWeekend,
  datesInRange,
  numDays,
  computePrice,
  getUnavailableDates,
  checkAvailability,
};
