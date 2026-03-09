const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.NODE_ENV === 'test'
  ? null
  : path.join(__dirname, '../../data/actionhub.db');

let dbInstance = null;

class ActionHubDatabase {
  constructor(db) {
    this.db = db;
  }

  static async create() {
    const SQL = await initSqlJs();
    let db;
    if (DB_PATH && fs.existsSync(DB_PATH)) {
      const buf = fs.readFileSync(DB_PATH);
      db = new SQL.Database(buf);
    } else {
      db = new SQL.Database();
    }
    const instance = new ActionHubDatabase(db);
    instance.init();
    return instance;
  }

  init() {
    this.db.run('PRAGMA foreign_keys = ON');
    this.createTables();
    console.log('✅ Database initialized successfully');
  }

  createTables() {
    const schema = `
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
        phone TEXT, password_hash TEXT,
        role TEXT NOT NULL CHECK (role IN ('admin','manager','member')),
        team_id TEXT, is_active INTEGER DEFAULT 1,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed','on_hold','cancelled')),
        manager_id TEXT, start_date TEXT, target_date TEXT,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT,
        manager_id TEXT, project_id TEXT,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS meetings (
        id TEXT PRIMARY KEY, title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('weekly','daily','townhall','ceo','cross_functional','ad_hoc')),
        project_id TEXT, created_by TEXT NOT NULL, meeting_date TEXT NOT NULL,
        attendees TEXT, summary TEXT, action_items_count INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS action_items (
        id TEXT PRIMARY KEY, meeting_id TEXT, project_id TEXT NOT NULL,
        title TEXT NOT NULL, description TEXT,
        type TEXT NOT NULL DEFAULT 'action' CHECK (type IN ('action','info','decision')),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','closed','overdue')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical','high','medium','low')),
        assigned_to TEXT, assigned_by TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'direct' CHECK (source IN ('meeting','whatsapp','email','direct')),
        source_reference TEXT, target_date TEXT, closed_date TEXT,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS action_remarks (
        id TEXT PRIMARY KEY, action_item_id TEXT NOT NULL, user_id TEXT NOT NULL,
        remark TEXT NOT NULL, status_update TEXT,
        created_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT,
        project_id TEXT, file_url TEXT, file_type TEXT,
        type TEXT NOT NULL CHECK (type IN ('design','specification','report','feedback','proposal','manual')),
        source TEXT NOT NULL DEFAULT 'upload' CHECK (source IN ('email','upload','whatsapp','meeting')),
        created_by TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS document_reviews (
        id TEXT PRIMARY KEY, document_id TEXT NOT NULL, assigned_to TEXT NOT NULL,
        feedback TEXT, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','reviewed','consolidated')),
        due_date TEXT, completed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
      );
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('reminder','overdue','assignment','mention','review_due','meeting')),
        reference_type TEXT, reference_id TEXT, message TEXT NOT NULL,
        read INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_action_items_assigned ON action_items(assigned_to);
      CREATE INDEX IF NOT EXISTS idx_action_items_project ON action_items(project_id);
      CREATE INDEX IF NOT EXISTS idx_action_items_status ON action_items(status);
      CREATE INDEX IF NOT EXISTS idx_action_remarks_item ON action_remarks(action_item_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    `;
    this.db.exec(schema);
    console.log('📊 Database tables and indexes created');
  }

  // sql.js compatible helpers
  run(sql, params = []) {
    this.db.run(sql, params);
    return { changes: this.db.getRowsModified() };
  }

  get(sql, params = []) {
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    if (stmt.step()) {
      const row = stmt.getAsObject();
      stmt.free();
      return row;
    }
    stmt.free();
    return null;
  }

  all(sql, params = []) {
    const results = [];
    const stmt = this.db.prepare(sql);
    stmt.bind(params);
    while (stmt.step()) {
      results.push(stmt.getAsObject());
    }
    stmt.free();
    return results;
  }

  save() {
    if (DB_PATH) {
      const dir = path.dirname(DB_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      const data = this.db.export();
      fs.writeFileSync(DB_PATH, Buffer.from(data));
    }
  }

  healthCheck() {
    try {
      const r = this.get('SELECT 1 as test');
      return { healthy: true, test: r.test };
    } catch (e) {
      return { healthy: false, error: e.message };
    }
  }

  getStats() {
    const stats = {};
    ['users','projects','teams','meetings','action_items','action_remarks','documents','document_reviews','notifications'].forEach(t => {
      try { stats[t] = this.get(`SELECT COUNT(*) as c FROM ${t}`).c; } catch(e) { stats[t] = 0; }
    });
    return stats;
  }

  close() { this.save(); this.db.close(); }
}

module.exports = { ActionHubDatabase, getDb: () => dbInstance, setDb: (db) => { dbInstance = db; } };
