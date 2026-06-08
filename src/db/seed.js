// Populeaza baza de date cu date demo (idempotent prin re-crearea schemei in init.js).
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');

// ---------- utilitare ----------
function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

// Genereaza o imagine SVG placeholder (gradient + titlu) ca sa fie self-contained.
function writeSvg(filename, title, subtitle, c1, c2) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${c1}"/>
      <stop offset="100%" stop-color="${c2}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="800" fill="url(#g)"/>
  <g fill="#ffffff" font-family="Segoe UI, Arial, sans-serif" text-anchor="middle">
    <text x="600" y="380" font-size="64" font-weight="700">${title}</text>
    <text x="600" y="450" font-size="32" opacity="0.9">${subtitle}</text>
    <text x="600" y="700" font-size="120" opacity="0.25">&#127881;</text>
  </g>
</svg>`;
  fs.writeFileSync(path.join(UPLOADS_DIR, filename), svg, 'utf8');
  return '/uploads/' + filename;
}

// Format DATE (YYYY-MM-DD) plecand de la "azi" + offset zile
function dateOffset(days) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  ensureDir(UPLOADS_DIR);
  const passwordHash = bcrypt.hashSync('parola123', 10);

  // ---------- Utilizatori ----------
  console.log('  - utilizatori...');
  const [superadmin] = [
    await insertUser('superadmin', 'Super Admin', 'admin@rezervari.ro', passwordHash, {
      phone: '0700000000', city: 'Bucuresti', county: 'Bucuresti',
    }),
  ];

  const owner1 = await insertUser('admin', 'Andrei Popescu', 'andrei@eventpro.ro', passwordHash, {
    phone: '0721111111', address: 'Str. Florilor 12', city: 'Bucuresti', county: 'Bucuresti',
  });
  const owner2 = await insertUser('admin', 'Maria Ionescu', 'maria@belvedere.ro', passwordHash, {
    phone: '0722222222', address: 'Str. Cetatii 5', city: 'Brasov', county: 'Brasov',
  });
  const owner3 = await insertUser('admin', 'Vlad Georgescu', 'vlad@clujspaces.ro', passwordHash, {
    phone: '0723333333', address: 'Bd. Eroilor 88', city: 'Cluj-Napoca', county: 'Cluj',
  });

  await insertOwnerProfile(owner1, {
    company_name: 'EventPro SRL', tax_id: 'RO12345678', reg_number: 'J40/1234/2018',
    iban: 'RO49AAAA1B31007593840000', bank_name: 'Banca Transilvania',
    billing_address: 'Str. Florilor 12, Bucuresti',
  });
  await insertOwnerProfile(owner2, {
    company_name: 'Belvedere Events SRL', tax_id: 'RO23456789', reg_number: 'J08/567/2019',
    iban: 'RO12BTRL0000000000000001', bank_name: 'ING Bank',
    billing_address: 'Str. Cetatii 5, Brasov',
  });
  await insertOwnerProfile(owner3, {
    company_name: 'Cluj Spaces SRL', tax_id: 'RO34567890', reg_number: 'J12/890/2020',
    iban: 'RO77RNCB0000000000000002', bank_name: 'BCR',
    billing_address: 'Bd. Eroilor 88, Cluj-Napoca',
  });

  for (const oid of [owner1, owner2, owner3]) {
    await pool.execute('INSERT INTO invoice_counters (owner_id, series, last_number) VALUES (?,?,0)', [oid, 'FCT']);
  }

  const client1 = await insertUser('client', 'Elena Dumitru', 'elena@gmail.com', passwordHash, {
    phone: '0731111111', address: 'Str. Mihai Eminescu 3', city: 'Bucuresti', county: 'Bucuresti',
  });
  const client2 = await insertUser('client', 'Mihai Stan', 'mihai@gmail.com', passwordHash, {
    phone: '0732222222', address: 'Str. Libertatii 19', city: 'Cluj-Napoca', county: 'Cluj',
  });
  const client3 = await insertUser('client', 'Ana Marin', 'ana@gmail.com', passwordHash, {
    phone: '0733333333', address: 'Str. Garii 7', city: 'Brasov', county: 'Brasov',
  });
  const client4 = await insertUser('client', 'George Voicu', 'george@gmail.com', passwordHash, {
    phone: '0734444444', address: 'Str. Unirii 22', city: 'Timisoara', county: 'Timis',
  });

  // ---------- Taguri (deja inserate in schema.sql) ----------
  const tagRows = await q('SELECT id, name FROM tags');
  const tagId = (name) => tagRows.find((t) => t.name === name).id;

  // ---------- Locatii ----------
  console.log('  - locatii...');
  const locations = [
    {
      owner: owner1, name: 'Sala Regala Ballroom',
      description: 'Sala eleganta de evenimente in centrul Bucurestiului, candelabre, ringul de dans si scena pentru muzica live. Ideala pentru nunti si gale.',
      address: 'Calea Victoriei 100', county: 'Bucuresti', city: 'Bucuresti',
      capacity: 300, base_price: 4500, weekend_price: 6000,
      tags: ['Nunti', 'Aniversari', 'Petreceri private'], c1: '#7b2ff7', c2: '#f107a3',
    },
    {
      owner: owner2, name: 'Conac Belvedere',
      description: 'Conac istoric cu gradina si terasa panoramica, perfect pentru nunti in aer liber si botezuri intime.',
      address: 'Dealul Cetatii 1', county: 'Brasov', city: 'Brasov',
      capacity: 150, base_price: 3200, weekend_price: 4200,
      tags: ['Nunti', 'Botez', 'Aniversari'], c1: '#11998e', c2: '#38ef7d',
    },
    {
      owner: owner3, name: 'Loft Industrial Hub',
      description: 'Spatiu industrial modern, tavane inalte, proiectoare si sonorizare profesionala. Excelent pentru conferinte si team building.',
      address: 'Str. Fabricii 25', county: 'Cluj', city: 'Cluj-Napoca',
      capacity: 120, base_price: 2800, weekend_price: 3500,
      tags: ['Conferinte', 'Team building', 'Lansari de produs'], c1: '#283048', c2: '#859398',
    },
    {
      owner: owner1, name: 'Gradina de Vara Lavanda',
      description: 'Gradina spectaculoasa cu camp de lavanda, foisor si zona de lounge. Numai buna pentru petreceri si nunti de vara.',
      address: 'Sos. Mamaia 300', county: 'Constanta', city: 'Constanta',
      capacity: 200, base_price: 3800, weekend_price: 5000,
      tags: ['Nunti', 'Petreceri private', 'Aniversari'], c1: '#ee9ca7', c2: '#ffdde1',
    },
    {
      owner: owner3, name: 'Sala Conferinte Atrium',
      description: 'Sala de conferinte cu lumina naturala, mobilier modular si echipamente AV complete. Potrivita pentru cursuri si workshop-uri.',
      address: 'Bd. Take Ionescu 40', county: 'Timis', city: 'Timisoara',
      capacity: 80, base_price: 1500, weekend_price: 1800,
      tags: ['Conferinte', 'Cursuri / Workshop', 'Lansari de produs'], c1: '#2193b0', c2: '#6dd5ed',
    },
    {
      owner: owner2, name: 'Pensiunea Bucovina Events',
      description: 'Atmosfera traditionala bucovineana, sala calda din lemn si bucatarie proprie. Recomandata pentru botezuri si aniversari.',
      address: 'Str. Stefan cel Mare 14', county: 'Suceava', city: 'Suceava',
      capacity: 100, base_price: 1800, weekend_price: 2400,
      tags: ['Botez', 'Aniversari', 'Petreceri private'], c1: '#c79081', c2: '#dfa579',
    },
  ];

  const locIds = [];
  for (const loc of locations) {
    const slug = loc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const cover = writeSvg(`${slug}-cover.svg`, loc.name, `${loc.city}, ${loc.county}`, loc.c1, loc.c2);
    const [res] = await pool.execute(
      `INSERT INTO locations (owner_id, name, description, address, county, city, country, capacity, base_price, weekend_price, status, cover_image)
       VALUES (?,?,?,?,?,?, 'Romania', ?,?,?, 'active', ?)`,
      [loc.owner, loc.name, loc.description, loc.address, loc.county, loc.city, loc.capacity, loc.base_price, loc.weekend_price, cover]
    );
    const id = res.insertId;
    locIds.push(id);

    // galerie (2 imagini suplimentare)
    for (let i = 1; i <= 2; i++) {
      const g = writeSvg(`${slug}-${i}.svg`, loc.name, `Galerie ${i}`, loc.c2, loc.c1);
      await pool.execute('INSERT INTO location_images (location_id, file_path) VALUES (?,?)', [id, g]);
    }

    // taguri
    for (const t of loc.tags) {
      await pool.execute('INSERT INTO location_tags (location_id, tag_id) VALUES (?,?)', [id, tagId(t)]);
    }

    // regula de pret de sezon (vara mai scump) + regula de durata (reducere la >=3 zile)
    await pool.execute(
      `INSERT INTO pricing_rules (location_id, rule_type, label, start_date, end_date, price)
       VALUES (?, 'season', 'Sezon estival', '2026-06-01', '2026-08-31', ?)`,
      [id, Math.round(loc.weekend_price * 1.1)]
    );
    await pool.execute(
      `INSERT INTO pricing_rules (location_id, rule_type, label, min_days, price)
       VALUES (?, 'duration', 'Tarif 3+ zile', 3, ?)`,
      [id, Math.round(loc.base_price * 0.85)]
    );
  }

  // cateva zile blocate manual pe prima locatie
  await pool.execute('INSERT INTO blocked_dates (location_id, date, reason) VALUES (?,?,?)', [locIds[0], dateOffset(10), 'Mentenanta sala']);
  await pool.execute('INSERT INTO blocked_dates (location_id, date, reason) VALUES (?,?,?)', [locIds[0], dateOffset(11), 'Mentenanta sala']);

  // ---------- Rezervari ----------
  console.log('  - rezervari...');
  // trecute, finalizate + platite (cu recenzii)
  const r1 = await insertReservation(locIds[0], client1, dateOffset(-50), dateOffset(-50), 1, 250, 'Nunti', 'completed', 6000, 'paid');
  const r2 = await insertReservation(locIds[2], client2, dateOffset(-30), dateOffset(-29), 2, 90, 'Conferinte', 'completed', 5600, 'paid');
  const r3 = await insertReservation(locIds[1], client3, dateOffset(-70), dateOffset(-70), 1, 120, 'Botez', 'completed', 4200, 'paid');

  // confirmata viitoare + platita
  const r4 = await insertReservation(locIds[3], client1, dateOffset(25), dateOffset(25), 1, 180, 'Petreceri private', 'confirmed', 5500, 'paid');
  // confirmata, neplatita (asteapta plata clientului)
  const r5 = await insertReservation(locIds[0], client2, dateOffset(18), dateOffset(18), 1, 200, 'Aniversari', 'confirmed', 6600, 'unpaid');
  // in asteptare (cereri pt proprietar)
  const r6 = await insertReservation(locIds[4], client4, dateOffset(40), dateOffset(41), 2, 60, 'Conferinte', 'pending', 3600, 'unpaid');
  const r7 = await insertReservation(locIds[0], client3, dateOffset(35), dateOffset(35), 1, 150, 'Nunti', 'pending', 6600, 'unpaid');
  // anulata de client
  await insertReservation(locIds[1], client4, dateOffset(15), dateOffset(15), 1, 80, 'Aniversari', 'cancelled', 4200, 'unpaid', 'client');

  // plati pentru rezervarile platite
  for (const rid of [r1, r2, r3, r4]) {
    await pool.execute(
      `INSERT INTO payments (reservation_id, amount, method, status, transaction_ref, paid_at)
       SELECT id, total_price, 'card (simulat)', 'paid', CONCAT('TXN-', LPAD(id,6,'0')), NOW() FROM reservations WHERE id = ?`,
      [rid]
    );
  }

  // recenzii pentru rezervarile finalizate
  console.log('  - recenzii...');
  await insertReview(locIds[0], client1, r1, 5, 'Sala superba, personal impecabil. Recomand cu incredere!');
  await insertReview(locIds[2], client2, r2, 4, 'Spatiu modern, sonorizare buna. Parcarea putin aglomerata.');
  await insertReview(locIds[1], client3, r3, 5, 'Locatie de vis pentru botez, gradina minunata.');

  // ---------- Notificari ----------
  console.log('  - notificari...');
  await pool.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?,?,?,?)',
    [owner3, 'Cerere noua de rezervare', 'Sala Conferinte Atrium - 2 zile', '/admin/reservations']);
  await pool.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?,?,?,?)',
    [owner1, 'Cerere noua de rezervare', 'Sala Regala Ballroom - 1 zi', '/admin/reservations']);
  await pool.execute('INSERT INTO notifications (user_id, title, message, link) VALUES (?,?,?,?)',
    [client2, 'Rezervare confirmata', 'Poti efectua plata pentru Sala Regala Ballroom', '/client/reservations']);

  console.log('\nDate demo create. Conturi (parola pentru toate: parola123):');
  console.log('  Superadmin : admin@rezervari.ro');
  console.log('  Proprietar : andrei@eventpro.ro | maria@belvedere.ro | vlad@clujspaces.ro');
  console.log('  Client     : elena@gmail.com | mihai@gmail.com | ana@gmail.com | george@gmail.com');
}

// ---------- helperi insert ----------
async function q(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function insertUser(role, name, email, hash, extra = {}) {
  const [res] = await pool.execute(
    `INSERT INTO users (role, name, email, password_hash, phone, address, county, city, country, is_active)
     VALUES (?,?,?,?,?,?,?,?,?,1)`,
    [role, name, email, hash, extra.phone || null, extra.address || null, extra.county || null, extra.city || null, extra.country || 'Romania']
  );
  return res.insertId;
}

async function insertOwnerProfile(userId, p) {
  await pool.execute(
    `INSERT INTO owner_profiles (user_id, company_name, tax_id, reg_number, iban, bank_name, billing_address)
     VALUES (?,?,?,?,?,?,?)`,
    [userId, p.company_name, p.tax_id, p.reg_number, p.iban, p.bank_name, p.billing_address]
  );
}

async function insertReservation(locationId, clientId, start, end, days, guests, tag, status, total, payStatus, cancelledBy = null) {
  const [res] = await pool.execute(
    `INSERT INTO reservations (location_id, client_id, start_date, end_date, num_days, guests, activity_tag, status, total_price, payment_status, cancelled_by)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [locationId, clientId, start, end, days, guests, tag, status, total, payStatus, cancelledBy]
  );
  return res.insertId;
}

async function insertReview(locationId, clientId, reservationId, rating, comment) {
  await pool.execute(
    'INSERT INTO reviews (location_id, client_id, reservation_id, rating, comment) VALUES (?,?,?,?,?)',
    [locationId, clientId, reservationId, rating, comment]
  );
}

module.exports = { seed };
