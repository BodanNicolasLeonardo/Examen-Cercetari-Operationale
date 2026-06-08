// Bootstrap aplicatie Express: sesiuni, layout EJS, rute, tratare erori.
const path = require('path');
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const expressLayouts = require('express-ejs-layouts');
const flash = require('connect-flash');
const methodOverride = require('method-override');

const env = require('./config/env');
const localsMiddleware = require('./middleware/locals');

const app = express();

// ---- View engine ----
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');
app.use(expressLayouts);
app.set('layout', 'layouts/main');

// ---- Body parsing & method override ----
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride('_method'));

// ---- Fisiere statice ----
app.use(express.static(path.join(__dirname, 'public')));

// ---- Sesiuni (store in MySQL) ----
const sessionStore = new MySQLStore({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  createDatabaseTable: true,
  schema: { tableName: 'sessions' },
});

app.use(session({
  key: 'rezervari_sid',
  secret: env.sessionSecret,
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24 * 7 }, // 7 zile
}));

app.use(flash());
app.use(localsMiddleware);

// ---- Rute ----
app.use('/', require('./routes/public'));
app.use('/auth', require('./routes/auth'));
app.use('/client', require('./routes/client'));
app.use('/admin', require('./routes/admin'));
app.use('/superadmin', require('./routes/superadmin'));
app.use('/documents', require('./routes/documents'));
app.use('/notifications', require('./routes/notifications'));

// ---- 404 ----
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Pagina inexistenta',
    message: 'Pagina cautata nu a fost gasita.',
  });
});

// ---- Tratare erori ----
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('error', {
    title: 'Eroare',
    message: env.nodeEnv === 'development' ? err.message : 'A aparut o eroare neasteptata.',
  });
});

app.listen(env.port, () => {
  console.log(`\n  ${env.app.name} ruleaza pe ${env.app.url}`);
  console.log(`  Email real: ${env.mail.enabled ? 'DA' : 'NU (mod simulat - emailuri in consola)'}\n`);
});
