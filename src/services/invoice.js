// Genereaza serie/numar de factura per proprietar (atomic prin UPDATE ... apoi SELECT).
const { pool } = require('../config/db');

/**
 * Aloca urmatorul numar de factura pentru un proprietar.
 * @returns {Promise<{series:string, number:number}>}
 */
async function nextInvoiceNumber(ownerId) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    // asigura existenta contorului
    await conn.execute(
      'INSERT IGNORE INTO invoice_counters (owner_id, series, last_number) VALUES (?, ?, 0)',
      [ownerId, 'FCT']
    );
    await conn.execute(
      'UPDATE invoice_counters SET last_number = last_number + 1 WHERE owner_id = ?',
      [ownerId]
    );
    const [rows] = await conn.execute(
      'SELECT series, last_number FROM invoice_counters WHERE owner_id = ?',
      [ownerId]
    );
    await conn.commit();
    return { series: rows[0].series, number: rows[0].last_number };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { nextInvoiceNumber };
