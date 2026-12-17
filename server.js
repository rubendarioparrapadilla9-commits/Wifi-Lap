
const express = require("express");
const { Pool } = require("pg");
const path = require("path");

const app = express();

app.use(express.json({ limit: "10kb" }));
app.use(express.static(path.join(__dirname, "public")));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL
    ? { rejectUnauthorized: false }
    : false
});

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const DEMO_CODE = process.env.DEMO_CODE || "LAB-1234";

if (!ADMIN_PASSWORD || !process.env.DATABASE_URL) {
  throw new Error("Configura DATABASE_URL y ADMIN_PASSWORD");
}

async function initDB() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY,
      portal_name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      result TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    INSERT INTO settings (id, portal_name)
    VALUES (1, 'WIFI LAB')
    ON CONFLICT (id) DO NOTHING;
  `);
}

function admin(req, res, next) {
  const auth = req.headers.authorization || "";

  if (!auth.startsWith("Basic ")) {
    res.set("WWW-Authenticate", 'Basic realm="WIFI LAB"');
    return res.sendStatus(401);
  }

  const decoded = Buffer.from(
    auth.slice(6), "base64"
  ).toString();

  const password = decoded.split(":").slice(1).join(":");

  if (password !== ADMIN_PASSWORD) {
    return res.sendStatus(403);
  }

  next();
}

app.get("/api/config", async (req, res) => {
  const result = await pool.query(
    "SELECT portal_name FROM settings WHERE id=1"
  );

  res.json(result.rows[0]);
});

app.post("/api/demo", async (req, res) => {
  const { code } = req.body || {};

  if (typeof code !== "string" || code.length > 50) {
    return res.status(400).json({
      message: "Código inválido"
    });
  }

  const success = code === DEMO_CODE;

  await pool.query(
    "INSERT INTO events (result) VALUES ($1)",
    [success ? "Demostración correcta" : "Código incorrecto"]
  );

  res.json({
    message: success
      ? "Prueba completada correctamente"
      : "Código de demostración incorrecto"
  });
});

app.get("/api/admin/events", admin, async (req, res) => {
  const result = await pool.query(`
    SELECT id, result, created_at
    FROM events
    ORDER BY id DESC
    LIMIT 100
  `);

  res.json(result.rows);
});

app.put("/api/admin/config", admin, async (req, res) => {
  const name = String(req.body.name || "").trim();

  if (!name || name.length > 32) {
    return res.status(400).json({
      error: "Nombre inválido"
    });
  }

  await pool.query(
    "UPDATE settings SET portal_name=$1 WHERE id=1",
    [name]
  );

  res.json({ success: true });
});

app.get("/health", (req, res) => {
  res.json({ status: "online", project: "WIFI LAB" });
});

initDB().then(() => {
  app.listen(PORT, () => {
    console.log("WIFI LAB iniciado en puerto " + PORT);
  });
}).catch(err => {
  console.error(err);
  process.exit(1);
});
        
