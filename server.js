const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

const db = new sqlite3.Database('./database.db', (err) => {
  if (err) console.error('DB Error:', err.message);
  else {
    console.log('Connected to DB');
    initDB();
  }
});

function normalizePhase(phase) {
  let normalized = phase % 360;
  if (normalized < 0) normalized += 360;
  return normalized;
}

function initDB() {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS array_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      global_amplitude REAL DEFAULT 1.0,
      global_phase REAL DEFAULT 0,
      channel_data TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    db.run(`CREATE TABLE IF NOT EXISTS control_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      particle_x REAL,
      particle_y REAL,
      target_x REAL,
      target_y REAL,
      success INTEGER,
      duration REAL,
      level INTEGER DEFAULT 1,
      score INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    
    console.log('Database initialized');
  });
}

app.get('/api/array-params', (req, res) => {
  db.all('SELECT * FROM array_params ORDER BY created_at DESC LIMIT 20', [], (err, rows) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(rows);
  });
});

app.get('/api/array-params/:id', (req, res) => {
  db.get('SELECT * FROM array_params WHERE id = ?', [req.params.id], (err, row) => {
    if (err) res.status(500).json({ error: err.message });
    else res.json(row);
  });
});

app.post('/api/array-params', (req, res) => {
  const { name, global_amplitude = 1.0, global_phase = 0, channels = [] } = req.body;
  const normalizedGlobalPhase = normalizePhase(global_phase);
  const channelData = JSON.stringify(channels);
  
  db.run(
    'INSERT INTO array_params (name, global_amplitude, global_phase, channel_data) VALUES (?, ?, ?, ?)',
    [name, global_amplitude, normalizedGlobalPhase, channelData],
    function(err) {
      if (err) res.status(500).json({ error: err.message });
      else res.json({ id: this.lastID });
    }
  );
});

app.post('/api/control-records', (req, res) => {
  const { particle_x, particle_y, target_x, target_y, success, duration, level = 1, score = 0 } = req.body;
  db.run(
    'INSERT INTO control_records (particle_x, particle_y, target_x, target_y, success, duration, level, score) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [particle_x, particle_y, target_x, target_y, success ? 1 : 0, duration, level, score],
    function(err) {
      if (err) res.status(500).json({ error: err.message });
      else res.json({ id: this.lastID });
    }
  );
});

app.get('/api/control-records/stats', (req, res) => {
  db.get(`SELECT 
    COUNT(*) as total_attempts,
    SUM(success) as successful,
    AVG(duration) as avg_duration,
    MAX(score) as high_score
    FROM control_records`, [], (err, row) => {
    if (err) res.status(500).json({ error: err.message });
    else {
      row.success_rate = row.total_attempts > 0 ? (row.successful / row.total_attempts * 100).toFixed(1) : 0;
      res.json(row);
    }
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
