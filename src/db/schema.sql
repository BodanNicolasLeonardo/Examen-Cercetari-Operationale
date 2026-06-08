-- ============================================================
-- Schema bazei de date: Platforma de rezervat sali pentru evenimente
-- Motor: MySQL / MariaDB (InnoDB, utf8mb4)
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS documents;
DROP TABLE IF EXISTS invoice_counters;
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS blocked_dates;
DROP TABLE IF EXISTS pricing_rules;
DROP TABLE IF EXISTS location_tags;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS location_images;
DROP TABLE IF EXISTS locations;
DROP TABLE IF EXISTS owner_profiles;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS sessions;

SET FOREIGN_KEY_CHECKS = 1;

-- ------------------------------------------------------------
-- Utilizatori (3 roluri: superadmin, admin=proprietar, client)
-- ------------------------------------------------------------
CREATE TABLE users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  role          ENUM('superadmin','admin','client') NOT NULL DEFAULT 'client',
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  phone         VARCHAR(40)  DEFAULT NULL,
  address       VARCHAR(255) DEFAULT NULL,
  county        VARCHAR(100) DEFAULT NULL,     -- judet
  city          VARCHAR(100) DEFAULT NULL,     -- localitate
  country       VARCHAR(100) DEFAULT 'Romania',
  is_active     TINYINT(1)   NOT NULL DEFAULT 1,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Date de facturare ale proprietarului (pentru factura/contract)
-- ------------------------------------------------------------
CREATE TABLE owner_profiles (
  user_id         INT PRIMARY KEY,
  company_name    VARCHAR(190) DEFAULT NULL,   -- denumire firma
  tax_id          VARCHAR(50)  DEFAULT NULL,   -- CUI / CIF
  reg_number      VARCHAR(50)  DEFAULT NULL,   -- Nr. Reg. Com.
  iban            VARCHAR(34)  DEFAULT NULL,
  bank_name       VARCHAR(120) DEFAULT NULL,
  billing_address VARCHAR(255) DEFAULT NULL,
  CONSTRAINT fk_owner_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Locatii (sali) detinute de proprietari
-- ------------------------------------------------------------
CREATE TABLE locations (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  owner_id      INT NOT NULL,
  name          VARCHAR(190) NOT NULL,
  description   TEXT,
  address       VARCHAR(255) DEFAULT NULL,
  county        VARCHAR(100) DEFAULT NULL,
  city          VARCHAR(100) DEFAULT NULL,
  country       VARCHAR(100) DEFAULT 'Romania',
  capacity      INT NOT NULL DEFAULT 0,        -- numar maxim persoane
  base_price    DECIMAL(10,2) NOT NULL DEFAULT 0,  -- pret/zi in timpul saptamanii
  weekend_price DECIMAL(10,2) NOT NULL DEFAULT 0,  -- pret/zi weekend
  status        ENUM('active','blocked') NOT NULL DEFAULT 'active',
  cover_image   VARCHAR(255) DEFAULT NULL,
  created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_location_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_location_county (county),
  INDEX idx_location_city (city),
  INDEX idx_location_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Galerie de imagini pentru locatii
-- ------------------------------------------------------------
CREATE TABLE location_images (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  location_id INT NOT NULL,
  file_path   VARCHAR(255) NOT NULL,
  CONSTRAINT fk_image_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Taguri de activitate (nunti, team building, conferinte ...)
-- ------------------------------------------------------------
CREATE TABLE tags (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE location_tags (
  location_id INT NOT NULL,
  tag_id      INT NOT NULL,
  PRIMARY KEY (location_id, tag_id),
  CONSTRAINT fk_lt_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE,
  CONSTRAINT fk_lt_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Reguli de pret manuale (sezon / durata). Weekend = camp pe locatie.
-- "Fara formule": proprietarul seteaza manual pretul pentru fiecare regula.
-- ------------------------------------------------------------
CREATE TABLE pricing_rules (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  location_id INT NOT NULL,
  rule_type   ENUM('season','duration') NOT NULL,
  label       VARCHAR(120) DEFAULT NULL,
  start_date  DATE DEFAULT NULL,   -- pentru tip 'season'
  end_date    DATE DEFAULT NULL,   -- pentru tip 'season'
  min_days    INT  DEFAULT NULL,   -- pentru tip 'duration' (de la cate zile)
  price       DECIMAL(10,2) NOT NULL,
  CONSTRAINT fk_pricing_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Zile blocate manual de proprietar (indisponibile)
-- ------------------------------------------------------------
CREATE TABLE blocked_dates (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  location_id INT NOT NULL,
  date        DATE NOT NULL,
  reason      VARCHAR(190) DEFAULT NULL,
  UNIQUE KEY uq_blocked (location_id, date),
  CONSTRAINT fk_blocked_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Rezervari
-- ------------------------------------------------------------
CREATE TABLE reservations (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  location_id    INT NOT NULL,
  client_id      INT NOT NULL,
  start_date     DATE NOT NULL,
  end_date       DATE NOT NULL,
  num_days       INT NOT NULL DEFAULT 1,
  guests         INT NOT NULL DEFAULT 1,
  activity_tag   VARCHAR(80) DEFAULT NULL,
  status         ENUM('pending','confirmed','rejected','cancelled','completed') NOT NULL DEFAULT 'pending',
  total_price    DECIMAL(10,2) NOT NULL DEFAULT 0,
  payment_status ENUM('unpaid','paid') NOT NULL DEFAULT 'unpaid',
  cancelled_by   ENUM('client','owner','superadmin') DEFAULT NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_res_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE,
  CONSTRAINT fk_res_client FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_res_status (status),
  INDEX idx_res_dates (start_date, end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Plati (mock / simulate implicit)
-- ------------------------------------------------------------
CREATE TABLE payments (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT NOT NULL,
  amount         DECIMAL(10,2) NOT NULL,
  method         VARCHAR(50) NOT NULL DEFAULT 'card (simulat)',
  status         ENUM('pending','paid','failed') NOT NULL DEFAULT 'paid',
  transaction_ref VARCHAR(80) DEFAULT NULL,
  paid_at        DATETIME DEFAULT NULL,
  CONSTRAINT fk_pay_res FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Recenzii / rating (doar pentru locatii din istoricul clientului)
-- ------------------------------------------------------------
CREATE TABLE reviews (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  location_id    INT NOT NULL,
  client_id      INT NOT NULL,
  reservation_id INT NOT NULL,
  rating         TINYINT NOT NULL,    -- 1..5
  comment        TEXT,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_review_reservation (reservation_id),
  CONSTRAINT fk_review_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE,
  CONSTRAINT fk_review_client FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_review_res FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Documente generate (contract, factura, oferta, afis, confirmare)
-- ------------------------------------------------------------
CREATE TABLE documents (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  reservation_id INT DEFAULT NULL,    -- NULL pentru afis (legat de locatie)
  location_id    INT DEFAULT NULL,
  type           ENUM('contract','invoice','offer','reservation','poster') NOT NULL,
  series         VARCHAR(20) DEFAULT NULL,
  number         INT DEFAULT NULL,
  file_path      VARCHAR(255) NOT NULL,
  generated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_doc_res FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE,
  CONSTRAINT fk_doc_location FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Contoare pentru serie/numar factura, per proprietar
-- ------------------------------------------------------------
CREATE TABLE invoice_counters (
  owner_id    INT PRIMARY KEY,
  series      VARCHAR(20) NOT NULL DEFAULT 'FCT',
  last_number INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_counter_owner FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Notificari in platforma
-- ------------------------------------------------------------
CREATE TABLE notifications (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  title      VARCHAR(190) NOT NULL,
  message    VARCHAR(500) DEFAULT NULL,
  link       VARCHAR(255) DEFAULT NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_notif_user (user_id, is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- Sesiuni (gestionate de express-mysql-session)
-- ------------------------------------------------------------
CREATE TABLE sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL,
  expires    INT UNSIGNED NOT NULL,
  data       MEDIUMTEXT COLLATE utf8mb4_bin,
  PRIMARY KEY (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ------------------------------------------------------------
-- Date de referinta: taguri de activitate
-- ------------------------------------------------------------
INSERT INTO tags (name) VALUES
  ('Nunti'),
  ('Botez'),
  ('Aniversari'),
  ('Team building'),
  ('Conferinte'),
  ('Petreceri private'),
  ('Lansari de produs'),
  ('Cursuri / Workshop');
