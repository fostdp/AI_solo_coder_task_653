import Database from 'better-sqlite3'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const dbPath = path.join(__dirname, '../data/database.sqlite')
const db = new Database(dbPath)

db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS inspection_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      frequency REAL NOT NULL DEFAULT 5.0,
      angle REAL NOT NULL DEFAULT 0.0,
      probe_x REAL NOT NULL DEFAULT 50.0,
      specimen_width REAL NOT NULL DEFAULT 200.0,
      specimen_height REAL NOT NULL DEFAULT 100.0,
      defect_x REAL NOT NULL DEFAULT 120.0,
      defect_y REAL NOT NULL DEFAULT 50.0,
      defect_size REAL NOT NULL DEFAULT 10.0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS signal_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      param_id INTEGER NOT NULL,
      a_scan_data TEXT NOT NULL,
      b_scan_data TEXT NOT NULL,
      defect_depth REAL,
      defect_size REAL,
      defect_amplitude REAL,
      signal_to_noise_ratio REAL,
      near_field_length REAL,
      divergence_angle REAL,
      echo_time REAL,
      echo_width REAL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (param_id) REFERENCES inspection_params(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inspection_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      record_name TEXT NOT NULL,
      param_id INTEGER NOT NULL,
      snapshot_id INTEGER NOT NULL,
      detection_result TEXT NOT NULL,
      defect_count INTEGER DEFAULT 0,
      confidence REAL DEFAULT 0,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (param_id) REFERENCES inspection_params(id) ON DELETE CASCADE,
      FOREIGN KEY (snapshot_id) REFERENCES signal_snapshots(id) ON DELETE CASCADE
    );
  `)

  const columns = db.prepare("PRAGMA table_info(signal_snapshots)").all() as { name: string }[]
  const columnNames = columns.map(c => c.name)
  
  const newColumns = [
    'defect_depth', 'defect_size', 'defect_amplitude',
    'signal_to_noise_ratio', 'near_field_length', 'divergence_angle',
    'echo_time', 'echo_width'
  ]
  
  newColumns.forEach(col => {
    if (!columnNames.includes(col)) {
      db.exec(`ALTER TABLE signal_snapshots ADD COLUMN ${col} REAL`)
    }
  })


  const count = db.prepare('SELECT COUNT(*) as count FROM inspection_params').get() as { count: number }
  if (count.count === 0) {
    db.prepare(`
      INSERT INTO inspection_params 
      (frequency, angle, probe_x, specimen_width, specimen_height, defect_x, defect_y, defect_size)
      VALUES (5.0, 0.0, 50.0, 200.0, 100.0, 120.0, 50.0, 10.0)
    `).run()
  }
}

initDatabase()

export interface InspectionParams {
  id?: number
  frequency: number
  angle: number
  probe_x: number
  specimen_width: number
  specimen_height: number
  defect_x: number
  defect_y: number
  defect_size: number
}

export interface SignalSnapshot {
  id?: number
  param_id: number
  a_scan_data: string
  b_scan_data: string
  defect_depth?: number
  defect_size?: number
  defect_amplitude?: number
  signal_to_noise_ratio?: number
  near_field_length?: number
  divergence_angle?: number
  echo_time?: number
  echo_width?: number
  created_at?: string
}

export interface InspectionRecord {
  id?: number
  record_name: string
  param_id: number
  snapshot_id: number
  detection_result: string
  defect_count?: number
  confidence?: number
  status?: string
  notes?: string
  created_at?: string
}

export function getParams(): InspectionParams | undefined {
  return db.prepare('SELECT * FROM inspection_params ORDER BY id DESC LIMIT 1').get() as InspectionParams | undefined
}

export function saveParams(params: Omit<InspectionParams, 'id' | 'created_at'>): number {
  const result = db.prepare(`
    INSERT INTO inspection_params 
    (frequency, angle, probe_x, specimen_width, specimen_height, defect_x, defect_y, defect_size)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    params.frequency,
    params.angle,
    params.probe_x,
    params.specimen_width,
    params.specimen_height,
    params.defect_x,
    params.defect_y,
    params.defect_size
  )
  return Number(result.lastInsertRowid)
}

export function saveSnapshot(snapshot: Omit<SignalSnapshot, 'id' | 'created_at'>): number {
  const result = db.prepare(`
    INSERT INTO signal_snapshots 
    (param_id, a_scan_data, b_scan_data,
     defect_depth, defect_size, defect_amplitude,
     signal_to_noise_ratio, near_field_length, divergence_angle,
     echo_time, echo_width)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    snapshot.param_id,
    snapshot.a_scan_data,
    snapshot.b_scan_data,
    snapshot.defect_depth ?? null,
    snapshot.defect_size ?? null,
    snapshot.defect_amplitude ?? null,
    snapshot.signal_to_noise_ratio ?? null,
    snapshot.near_field_length ?? null,
    snapshot.divergence_angle ?? null,
    snapshot.echo_time ?? null,
    snapshot.echo_width ?? null
  )
  return Number(result.lastInsertRowid)
}

export function getSnapshots(limit: number = 10): (SignalSnapshot & { frequency: number; angle: number })[] {
  return db.prepare(`
    SELECT s.*, p.frequency, p.angle, p.defect_x, p.defect_y, p.defect_size as param_defect_size
    FROM signal_snapshots s
    JOIN inspection_params p ON s.param_id = p.id
    ORDER BY s.created_at DESC
    LIMIT ?
  `).all(limit) as (SignalSnapshot & { frequency: number; angle: number })[]
}

export function createInspectionRecord(
  record: Omit<InspectionRecord, 'id' | 'created_at'>
): number {
  const result = db.prepare(`
    INSERT INTO inspection_records
    (record_name, param_id, snapshot_id, detection_result, defect_count, confidence, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    record.record_name,
    record.param_id,
    record.snapshot_id,
    record.detection_result,
    record.defect_count ?? 0,
    record.confidence ?? 0,
    record.status ?? 'pending',
    record.notes ?? null
  )
  return Number(result.lastInsertRowid)
}

export function getInspectionRecords(
  limit: number = 20
): (InspectionRecord & { frequency: number; angle: number })[] {
  return db.prepare(`
    SELECT r.*, p.frequency, p.angle
    FROM inspection_records r
    JOIN inspection_params p ON r.param_id = p.id
    ORDER BY r.created_at DESC
    LIMIT ?
  `).all(limit) as (InspectionRecord & { frequency: number; angle: number })[]
}

export function getInspectionRecordById(id: number): InspectionRecord | undefined {
  return db.prepare('SELECT * FROM inspection_records WHERE id = ?').get(
    id
  ) as InspectionRecord | undefined
}

export function updateInspectionRecordStatus(id: number, status: string, notes?: string): boolean {
  const result = db.prepare(`
    UPDATE inspection_records 
    SET status = ?, notes = COALESCE(?, notes)
    WHERE id = ?
  `).run(status, notes ?? null, id)
  return result.changes > 0
}

export function deleteInspectionRecord(id: number): boolean {
  const result = db.prepare('DELETE FROM inspection_records WHERE id = ?').run(id)
  return result.changes > 0
}

export function getInspectionStats(): {
  total: number
  withDefects: number
  avgConfidence: number
  passRate: number
} {
  const result = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN defect_count > 0 THEN 1 ELSE 0 END) as withDefects,
      AVG(confidence) as avgConfidence,
      SUM(CASE WHEN status = 'pass' THEN 1 ELSE 0 END) * 100.0 / COUNT(*) as passRate
    FROM inspection_records
  `).get() as {
    total: number
    withDefects: number
    avgConfidence: number
    passRate: number
  }
  return result
}

export default db
