// Generare documente PDF (contract, factura, oferta, confirmare rezervare, afis) cu PDFKit.
// Nota: fontul standard PDFKit nu suporta diacritice, asa ca textul din PDF este fara diacritice.
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

const DOCS_DIR = path.join(__dirname, '..', '..', 'storage', 'documents');
if (!fs.existsSync(DOCS_DIR)) fs.mkdirSync(DOCS_DIR, { recursive: true });

const ACCENT = '#7b2ff7';
const GRAY = '#666666';

function lei(n) {
  return Number(n || 0).toFixed(2) + ' RON';
}

function roDate(s) {
  if (!s) return '-';
  const d = new Date(s + (s.length === 10 ? 'T00:00:00' : ''));
  return d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Creeaza un document PDF si returneaza {doc, filePath, finished(Promise)}
function createDoc(filename) {
  const filePath = path.join(DOCS_DIR, filename);
  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const stream = fs.createWriteStream(filePath);
  doc.pipe(stream);
  const finished = new Promise((resolve, reject) => {
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
  return { doc, filePath, finished };
}

function header(doc, title, subtitle) {
  doc.fillColor(ACCENT).fontSize(22).font('Helvetica-Bold').text('Rezervari Sali', 50, 50);
  doc.fillColor(GRAY).fontSize(9).font('Helvetica')
    .text('Platforma de rezervat sali pentru evenimente', 50, 76);
  doc.fillColor('#000').fontSize(18).font('Helvetica-Bold').text(title, 50, 50, { align: 'right' });
  if (subtitle) doc.fillColor(GRAY).fontSize(10).font('Helvetica').text(subtitle, 50, 76, { align: 'right' });
  doc.moveTo(50, 100).lineTo(545, 100).strokeColor(ACCENT).lineWidth(2).stroke();
  doc.moveDown(2);
  doc.y = 120;
}

function sectionTitle(doc, text) {
  doc.moveDown(0.6);
  doc.fillColor(ACCENT).fontSize(12).font('Helvetica-Bold').text(text);
  doc.fillColor('#000').font('Helvetica').fontSize(10);
}

function kv(doc, label, value) {
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#000').text(label + ': ', { continued: true });
  doc.font('Helvetica').fillColor('#222').text(String(value == null ? '-' : value));
}

function footer(doc, note) {
  const y = 760;
  doc.moveTo(50, y).lineTo(545, y).strokeColor('#ddd').lineWidth(1).stroke();
  doc.fillColor(GRAY).fontSize(8).font('Helvetica')
    .text(note || 'Document generat automat de platforma Rezervari Sali.', 50, y + 6, { width: 495, align: 'center', lineBreak: false });
}

// ---------------------------------------------------------------------------
// FACTURA
// ---------------------------------------------------------------------------
async function generateInvoice({ reservation, location, owner, ownerProfile, client, series, number }) {
  const { doc, filePath, finished } = createDoc(`factura-${series}-${number}-r${reservation.id}.pdf`);
  header(doc, 'FACTURA', `Seria ${series} Nr. ${number} / ${roDate(new Date().toISOString().slice(0, 10))}`);

  const startY = doc.y;
  // Furnizor
  doc.font('Helvetica-Bold').fontSize(11).fillColor(ACCENT).text('FURNIZOR', 50, startY);
  doc.fillColor('#000').fontSize(9).font('Helvetica');
  doc.text((ownerProfile && ownerProfile.company_name) || owner.name);
  doc.text('CUI: ' + ((ownerProfile && ownerProfile.tax_id) || '-'));
  doc.text('Reg. Com.: ' + ((ownerProfile && ownerProfile.reg_number) || '-'));
  doc.text('Adresa: ' + ((ownerProfile && ownerProfile.billing_address) || owner.address || '-'));
  doc.text('IBAN: ' + ((ownerProfile && ownerProfile.iban) || '-'));
  doc.text('Banca: ' + ((ownerProfile && ownerProfile.bank_name) || '-'));
  doc.text('Email: ' + owner.email);

  // Client
  doc.font('Helvetica-Bold').fontSize(11).fillColor(ACCENT).text('CLIENT', 320, startY);
  doc.fillColor('#000').fontSize(9).font('Helvetica');
  doc.text(client.name, 320);
  doc.text('Adresa: ' + (client.address || '-'), 320);
  doc.text('Localitate: ' + [client.city, client.county].filter(Boolean).join(', '), 320);
  doc.text('Telefon: ' + (client.phone || '-'), 320);
  doc.text('Email: ' + client.email, 320);

  doc.moveDown(2);
  doc.x = 50;

  // Tabel produse/servicii
  const tableY = Math.max(doc.y, startY + 110);
  doc.y = tableY;
  drawInvoiceTable(doc, [
    {
      desc: `Inchiriere "${location.name}" (${roDate(reservation.start_date)} - ${roDate(reservation.end_date)})`,
      days: reservation.num_days,
      total: reservation.total_price,
    },
  ], reservation.total_price);

  doc.moveDown(2);
  doc.fontSize(9).fillColor(GRAY).font('Helvetica')
    .text('Metoda de plata: ' + (reservation.payment_method || 'card (simulat)'));
  doc.text('Status plata: ' + (reservation.payment_status === 'paid' ? 'PLATIT' : 'NEPLATIT'));

  footer(doc, 'Factura este valabila fara semnatura si stampila conform legislatiei in vigoare.');
  doc.end();
  return finished;
}

function drawInvoiceTable(doc, items, total) {
  const top = doc.y;
  const cols = { nr: 50, desc: 80, days: 380, price: 450 };
  doc.rect(50, top, 495, 22).fill(ACCENT);
  doc.fillColor('#fff').fontSize(9).font('Helvetica-Bold');
  doc.text('Nr.', cols.nr + 2, top + 6);
  doc.text('Descriere', cols.desc, top + 6);
  doc.text('Zile', cols.days, top + 6);
  doc.text('Valoare', cols.price, top + 6, { width: 90, align: 'right' });

  let y = top + 22;
  doc.font('Helvetica').fillColor('#000');
  items.forEach((it, i) => {
    const h = 30;
    doc.rect(50, y, 495, h).strokeColor('#eee').stroke();
    doc.fillColor('#000').fontSize(9);
    doc.text(String(i + 1), cols.nr + 2, y + 8);
    doc.text(it.desc, cols.desc, y + 8, { width: 290 });
    doc.text(String(it.days), cols.days, y + 8);
    doc.text(lei(it.total), cols.price, y + 8, { width: 90, align: 'right' });
    y += h;
  });

  // total
  doc.rect(380, y, 165, 26).fill('#f3eefe');
  doc.fillColor(ACCENT).font('Helvetica-Bold').fontSize(11)
    .text('TOTAL: ' + lei(total), 385, y + 7, { width: 155, align: 'right' });
  doc.y = y + 40;
  doc.fillColor('#000');
}

// ---------------------------------------------------------------------------
// CONTRACT
// ---------------------------------------------------------------------------
async function generateContract({ reservation, location, owner, ownerProfile, client, series, number }) {
  const { doc, filePath, finished } = createDoc(`contract-r${reservation.id}.pdf`);
  header(doc, 'CONTRACT', `Nr. ${series}-${number} / ${roDate(new Date().toISOString().slice(0, 10))}`);

  doc.fontSize(13).font('Helvetica-Bold').fillColor('#000')
    .text('CONTRACT DE INCHIRIERE SPATIU PENTRU EVENIMENTE', { align: 'center' });
  doc.moveDown(1);

  sectionTitle(doc, 'I. PARTILE CONTRACTANTE');
  doc.fontSize(10).font('Helvetica');
  doc.text(`1. PROPRIETAR: ${(ownerProfile && ownerProfile.company_name) || owner.name}, ` +
    `CUI ${(ownerProfile && ownerProfile.tax_id) || '-'}, Reg. Com. ${(ownerProfile && ownerProfile.reg_number) || '-'}, ` +
    `cu sediul in ${(ownerProfile && ownerProfile.billing_address) || owner.address || '-'}, ` +
    `IBAN ${(ownerProfile && ownerProfile.iban) || '-'} (${(ownerProfile && ownerProfile.bank_name) || '-'}), ` +
    `denumit in continuare "Proprietar".`);
  doc.moveDown(0.3);
  doc.text(`2. CLIENT: ${client.name}, domiciliat in ${client.address || '-'}, ` +
    `${[client.city, client.county].filter(Boolean).join(', ')}, telefon ${client.phone || '-'}, ` +
    `email ${client.email}, denumit in continuare "Client".`);

  sectionTitle(doc, 'II. OBIECTUL CONTRACTULUI');
  doc.text(`Proprietarul inchiriaza Clientului spatiul "${location.name}", situat in ` +
    `${location.address || '-'}, ${[location.city, location.county].filter(Boolean).join(', ')}, ` +
    `cu o capacitate de ${location.capacity} persoane, pentru organizarea unui eveniment de tip ` +
    `"${reservation.activity_tag || 'eveniment'}".`);

  sectionTitle(doc, 'III. PERIOADA');
  kv(doc, 'Data inceput', roDate(reservation.start_date));
  kv(doc, 'Data sfarsit', roDate(reservation.end_date));
  kv(doc, 'Numar zile', reservation.num_days);
  kv(doc, 'Numar invitati', reservation.guests);

  sectionTitle(doc, 'IV. PRETUL SI MODALITATEA DE PLATA');
  kv(doc, 'Valoare totala', lei(reservation.total_price));
  kv(doc, 'Modalitate de plata', 'Plata in platforma (online)');
  doc.text('Plata se efectueaza dupa confirmarea rezervarii de catre Proprietar.');

  sectionTitle(doc, 'V. OBLIGATIILE PARTILOR');
  doc.text('Proprietarul se obliga sa puna la dispozitie spatiul in stare corespunzatoare, la data convenita. ' +
    'Clientul se obliga sa achite contravaloarea inchirierii si sa foloseasca spatiul conform destinatiei, ' +
    'raspunzand pentru eventualele daune produse.');

  sectionTitle(doc, 'VI. ANULARE');
  doc.text('Clientul poate anula rezervarea din platforma. Conditiile de rambursare se stabilesc conform ' +
    'politicii Proprietarului.');

  doc.moveDown(2);
  const sy = doc.y;
  doc.font('Helvetica-Bold').text('PROPRIETAR', 80, sy);
  doc.font('Helvetica').text('___________________', 60, sy + 30);
  doc.font('Helvetica-Bold').text('CLIENT', 400, sy);
  doc.font('Helvetica').text('___________________', 380, sy + 30);

  footer(doc);
  doc.end();
  return finished;
}

// ---------------------------------------------------------------------------
// OFERTA
// ---------------------------------------------------------------------------
async function generateOffer({ location, owner, ownerProfile, tags, priceInfo, client }) {
  const { doc, filePath, finished } = createDoc(`oferta-loc${location.id}-${Date.now()}.pdf`);
  header(doc, 'OFERTA', roDate(new Date().toISOString().slice(0, 10)));

  doc.fontSize(16).font('Helvetica-Bold').fillColor('#000').text(location.name);
  doc.fontSize(10).fillColor(GRAY).font('Helvetica')
    .text(`${location.address || ''} ${[location.city, location.county].filter(Boolean).join(', ')}`);
  doc.moveDown(0.5);

  if (client) {
    sectionTitle(doc, 'Catre');
    doc.text(`${client.name} (${client.email})`);
  }

  sectionTitle(doc, 'Descriere');
  doc.fontSize(10).fillColor('#222').text(location.description || '-');

  sectionTitle(doc, 'Detalii');
  kv(doc, 'Capacitate', location.capacity + ' persoane');
  kv(doc, 'Potrivit pentru', (tags || []).map((t) => t.name).join(', ') || '-');

  sectionTitle(doc, 'Tarife');
  kv(doc, 'Tarif standard / zi', lei(location.base_price));
  kv(doc, 'Tarif weekend / zi', lei(location.weekend_price));
  if (priceInfo) {
    doc.moveDown(0.3);
    doc.font('Helvetica-Bold').fillColor(ACCENT)
      .text(`Estimare pentru ${priceInfo.days} zile: ${lei(priceInfo.total)}`);
    doc.fillColor('#000').font('Helvetica');
  }

  sectionTitle(doc, 'Contact proprietar');
  doc.text(`${(ownerProfile && ownerProfile.company_name) || owner.name} | ${owner.email} | ${owner.phone || '-'}`);

  doc.moveDown(1);
  doc.fontSize(9).fillColor(GRAY).text('Oferta are caracter informativ. Pretul final se confirma la rezervare.');

  footer(doc);
  doc.end();
  return finished;
}

// ---------------------------------------------------------------------------
// CONFIRMARE REZERVARE (descarcabila de client)
// ---------------------------------------------------------------------------
async function generateReservationPdf({ reservation, location, owner, client }) {
  const { doc, filePath, finished } = createDoc(`rezervare-r${reservation.id}.pdf`);
  header(doc, 'CONFIRMARE REZERVARE', `#${reservation.id}`);

  const statusRo = {
    pending: 'In asteptare', confirmed: 'Confirmata', rejected: 'Respinsa',
    cancelled: 'Anulata', completed: 'Finalizata',
  };

  sectionTitle(doc, 'Locatie');
  kv(doc, 'Nume', location.name);
  kv(doc, 'Adresa', `${location.address || ''}, ${[location.city, location.county].filter(Boolean).join(', ')}`);
  kv(doc, 'Proprietar', owner.name + ' (' + owner.email + ')');

  sectionTitle(doc, 'Detalii rezervare');
  kv(doc, 'Client', client.name + ' (' + client.email + ')');
  kv(doc, 'Perioada', `${roDate(reservation.start_date)} - ${roDate(reservation.end_date)} (${reservation.num_days} zile)`);
  kv(doc, 'Tip eveniment', reservation.activity_tag || '-');
  kv(doc, 'Numar invitati', reservation.guests);
  kv(doc, 'Status', statusRo[reservation.status] || reservation.status);
  kv(doc, 'Total', lei(reservation.total_price));
  kv(doc, 'Status plata', reservation.payment_status === 'paid' ? 'PLATIT' : 'NEPLATIT');

  footer(doc, 'Prezentati acest document la sosirea la eveniment.');
  doc.end();
  return finished;
}

// ---------------------------------------------------------------------------
// AFIS (poster promotional al proprietatii)
// ---------------------------------------------------------------------------
async function generatePoster({ location, owner, ownerProfile, tags }) {
  const { doc, filePath, finished } = createDoc(`afis-loc${location.id}-${Date.now()}.pdf`);

  // banner color
  doc.rect(0, 0, doc.page.width, 230).fill(ACCENT);
  doc.fillColor('#fff').fontSize(40).font('Helvetica-Bold')
    .text(location.name, 50, 90, { width: doc.page.width - 100, align: 'center' });
  doc.fontSize(16).font('Helvetica')
    .text(`${location.city}, ${location.county}`, 50, 150, { width: doc.page.width - 100, align: 'center' });

  doc.fillColor('#000');
  doc.y = 270;
  doc.x = 50;

  doc.fontSize(13).font('Helvetica').fillColor('#333')
    .text(location.description || '', { width: doc.page.width - 100, align: 'center' });

  doc.moveDown(2);
  // capacitate + taguri
  doc.fontSize(18).font('Helvetica-Bold').fillColor(ACCENT)
    .text(`Capacitate: ${location.capacity} persoane`, { align: 'center' });
  doc.moveDown(0.5);
  doc.fontSize(13).font('Helvetica').fillColor('#333')
    .text('Ideal pentru: ' + ((tags || []).map((t) => t.name).join('  |  ') || '-'), { align: 'center' });

  doc.moveDown(2);
  // pret
  doc.fontSize(26).font('Helvetica-Bold').fillColor('#000')
    .text(`de la ${lei(location.base_price)} / zi`, { align: 'center' });

  // contact (jos)
  const cy = 700;
  doc.rect(0, cy, doc.page.width, doc.page.height - cy).fill('#f3eefe');
  doc.fillColor(ACCENT).fontSize(14).font('Helvetica-Bold')
    .text('Rezerva acum pe platforma Rezervari Sali', 50, cy + 20, { width: doc.page.width - 100, align: 'center' });
  doc.fillColor('#333').fontSize(11).font('Helvetica')
    .text(`Contact: ${(ownerProfile && ownerProfile.company_name) || owner.name} | ${owner.email} | ${owner.phone || '-'}`,
      50, cy + 50, { width: doc.page.width - 100, align: 'center' });

  doc.end();
  return finished;
}

module.exports = {
  generateInvoice,
  generateContract,
  generateOffer,
  generateReservationPdf,
  generatePoster,
  DOCS_DIR,
};
