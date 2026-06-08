// Incarca variabilele din .env si le expune centralizat.
require('dotenv').config();

const env = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  sessionSecret: process.env.SESSION_SECRET || 'secret-implicit-nesigur',

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'rezervari_sali',
  },

  mail: {
    host: process.env.MAIL_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.MAIL_PORT || '587', 10),
    user: process.env.MAIL_USER || '',
    pass: process.env.MAIL_PASS || '',
    from: process.env.MAIL_FROM || 'Rezervari Sali <no-reply@rezervari-sali.ro>',
    // Emailul e "activ" doar daca avem user + parola configurate.
    get enabled() {
      return Boolean(this.user && this.pass);
    },
  },

  app: {
    name: process.env.APP_NAME || 'Rezervari Sali',
    url: process.env.APP_URL || 'http://localhost:3000',
  },
};

module.exports = env;
