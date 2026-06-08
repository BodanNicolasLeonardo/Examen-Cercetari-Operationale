const { query, queryOne } = require('../config/db');
const { getUnavailableDates, computePrice } = require('../services/pricing');

// Pagina principala
exports.home = async (req, res) => {
  const featured = await query(`
    SELECT l.*, u.name AS owner_name,
           (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.location_id = l.id) AS avg_rating,
           (SELECT COUNT(*) FROM reviews r WHERE r.location_id = l.id) AS review_count
    FROM locations l JOIN users u ON u.id = l.owner_id
    WHERE l.status = 'active'
    ORDER BY review_count DESC, l.created_at DESC
    LIMIT 6
  `);
  await attachTags(featured);
  const tags = await query('SELECT * FROM tags ORDER BY name');
  res.render('public/home', { title: 'Acasă', featured, tags });
};

// Lista locatii cu filtre
exports.locations = async (req, res) => {
  const f = req.query;
  const where = ["l.status = 'active'"];
  const params = [];

  if (f.q) { where.push('(l.name LIKE ? OR l.description LIKE ?)'); params.push(`%${f.q}%`, `%${f.q}%`); }
  if (f.county) { where.push('l.county = ?'); params.push(f.county); }
  if (f.city) { where.push('l.city LIKE ?'); params.push(`%${f.city}%`); }
  if (f.country) { where.push('l.country = ?'); params.push(f.country); }
  if (f.capacity) { where.push('l.capacity >= ?'); params.push(parseInt(f.capacity, 10) || 0); }
  if (f.price_min) { where.push('l.base_price >= ?'); params.push(parseFloat(f.price_min) || 0); }
  if (f.price_max) { where.push('l.base_price <= ?'); params.push(parseFloat(f.price_max) || 0); }
  if (f.tag) {
    where.push('l.id IN (SELECT location_id FROM location_tags lt JOIN tags t ON t.id = lt.tag_id WHERE t.name = ?)');
    params.push(f.tag);
  }

  let havingRating = '';
  if (f.rating) { havingRating = 'HAVING avg_rating >= ?'; }

  const order = {
    price_asc: 'l.base_price ASC',
    price_desc: 'l.base_price DESC',
    rating: 'avg_rating DESC',
    capacity: 'l.capacity DESC',
  }[f.sort] || 'l.created_at DESC';

  let locations = await query(`
    SELECT l.*, u.name AS owner_name,
           (SELECT ROUND(AVG(rating),1) FROM reviews r WHERE r.location_id = l.id) AS avg_rating,
           (SELECT COUNT(*) FROM reviews r WHERE r.location_id = l.id) AS review_count
    FROM locations l JOIN users u ON u.id = l.owner_id
    WHERE ${where.join(' AND ')}
    ${havingRating}
    ORDER BY ${order}
  `, f.rating ? [...params, parseFloat(f.rating)] : params);

  // filtru disponibilitate pe interval (optional)
  if (f.start && f.end) {
    const filtered = [];
    for (const loc of locations) {
      const unavailable = await getUnavailableDates(loc.id);
      const days = datesBetween(f.start, f.end);
      const free = days.every((d) => !unavailable.has(d));
      if (free) filtered.push(loc);
    }
    locations = filtered;
  }

  await attachTags(locations);

  const counties = await query('SELECT DISTINCT county FROM locations WHERE status = "active" AND county IS NOT NULL ORDER BY county');
  const tags = await query('SELECT * FROM tags ORDER BY name');

  res.render('public/locations', {
    title: 'Locații', locations, counties, tags, f,
  });
};

// Detaliu locatie
exports.locationDetail = async (req, res) => {
  const id = req.params.id;
  const location = await queryOne(`
    SELECT l.*, u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone
    FROM locations l JOIN users u ON u.id = l.owner_id WHERE l.id = ?
  `, [id]);
  if (!location) {
    return res.status(404).render('error', { title: 'Inexistent', message: 'Locația nu a fost găsită.' });
  }

  const images = await query('SELECT * FROM location_images WHERE location_id = ?', [id]);
  const tags = await query(
    'SELECT t.* FROM tags t JOIN location_tags lt ON lt.tag_id = t.id WHERE lt.location_id = ?', [id]
  );
  const rules = await query('SELECT * FROM pricing_rules WHERE location_id = ?', [id]);
  const reviews = await query(`
    SELECT r.*, u.name AS client_name FROM reviews r
    JOIN users u ON u.id = r.client_id WHERE r.location_id = ? ORDER BY r.created_at DESC
  `, [id]);
  const ratingRow = await queryOne(
    'SELECT ROUND(AVG(rating),1) AS avg_rating, COUNT(*) AS cnt FROM reviews WHERE location_id = ?', [id]
  );

  const unavailableSet = await getUnavailableDates(id);
  const unavailableDates = Array.from(unavailableSet);

  res.render('public/location_detail', {
    title: location.name,
    location, images, tags, rules, reviews,
    avgRating: ratingRow.avg_rating, reviewCount: ratingRow.cnt,
    unavailableDates,
  });
};

// ---------- helperi ----------
async function attachTags(locations) {
  for (const loc of locations) {
    loc.tags = await query(
      'SELECT t.name FROM tags t JOIN location_tags lt ON lt.tag_id = t.id WHERE lt.location_id = ?', [loc.id]
    );
  }
}

function datesBetween(startStr, endStr) {
  const out = [];
  const s = new Date(startStr + 'T12:00:00');
  const e = new Date(endStr + 'T12:00:00');
  for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
}
