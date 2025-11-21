const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Ensure uploads dir exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
app.use('/uploads', express.static(uploadsDir));

// Serve front-end and models from project root (parent folder)
app.use('/', express.static(path.join(__dirname, '..')));

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_'))
});
const upload = multer({ storage });

// SQLite setup
const dbFile = path.join(__dirname, 'locatex.db');
const db = new sqlite3.Database(dbFile);

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS people (
      id TEXT PRIMARY KEY,
      fullName TEXT,
      age TEXT,
      gender TEXT,
      lastSeen TEXT,
      dateTime TEXT,
      features TEXT,
      contact TEXT,
      photoPath TEXT,
      status TEXT,
      submittedAt TEXT,
      lastLat TEXT,
      lastLng TEXT,
      descriptor TEXT
    )
  `);

  // Ensure columns exist (for older DBs)
  db.all("PRAGMA table_info(people)", (err, rows) => {
    if (err) return;
    const cols = rows.map(r => r.name);
    if (!cols.includes('lastLat')) {
      db.run("ALTER TABLE people ADD COLUMN lastLat TEXT");
    }
    if (!cols.includes('lastLng')) {
      db.run("ALTER TABLE people ADD COLUMN lastLng TEXT");
    }
    if (!cols.includes('descriptor')) {
      db.run("ALTER TABLE people ADD COLUMN descriptor TEXT");
    }
  });

  // Create detections table
  db.run(`
    CREATE TABLE IF NOT EXISTS detections (
      id TEXT PRIMARY KEY,
      caseId TEXT,
      confidence REAL,
      lat TEXT,
      lng TEXT,
      createdAt TEXT
    )
  `);

  // Seed sample cases if table empty
  db.get('SELECT COUNT(1) as cnt FROM people', (err, row) => {
    if (err) return;
    if (row && row.cnt === 0) {
      const now = new Date().toISOString();
      const demos = [
        ['CASE-SEED-1', 'Priya Singh', '24', 'Female', 'Cyber Towers, Hitech City', '2025-10-12T18:30', 'Blue kurti', 'priya.fam@email.com', null, 'open', now, '17.4474', '78.3910'],
        ['CASE-SEED-2', 'Rohan Gupta', '19', 'Male', 'Secunderabad Railway Station', '2025-10-11T11:00', 'Red t-shirt', '+91 91234 56789', null, 'review', now, '17.4365', '78.4987'],
        ['CASE-SEED-3', 'Anjali Desai', '35', 'Female', 'GVK One Mall, Banjara Hills', '2025-10-10T20:00', 'Black saree', 'desai.family@email.com', null, 'closed', now, '17.4239', '78.4480']
      ];
      const insert = db.prepare('INSERT INTO people (id, fullName, age, gender, lastSeen, dateTime, features, contact, photoPath, status, submittedAt, lastLat, lastLng) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
      demos.forEach(d => insert.run(d));
      insert.finalize();
      console.log('Seeded demo cases into DB');
    }
  });
});

// Helpers
function makeId(prefix = 'P') {
  return prefix + Date.now() + Math.floor(Math.random() * 900 + 100);
}

// Routes
app.get('/api/people', (req, res) => {
  db.all('SELECT * FROM people ORDER BY submittedAt DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Detections endpoints
app.get('/api/detections', (req, res) => {
  db.all('SELECT * FROM detections ORDER BY createdAt DESC', (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post('/api/detections', (req, res) => {
  const body = req.body;
  const id = 'DET-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
  const now = new Date().toISOString();
  const stmt = db.prepare('INSERT INTO detections (id, caseId, confidence, lat, lng, createdAt) VALUES (?, ?, ?, ?, ?, ?)');
  stmt.run([id, body.caseId || null, body.confidence || null, body.lat || null, body.lng || null, now], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.status(201).json({ id, caseId: body.caseId || null, confidence: body.confidence || null, lat: body.lat || null, lng: body.lng || null, createdAt: now });
  });
});

app.get('/api/people/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM people WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    res.json(row);
  });
});

app.post('/api/people', upload.single('photo'), (req, res) => {
  const body = req.body;
  const file = req.file;
  const id = makeId('CASE-');
  const stmt = db.prepare(`INSERT INTO people (
    id, fullName, age, gender, lastSeen, dateTime, features, contact, photoPath, status, submittedAt, lastLat, lastLng, descriptor
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

  const photoPath = file ? '/uploads/' + path.basename(file.path) : null;
  const now = new Date().toISOString();
  const values = [
    id,
    body.fullName || null,
    body.age || null,
    body.gender || null,
    body.lastSeen || null,
    body.dateTime || null,
    body.features || null,
    body.contact || null,
    photoPath,
    'open',
    now
    , body.lastLat || null,
    body.lastLng || null,
    body.descriptor || null
  ];

  stmt.run(values, function (err) {
    if (err) {
      console.error('DB insert error', err);
      return res.status(500).json({ error: err.message });
    }
    db.get('SELECT * FROM people WHERE id = ?', [id], (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      res.status(201).json(row);
    });
  });
});

app.delete('/api/people/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT photoPath FROM people WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (row && row.photoPath) {
      const fp = path.join(__dirname, row.photoPath);
      fs.unlink(fp, () => {});
    }
    db.run('DELETE FROM people WHERE id = ?', [id], function (err2) {
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ deleted: this.changes });
    });
  });
});

// Simple image proxy to avoid CORS issues when loading external images into canvas
const http = require('http');
const https = require('https');

app.get('/proxy-image', (req, res) => {
  const imageUrl = req.query.url;
  if (!imageUrl) return res.status(400).send('Missing url');
  let parsed;
  try {
    parsed = new URL(imageUrl);
  } catch (e) {
    return res.status(400).send('Invalid url');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) return res.status(400).send('Unsupported protocol');

  const getter = parsed.protocol === 'https:' ? https : http;
  const request = getter.get(imageUrl, (upstream) => {
    const contentType = upstream.headers['content-type'] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    upstream.pipe(res);
  });
  request.on('error', (err) => {
    res.status(502).send('Failed to fetch image');
  });
});

app.listen(PORT, () => {
  console.log(`LocateX backend listening on http://localhost:${PORT}`);
});
