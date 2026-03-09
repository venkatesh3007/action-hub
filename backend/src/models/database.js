const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.NODE_ENV === 'test' 
  ? ':memory:' 
  : path.join(__dirname, '../../data/actionhub.db');

class ActionHubDatabase {
  constructor() {
    this.db = new Database(DB_PATH);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.init();
  }

  init() {
    this.createTables();
    console.log('✅ Database initialized successfully');
  }

  createTables() {
    // Users table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        phone TEXT,
        password_hash TEXT,
        role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'member')),
        team_id TEXT,
        is_active BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (team_id) REFERENCES teams(id)
      )
    `);

    // Projects table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'on_hold', 'cancelled')),
        manager_id TEXT,
        start_date DATE,
        target_date DATE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (manager_id) REFERENCES users(id)
      )
    `);

    // Teams table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        manager_id TEXT,
        project_id TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (manager_id) REFERENCES users(id),
        FOREIGN KEY (project_id) REFERENCES projects(id)
      )
    `);

    // Meetings table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meetings (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('weekly', 'daily', 'townhall', 'ceo', 'cross_functional', 'ad_hoc')),
        project_id TEXT,
        created_by TEXT NOT NULL,
        meeting_date DATETIME NOT NULL,
        attendees TEXT, -- JSON array of user IDs
        summary TEXT,
        action_items_count INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // Action Items table - THE CORE TABLE
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS action_items (
        id TEXT PRIMARY KEY,
        meeting_id TEXT,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        type TEXT NOT NULL DEFAULT 'action' CHECK (type IN ('action', 'info', 'decision')),
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed', 'overdue')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical', 'high', 'medium', 'low')),
        assigned_to TEXT,
        assigned_by TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'direct' CHECK (source IN ('meeting', 'whatsapp', 'email', 'direct')),
        source_reference TEXT,
        target_date DATE,
        closed_date DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (meeting_id) REFERENCES meetings(id),
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (assigned_to) REFERENCES users(id),
        FOREIGN KEY (assigned_by) REFERENCES users(id)
      )
    `);

    // Action Remarks table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS action_remarks (
        id TEXT PRIMARY KEY,
        action_item_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        remark TEXT NOT NULL,
        status_update TEXT CHECK (status_update IN ('open', 'in_progress', 'closed', 'overdue')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (action_item_id) REFERENCES action_items(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    // Documents table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT,
        project_id TEXT,
        file_url TEXT,
        file_type TEXT,
        type TEXT NOT NULL CHECK (type IN ('design', 'specification', 'report', 'feedback', 'proposal', 'manual')),
        source TEXT NOT NULL DEFAULT 'upload' CHECK (source IN ('email', 'upload', 'whatsapp', 'meeting')),
        created_by TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (project_id) REFERENCES projects(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
      )
    `);

    // Document Reviews table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS document_reviews (
        id TEXT PRIMARY KEY,
        document_id TEXT NOT NULL,
        assigned_to TEXT NOT NULL,
        feedback TEXT,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'consolidated')),
        due_date DATE,
        completed_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
        FOREIGN KEY (assigned_to) REFERENCES users(id)
      )
    `);

    // Notifications table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notifications (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        type TEXT NOT NULL CHECK (type IN ('reminder', 'overdue', 'assignment', 'mention', 'review_due', 'meeting')),
        reference_type TEXT CHECK (reference_type IN ('action_item', 'document_review', 'meeting', 'project')),
        reference_id TEXT,
        message TEXT NOT NULL,
        read BOOLEAN DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
      )
    `);

    // Create indexes for performance
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_team ON users(team_id);
      CREATE INDEX IF NOT EXISTS idx_action_items_assigned ON action_items(assigned_to);
      CREATE INDEX IF NOT EXISTS idx_action_items_project ON action_items(project_id);
      CREATE INDEX IF NOT EXISTS idx_action_items_status ON action_items(status);
      CREATE INDEX IF NOT EXISTS idx_action_items_target_date ON action_items(target_date);
      CREATE INDEX IF NOT EXISTS idx_action_items_priority ON action_items(priority);
      CREATE INDEX IF NOT EXISTS idx_action_remarks_item ON action_remarks(action_item_id);
      CREATE INDEX IF NOT EXISTS idx_meetings_project ON meetings(project_id);
      CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings(meeting_date);
      CREATE INDEX IF NOT EXISTS idx_documents_project ON documents(project_id);
      CREATE INDEX IF NOT EXISTS idx_document_reviews_assigned ON document_reviews(assigned_to);
      CREATE INDEX IF NOT EXISTS idx_document_reviews_status ON document_reviews(status);
      CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
      CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
    `);

    console.log('📊 Database tables and indexes created');
  }

  // Helper methods for database operations
  prepare(sql) {
    return this.db.prepare(sql);
  }

  exec(sql) {
    return this.db.exec(sql);
  }

  transaction(fn) {
    return this.db.transaction(fn);
  }

  close() {
    this.db.close();
  }

  // Health check
  healthCheck() {
    try {
      const result = this.db.prepare('SELECT 1 as test').get();
      return { healthy: true, test: result.test };
    } catch (error) {
      return { healthy: false, error: error.message };
    }
  }

  // Get database stats
  getStats() {
    const stats = {};
    const tables = [
      'users', 'projects', 'teams', 'meetings', 
      'action_items', 'action_remarks', 'documents', 
      'document_reviews', 'notifications'
    ];

    tables.forEach(table => {
      try {
        const count = this.db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get();
        stats[table] = count.count;
      } catch (error) {
        stats[table] = 0;
      }
    });

    return stats;
  }
}

// Singleton instance
const database = new ActionHubDatabase();

module.exports = database;