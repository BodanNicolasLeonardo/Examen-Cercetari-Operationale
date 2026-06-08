# Rezervări Săli — Platformă de rezervat săli pentru evenimente

Aplicație web (proiect de examen) pentru rezervarea de săli/locații de evenimente, cu trei
roluri (superadmin, proprietar, client), rezervări cu confirmare, plată în platformă,
calendar de disponibilitate, generare de documente (contract, factură, ofertă, afiș) și
notificări pe email + în platformă.

## Tehnologii

- **Backend:** Node.js + Express
- **View:** EJS (server-rendered) + `express-ejs-layouts`
- **Bază de date:** MySQL / MariaDB (driver `mysql2`)
- **Autentificare:** `express-session` (store în MySQL) + `bcryptjs`
- **PDF:** `pdfkit` · **Email:** `nodemailer` (Gmail SMTP) · **Upload:** `multer`
- **Calendar disponibilitate:** FullCalendar (CDN)

## Cerințe

- Node.js 18+ (testat pe v22)
- MySQL/MariaDB pornit (ex: **XAMPP** — MySQL pe portul 3306, user `root` fără parolă)

## Instalare și rulare

```bash
# 1. Instalează dependențele
npm install

# 2. Configurează mediul
#    Copiază .env.example -> .env și completează datele (DB, email).
#    Implicit este setat pentru XAMPP (root, fără parolă, baza "rezervari_sali").

# 3. Inițializează baza de date (creează tabelele + date demo)
npm run db:init

# 4. Pornește aplicația
npm start            # sau: npm run dev (cu nodemon)
```

Aplicația rulează pe http://localhost:3000

## Conturi demo

Parola pentru toate conturile: **`parola123`**

| Rol         | Email                                                        |
|-------------|-------------------------------------------------------------|
| Superadmin  | `admin@rezervari.ro`                                        |
| Proprietar  | `andrei@eventpro.ro`, `maria@belvedere.ro`, `vlad@clujspaces.ro` |
| Client      | `elena@gmail.com`, `mihai@gmail.com`, `ana@gmail.com`, `george@gmail.com` |

## Email real (opțional)

Implicit, emailurile sunt **simulate** (afișate în consolă). Pentru trimitere reală prin Gmail:

1. Activează 2FA pe contul Google și generează un *App Password*:
   https://myaccount.google.com/apppasswords
2. Completează în `.env`:
   ```
   MAIL_USER=adresa_ta@gmail.com
   MAIL_PASS=parola_de_aplicatie
   ```

## Plată

Plata este **simulată** (mock checkout) — nu se procesează bani reali. Marchează rezervarea
ca plătită. Structura serviciului permite înlocuirea ulterioară cu Stripe.

## Funcționalități pe rol

- **Public (nelogat):** navigare locații, filtre (preț, capacitate, județ/oraș, rating, taguri,
  disponibilitate), pagină detaliu cu galerie, recenzii și calendar de disponibilitate.
- **Client:** înregistrare, cerere de rezervare, plată, anulare, descărcare confirmare PDF,
  recenzii (doar pentru rezervări finalizate), istoric, notificări.
- **Proprietar (admin):** dashboard (rezervări trecute/curente/viitoare), CRUD locații,
  blocare locație, reguli de preț (sezon/durată) + tarif weekend, zile blocate în calendar,
  confirmare/respingere cereri, generare contract/factură/ofertă/afiș, raport pe perioadă,
  date de facturare.
- **Superadmin:** adăugare/editare/activare proprietari, vedere de ansamblu.

## Structura proiectului

```
src/
  app.js              # bootstrap Express
  config/             # env, db (pool), mail
  db/                 # schema.sql, seed.js, init.js
  middleware/         # auth, locals, upload
  services/           # pricing, pdf, invoice, notifications
  controllers/        # logica pe rol
  routes/             # rute Express
  views/              # template-uri EJS
  public/             # css, js client, uploads (imagini)
storage/documents/    # PDF-uri generate
```

## Export SQL al bazei de date (pentru predare)

```bash
# din folderul XAMPP (sau cu mysqldump în PATH)
"D:\xampp\mysql\bin\mysqldump.exe" -u root rezervari_sali > rezervari_sali.sql
```

Sau din **phpMyAdmin**: selectează baza `rezervari_sali` → tab *Export* → *Go*.
