const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const zlib = require('zlib');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, '../public')));

const dbPath = path.join(__dirname, '../database/simulation.db');
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Database connection error:', err.message);
  } else {
    console.log('Connected to SQLite database');
    initDatabase();
  }
});

function initDatabase() {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      humidity REAL,
      roughness REAL,
      temperature REAL,
      surface_tilt REAL,
      canvas_width REAL,
      canvas_height REAL,
      droplet_count INTEGER,
      droplet_data TEXT,
      format_version TEXT DEFAULT 'sparse_v1',
      data_hash TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`PRAGMA table_info(simulations)`, [], (err, columns) => {
      if (columns) {
        const migrations = [
          { col: 'surface_tilt', def: 'REAL' },
          { col: 'format_version', def: 'TEXT DEFAULT \'sparse_v1\'' },
          { col: 'data_hash', def: 'TEXT' }
        ];
        
        migrations.forEach(m => {
          const hasCol = columns.some(c => c.name === m.col);
          if (!hasCol) {
            db.run(`ALTER TABLE simulations ADD COLUMN ${m.col} ${m.def}`);
          }
        });
      }
    });
  });
}

function calculateDataHash(data) {
  const str = JSON.stringify(data);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash).toString(16);
}

function validateSparseData(droplets) {
  if (!Array.isArray(droplets)) return false;
  
  return droplets.every(d => {
    if (Array.isArray(d)) {
      return d.length >= 3 && 
             typeof d[0] === 'number' && 
             typeof d[1] === 'number' && 
             typeof d[2] === 'number';
    }
    return typeof d.x === 'number' && 
           typeof d.y === 'number' && 
           typeof d.volume === 'number';
  });
}

app.post('/api/simulations', (req, res) => {
  const { name, humidity, roughness, temperature, surfaceTiltAngle, droplets, canvasWidth, canvasHeight, format, dropletCount } = req.body;
  
  const startTime = Date.now();
  
  if (!validateSparseData(droplets)) {
    return res.status(400).json({ error: 'Invalid droplet data format' });
  }
  
  const dataHash = calculateDataHash(droplets);
  const dropletDataStr = JSON.stringify(droplets);
  const formatVersion = format || 'sparse_v1';
  
  db.run(
    'INSERT INTO simulations (name, humidity, roughness, temperature, surface_tilt, canvas_width, canvas_height, droplet_count, droplet_data, format_version, data_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      name || 'Untitled', 
      humidity, 
      roughness, 
      temperature || 20, 
      surfaceTiltAngle || 0, 
      canvasWidth || null, 
      canvasHeight || null, 
      dropletCount || droplets?.length || 0, 
      dropletDataStr, 
      formatVersion,
      dataHash
    ],
    function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      const simulationId = this.lastID;
      const elapsed = Date.now() - startTime;
      
      const originalSize = droplets.length * 56;
      const compressedSize = Buffer.byteLength(dropletDataStr, 'utf8');
      const compressionRatio = ((1 - compressedSize / originalSize) * 100).toFixed(1);
      
      res.json({ 
        id: simulationId, 
        message: 'Simulation saved successfully', 
        dropletsSaved: droplets.length,
        saveTimeMs: elapsed,
        format: formatVersion,
        compressionRatio: compressionRatio + '%',
        dataHash: dataHash
      });
    }
  );
});

app.get('/api/simulations', (req, res) => {
  db.all('SELECT * FROM simulations ORDER BY created_at DESC', [], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json(rows);
  });
});

app.get('/api/simulations/:id', (req, res) => {
  const { id } = req.params;
  
  db.get('SELECT * FROM simulations WHERE id = ?', [id], (err, simulation) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!simulation) {
      return res.status(404).json({ error: 'Simulation not found' });
    }
    
    try {
      let droplets = [];
      if (simulation.droplet_data) {
        droplets = JSON.parse(simulation.droplet_data);
      }
      
      const format = simulation.format_version || 'sparse_v1';
      const responseHash = calculateDataHash(droplets);
      const hashValid = responseHash === simulation.data_hash;
      
      res.json({
        id: simulation.id,
        name: simulation.name,
        humidity: simulation.humidity,
        roughness: simulation.roughness,
        temperature: simulation.temperature,
        surfaceTiltAngle: simulation.surface_tilt,
        canvasWidth: simulation.canvas_width,
        canvasHeight: simulation.canvas_height,
        dropletCount: simulation.droplet_count,
        created_at: simulation.created_at,
        droplets: droplets,
        format: format,
        dataHash: simulation.data_hash,
        hashValid: hashValid
      });
    } catch (e) {
      res.status(500).json({ error: 'Failed to parse droplet data' });
    }
  });
});

app.delete('/api/simulations/:id', (req, res) => {
  const { id } = req.params;
  
  db.run('DELETE FROM simulations WHERE id = ?', [id], function(err) {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Simulation not found' });
    }
    
    res.json({ 
      message: 'Simulation deleted successfully',
      deletedCount: this.changes
    });
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});