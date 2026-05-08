import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cors from 'cors';
import nodemailer from 'nodemailer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = new Database('fallas_management.db');
const JWT_SECRET = process.env.JWT_SECRET || 'fallas-secret-key-2026';

// Initialize Database
function initDb() {
  console.log('Initializing database...');
  try {
    db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      sizes TEXT DEFAULT '[]',
      image TEXT,
      stock INTEGER DEFAULT NULL,
      start_date TEXT DEFAULT NULL,
      end_date TEXT DEFAULT NULL,
      status TEXT DEFAULT 'active'
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      items TEXT NOT NULL,
      total_amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      verified_at TEXT,
      verified_by INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (verified_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      permissions TEXT DEFAULT '[]',
      can_manage_expenses INTEGER DEFAULT 0,
      can_manage_charges INTEGER DEFAULT 0,
      can_verify_quotas INTEGER DEFAULT 0,
      can_view_census INTEGER DEFAULT 0,
      can_manage_events INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      full_name TEXT,
      dni TEXT,
      phone TEXT,
      email TEXT,
      role_name TEXT DEFAULT 'Usuario',
      status TEXT DEFAULT 'active',
      must_change_password INTEGER DEFAULT 0,
      family_members TEXT DEFAULT '[]',
      avatar TEXT,
      birth_date TEXT,
      registration_date TEXT,
      withdrawal_date TEXT,
      honorary_title TEXT,
      FOREIGN KEY (role_name) REFERENCES roles(name)
    );

    CREATE TABLE IF NOT EXISTS falla_info (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT,
      address TEXT,
      cif TEXT,
      foundation_year INTEGER,
      logo TEXT,
      login_bg TEXT,
      login_bg_type TEXT,
      adult_quota REAL DEFAULT 0,
      child_quota REAL DEFAULT 0,
      local_cost_type TEXT DEFAULT 'rent',
      local_cost_amount REAL DEFAULT 0,
      mortgage_end_date TEXT,
      child_age_limit INTEGER DEFAULT 14,
      exercise_start_date TEXT DEFAULT '2026-03-20',
      exercise_end_date TEXT DEFAULT '2027-03-19'
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT CHECK(type IN ('income', 'expense'))
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      image_url TEXT,
      event_date DATETIME NOT NULL,
      registration_start DATETIME NOT NULL,
      registration_end DATETIME NOT NULL,
      max_attendees INTEGER, -- NULL means no limit
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      created_by INTEGER,
      FOREIGN KEY(created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS event_registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      adult_count INTEGER DEFAULT 1,
      infant_count INTEGER DEFAULT 0,
      total_attendees INTEGER DEFAULT 1,
      registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(event_id, user_id),
      FOREIGN KEY(event_id) REFERENCES events(id),
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT CHECK(type IN ('income', 'expense')),
      category_name TEXT,
      amount REAL,
      date TEXT,
      description TEXT,
      receipt_path TEXT,
      user_id INTEGER,
      status TEXT DEFAULT 'pending',
      metadata TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS user_charges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      concept TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      metadata TEXT,
      date TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS representatives (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      family_member_id TEXT,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      avatar TEXT,
      exercise_year INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT,
      entity_type TEXT,
      entity_id INTEGER,
      old_values TEXT,
      new_values TEXT,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS user_monthly_quotas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      year INTEGER NOT NULL,
      month INTEGER NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'pending', -- 'pending', 'paid', 'exempt'
      verified_at TEXT,
      verified_by INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (verified_by) REFERENCES users(id),
      UNIQUE(user_id, year, month)
    );
  `);

  // Migration for representatives
  try {
    const falla = db.prepare('SELECT exercise_start_date FROM falla_info WHERE id = 1').get() as any;
    const currentYear = falla ? new Date(falla.exercise_start_date).getFullYear() : new Date().getFullYear();
    
    const countResult = db.prepare('SELECT count(*) as count FROM representatives').get() as any;
    if (countResult && countResult.count === 0) {
      const usersWithTitle = db.prepare("SELECT id, full_name, honorary_title, avatar, family_members FROM users WHERE honorary_title IS NOT NULL OR family_members LIKE '%honorary_title%'").all();
      
      usersWithTitle.forEach((u: any) => {
        if (u.honorary_title) {
          db.prepare('INSERT INTO representatives (user_id, name, title, avatar, exercise_year) VALUES (?, ?, ?, ?, ?)')
            .run(u.id, u.full_name, u.honorary_title, u.avatar, currentYear);
        }
        
        const family = JSON.parse(u.family_members || '[]');
        family.forEach((m: any) => {
          if (m.honorary_title) {
            db.prepare('INSERT INTO representatives (family_member_id, name, title, avatar, exercise_year) VALUES (?, ?, ?, ?, ?)')
              .run(m.id, m.name || m.full_name, m.honorary_title, m.avatar || null, currentYear);
          }
        });
      });
    }
  } catch (e) {
    console.warn('Migration skip or fail:', e);
  }

  // Simple migrations
  const migrations = [
    "ALTER TABLE users ADD COLUMN children TEXT DEFAULT '[]'",
    "ALTER TABLE falla_info ADD COLUMN adult_quota REAL DEFAULT 0",
    "ALTER TABLE falla_info ADD COLUMN child_quota REAL DEFAULT 0",
    "ALTER TABLE falla_info ADD COLUMN local_cost_type TEXT DEFAULT 'rent'",
    "ALTER TABLE falla_info ADD COLUMN local_cost_amount REAL DEFAULT 0",
    "ALTER TABLE falla_info ADD COLUMN mortgage_end_date TEXT",
    "ALTER TABLE falla_info ADD COLUMN child_age_limit INTEGER DEFAULT 14",
    "ALTER TABLE falla_info ADD COLUMN exercise_start_date TEXT DEFAULT '2026-03-20'",
    "ALTER TABLE falla_info ADD COLUMN exercise_end_date TEXT DEFAULT '2027-03-19'",
    "ALTER TABLE roles ADD COLUMN can_manage_expenses INTEGER DEFAULT 0",
    "ALTER TABLE transactions ADD COLUMN user_id INTEGER",
    "ALTER TABLE users ADD COLUMN can_manage_expenses INTEGER DEFAULT 0",
    "ALTER TABLE users ADD COLUMN family_members TEXT DEFAULT '[]'",
    "ALTER TABLE users ADD COLUMN avatar TEXT",
    "ALTER TABLE users ADD COLUMN birth_date TEXT",
    "ALTER TABLE users ADD COLUMN registration_date TEXT",
    "ALTER TABLE users ADD COLUMN withdrawal_date TEXT",
    "ALTER TABLE users ADD COLUMN honorary_title TEXT",
    "ALTER TABLE transactions ADD COLUMN status TEXT DEFAULT 'approved'",
    "ALTER TABLE transactions ADD COLUMN verified_at TEXT",
    "CREATE TABLE IF NOT EXISTS user_charges (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, concept TEXT NOT NULL, amount REAL NOT NULL, status TEXT DEFAULT 'pending', date TEXT DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (user_id) REFERENCES users(id))",
    "ALTER TABLE roles ADD COLUMN can_manage_charges INTEGER DEFAULT 0",
    "ALTER TABLE roles ADD COLUMN can_verify_quotas INTEGER DEFAULT 0",
    "ALTER TABLE roles ADD COLUMN can_view_census INTEGER DEFAULT 0",
    "ALTER TABLE audit_logs ADD COLUMN entity_type TEXT",
    "ALTER TABLE audit_logs ADD COLUMN entity_id INTEGER",
    "ALTER TABLE audit_logs ADD COLUMN old_values TEXT",
    "ALTER TABLE audit_logs ADD COLUMN new_values TEXT",
    "CREATE TABLE IF NOT EXISTS user_monthly_quotas (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, year INTEGER NOT NULL, month INTEGER NOT NULL, amount REAL NOT NULL, status TEXT DEFAULT 'pending', verified_at TEXT, verified_by INTEGER, FOREIGN KEY (user_id) REFERENCES users(id), FOREIGN KEY (verified_by) REFERENCES users(id), UNIQUE(user_id, year, month))",
    "ALTER TABLE products ADD COLUMN stock INTEGER DEFAULT NULL",
    "ALTER TABLE products ADD COLUMN start_date TEXT DEFAULT NULL",
    "ALTER TABLE products ADD COLUMN end_date TEXT DEFAULT NULL",
    "ALTER TABLE products ADD COLUMN extras TEXT DEFAULT '[]'",
    "ALTER TABLE products ADD COLUMN images TEXT DEFAULT '[]'",
    "ALTER TABLE transactions ADD COLUMN metadata TEXT",
    "ALTER TABLE user_charges ADD COLUMN metadata TEXT",
    "ALTER TABLE roles ADD COLUMN can_manage_events INTEGER DEFAULT 0"
  ];

  migrations.forEach(m => {
    try {
      db.exec(m);
    } catch (e) {
      // Column probably already exists
    }
  });

  // Initial Data
  const roleCount = (db.prepare('SELECT COUNT(*) as count FROM roles').get() as any).count;
  if (roleCount === 0) {
    db.prepare('INSERT INTO roles (name, permissions) VALUES (?, ?)').run('Administrador', '["all"]');
    db.prepare('INSERT INTO roles (name, permissions) VALUES (?, ?)').run('Usuario', '["read"]');
  }

  const userCount = (db.prepare('SELECT COUNT(*) as count FROM users').get() as any).count;
  if (userCount === 0) {
    const adminHash = bcrypt.hashSync('1234', 10);
    const userHash = bcrypt.hashSync('1234', 10);
    db.prepare('INSERT INTO users (username, password, role_name, must_change_password) VALUES (?, ?, ?, ?)').run('admin', adminHash, 'Administrador', 1);
    db.prepare('INSERT INTO users (username, password, role_name, must_change_password) VALUES (?, ?, ?, ?)').run('user', userHash, 'Usuario', 1);
    
    // Add a mock representative
    const repHash = bcrypt.hashSync('1234', 10);
    const mockRegDate = '2026-03-20T10:00:00Z';
    db.prepare('INSERT INTO users (username, password, full_name, role_name, honorary_title, status, registration_date) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('fm', repHash, 'Marta García', 'Usuario', 'Fallera Mayor', 'active', mockRegDate);
    db.prepare('INSERT INTO users (username, password, full_name, role_name, honorary_title, status, registration_date) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run('presi', repHash, 'Vicent Soler', 'Usuario', 'Presidente', 'active', mockRegDate);
  }

  // Migration: Ensure all users have a registration_date if missing
  db.prepare("UPDATE users SET registration_date = ? WHERE registration_date IS NULL").run(new Date().toISOString());

  const fallaCount = (db.prepare('SELECT COUNT(*) as count FROM falla_info').get() as any).count;
  if (fallaCount === 0) {
    db.prepare('INSERT INTO falla_info (id, name, address, cif, foundation_year) VALUES (?, ?, ?, ?, ?)').run(1, 'Falla Exemple', 'Carrer de la Festa, 1', 'G12345678', 1950);
  }
  
  const categoryCount = (db.prepare('SELECT COUNT(*) as count FROM categories').get() as any).count;
  if (categoryCount === 0) {
    const defaultCategories = [
      { name: 'Cuotas', type: 'income' },
      { name: 'Eventos', type: 'income' },
      { name: 'Subvenciones', type: 'income' },
      { name: 'Patrocinios', type: 'income' },
      { name: 'Monumento', type: 'expense' },
      { name: 'Pirotecnia', type: 'expense' },
      { name: 'Casal', type: 'expense' },
      { name: 'Indumentaria', type: 'expense' }
    ];
    const stmt = db.prepare('INSERT INTO categories (name, type) VALUES (?, ?)');
    defaultCategories.forEach(cat => stmt.run(cat.name, cat.type));
  }
  console.log('Database initialized successfully.');
} catch (err) {
  console.error('CRITICAL ERROR in initDb:', err);
}
}

// Start Server Wrapper
async function startServer() {
  console.log('Initializing application server...');
  try {
    initDb();
  } catch (e) {
    console.error('Initialization error:', e);
  }

  const app = express();
  app.use(express.json({ limit: '50mb' }));
  app.use(cors());

  // --- Auth Middleware ---
  const authenticate = (req: any, res: any, next: any) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Unauthorized' });
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = decoded;
      next();
    } catch (e) {
      res.status(401).json({ error: 'Invalid token' });
    }
  };

  const checkChargeManagement = (req: any, res: any, next: any) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (isAdmin || req.user.can_manage_charges === 1) {
      next();
    } else {
      res.status(403).json({ error: 'No tiene permisos para gestionar cargos extras' });
    }
  };

  const checkCensusView = (req: any, res: any, next: any) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (isAdmin || req.user.can_view_census === 1 || req.user.can_verify_quotas === 1 || req.user.can_manage_charges === 1) {
      next();
    } else {
      res.status(403).json({ error: 'No tiene permisos para ver el censo y gestión de usuarios' });
    }
  };

  const checkQuotaVerification = (req: any, res: any, next: any) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (isAdmin || req.user.can_verify_quotas === 1 || req.user.can_manage_charges === 1) {
      next();
    } else {
      res.status(403).json({ error: 'No tiene permisos para verificar cuotas' });
    }
  };

  const recordLog = (userId: number, action: string, entityType?: string, entityId?: number, oldValues?: any, newValues?: any) => {
    try {
      db.prepare('INSERT INTO audit_logs (user_id, action, entity_type, entity_id, old_values, new_values) VALUES (?, ?, ?, ?, ?, ?)')
        .run(
          userId, 
          action, 
          entityType || null, 
          entityId || null, 
          oldValues ? JSON.stringify(oldValues) : null, 
          newValues ? JSON.stringify(newValues) : null
        );
    } catch (e) {
      console.error('Error recording log:', e);
    }
  };

  const getSetting = (key: string, defaultValue: string = '') => {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as any;
    return row ? row.value : defaultValue;
  };

  const setSetting = (key: string, value: string) => {
    db.prepare('INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)').run(key, value);
  };

  const sendEmail = async (to: string, subject: string, html: string) => {
    const enabled = getSetting('email_enabled', '0') === '1';
    if (!enabled) return;

    try {
      const transporter = nodemailer.createTransport({
        host: getSetting('smtp_host'),
        port: parseInt(getSetting('smtp_port')),
        secure: getSetting('smtp_secure', '0') === '1',
        auth: {
          user: getSetting('smtp_user'),
          pass: getSetting('smtp_pass'),
        },
      });

      await transporter.sendMail({
        from: `"${getSetting('falla_name', 'Falla System')}" <${getSetting('smtp_from')}>`,
        to,
        subject,
        html,
      });
    } catch (error) {
      console.error('Error sending email:', error);
    }
  };

  // --- Async Wrapper ---
  const asyncHandler = (fn: any) => (req: any, res: any, next: any) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

  // --- API Routes ---

  // Auth
  app.post('/api/auth/register', (req, res) => {
    const { username, password, full_name, email, phone, dni, birth_date } = req.body;
    const hash = bcrypt.hashSync(password, 10);
    const now = new Date().toISOString();
    try {
      db.prepare('INSERT INTO users (username, password, full_name, role_name, status, must_change_password, email, phone, dni, birth_date, registration_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(username, hash, full_name, 'Usuario', 'pending', 0, email, phone, dni, birth_date, now);
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: 'El nombre de usuario o DNI ya existe' });
    }
  });

  app.get('/api/auth/me', authenticate, (req: any, res) => {
    try {
      const user = db.prepare(`
        SELECT u.id, u.username, u.full_name, u.dni, u.phone, u.email, u.role_name, u.status, 
               u.must_change_password, u.family_members, u.avatar, u.birth_date, 
               u.registration_date, u.withdrawal_date,
               r.can_manage_charges,
               r.can_verify_quotas,
               r.can_view_census
        FROM users u
        LEFT JOIN roles r ON u.role_name = r.name
        WHERE u.id = ?
      `).get(req.user.id) as any;

      if (!user) return res.status(404).json({ error: 'User not found' });
      
      res.json({ 
        ...user, 
        can_manage_charges: user.can_manage_charges || 0,
        can_verify_quotas: user.can_verify_quotas || 0,
        can_view_census: user.can_view_census || 0,
        family_members: JSON.parse(user.family_members || '[]') 
      });
    } catch (e: any) {
      console.error('Error in /api/auth/me:', e);
      res.status(500).json({ error: 'Error interno del servidor', details: e.message });
    }
  });

  app.put('/api/auth/me', authenticate, (req: any, res) => {
    const { full_name, email, phone, birth_date, avatar, password } = req.body;
    let query = 'UPDATE users SET full_name = ?, email = ?, phone = ?, birth_date = ?, avatar = ?';
    const params = [full_name, email, phone, birth_date, avatar];

    if (password) {
      const hash = bcrypt.hashSync(password, 10);
      query += ', password = ?, must_change_password = 0';
      params.push(hash);
    }

    query += ' WHERE id = ?';
    params.push(req.user.id);

    db.prepare(query).run(...params);
    res.json({ success: true });
  });

  app.post('/api/auth/me/family', authenticate, (req: any, res) => {
    const { name, birth_date, relationship, avatar } = req.body;
    const user = db.prepare('SELECT family_members FROM users WHERE id = ?').get(req.user.id) as any;
    const members = JSON.parse(user.family_members || '[]');
    
    const newMember = {
      id: Math.random().toString(36).substr(2, 9),
      name,
      birth_date,
      relationship,
      avatar: avatar || null,
      status: 'pending',
      rejection_note: null
    };
    
    members.push(newMember);
    db.prepare('UPDATE users SET family_members = ? WHERE id = ?').run(JSON.stringify(members), req.user.id);
    res.json(newMember);
  });

  app.delete('/api/auth/me/family/:memberId', authenticate, (req: any, res) => {
    const user = db.prepare('SELECT family_members FROM users WHERE id = ?').get(req.user.id) as any;
    const members = JSON.parse(user.family_members || '[]');
    const updated = members.filter((m: any) => m.id !== req.params.memberId);
    db.prepare('UPDATE users SET family_members = ? WHERE id = ?').run(JSON.stringify(updated), req.user.id);
    res.json({ success: true });
  });

  app.get('/api/admin/pending-family', authenticate, checkCensusView, (req, res) => {
    const users = db.prepare("SELECT id, full_name, avatar, family_members FROM users WHERE family_members LIKE '%\"status\":\"pending\"%'").all();
    const pending: any[] = [];
    
    users.forEach((u: any) => {
      const members = JSON.parse(u.family_members || '[]');
      members.forEach((m: any) => {
        if (m.status === 'pending') {
          pending.push({
            userId: u.id,
            userName: u.full_name,
            userAvatar: u.avatar,
            member: m
          });
        }
      });
    });
    
    res.json(pending);
  });

  app.post('/api/admin/verify-family', authenticate, checkCensusView, (req: any, res) => {
    const { userId, memberId, status, note } = req.body; // status: 'approved' | 'rejected'
    const user = db.prepare('SELECT family_members FROM users WHERE id = ?').get(userId) as any;
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    const members = JSON.parse(user.family_members || '[]');
    const updated = members.map((m: any) => {
      if (m.id === memberId) {
        return { ...m, status, rejection_note: note || null };
      }
      return m;
    });
    
    db.prepare('UPDATE users SET family_members = ? WHERE id = ?').run(JSON.stringify(updated), userId);
    recordLog(req.user.id, `VERIFY_FAMILY_${status.toUpperCase()}`, 'users', userId, { family_members: user.family_members }, { family_members: JSON.stringify(updated) });
    res.json({ success: true });
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { username, password } = req.body;
      const user = db.prepare(`
        SELECT u.*, 
               r.can_manage_expenses as role_can_manage_expenses,
               r.can_manage_charges as role_can_manage_charges,
               r.can_verify_quotas as role_can_verify_quotas,
               r.can_view_census as role_can_view_census
        FROM users u 
        LEFT JOIN roles r ON u.role_name = r.name
        WHERE u.username = ?
      `).get(username) as any;

      if (!user || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: 'Credenciales inválidas' });
      }
      if (user.status === 'pending') {
        return res.status(401).json({ error: 'Su cuenta está pendiente de aprobación' });
      }
      if (user.status === 'blocked') {
        return res.status(401).json({ error: 'Su cuenta ha sido bloqueada' });
      }
      
      const canManageCharges = user.role_can_manage_charges === 1 ? 1 : 0;
      const canVerifyQuotas = user.role_can_verify_quotas === 1 ? 1 : 0;
      const canViewCensus = user.role_can_view_census === 1 ? 1 : 0;
      
      const token = jwt.sign({ 
        id: user.id, 
        username: user.username, 
        role: user.role_name,
        can_manage_charges: canManageCharges,
        can_verify_quotas: canVerifyQuotas,
        can_view_census: canViewCensus
      }, JWT_SECRET);
      recordLog(user.id, 'LOGIN');
      
      const userToReturn = { 
        ...user, 
        password: '', 
        can_manage_charges: canManageCharges, 
        can_verify_quotas: canVerifyQuotas, 
        can_view_census: canViewCensus,
        family_members: JSON.parse(user.family_members || '[]')
      };
      
      res.json({ token, user: userToReturn });
    } catch (e: any) {
      console.error('Error in /api/auth/login:', e);
      res.status(500).json({ error: 'Error interno del servidor', details: e.message });
    }
  });

  app.post('/api/auth/change-password', authenticate, (req: any, res) => {
    const { newPassword } = req.body;
    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password = ?, must_change_password = 0 WHERE id = ?').run(hash, req.user.id);
    recordLog(req.user.id, 'CHANGE_PASSWORD');
    res.json({ success: true });
  });

  // Falla Info
  app.get('/api/falla', (req, res) => {
    const info = db.prepare('SELECT * FROM falla_info WHERE id = 1').get();
    res.json(info);
  });

  app.put('/api/falla', authenticate, (req: any, res) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (!isAdmin) return res.status(403).json({ error: 'Forbidden' });
    const { 
      name, address, cif, foundation_year, logo, login_bg, login_bg_type,
      adult_quota, child_quota, local_cost_type, local_cost_amount, 
      mortgage_end_date, child_age_limit, exercise_start_date, exercise_end_date 
    } = req.body;
    const oldFalla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    db.prepare(`
      UPDATE falla_info SET 
        name = ?, address = ?, cif = ?, foundation_year = ?, logo = ?, login_bg = ?, login_bg_type = ?,
        adult_quota = ?, child_quota = ?, local_cost_type = ?, local_cost_amount = ?, 
        mortgage_end_date = ?, child_age_limit = ?, exercise_start_date = ?, exercise_end_date = ?
      WHERE id = 1
    `).run(
      name, address, cif, foundation_year, logo, login_bg, login_bg_type,
      adult_quota, child_quota, local_cost_type, local_cost_amount, 
      mortgage_end_date, child_age_limit, exercise_start_date, exercise_end_date
    );

    const newFalla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    recordLog(req.user.id, 'UPDATE_FALLA', 'falla_info', 1, oldFalla, newFalla);
    res.json({ success: true });
  });

  // Email Settings
  app.get('/api/settings/email', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const keys = [
      'email_enabled', 'smtp_host', 'smtp_port', 'smtp_secure', 
      'smtp_user', 'smtp_pass', 'smtp_from',
      'email_notify_events', 'email_notify_quotas', 'email_notify_charges',
      'email_notify_reg_confirm', 'email_notify_new_charge'
    ];
    const settings: any = {};
    keys.forEach(k => {
      settings[k] = getSetting(k);
    });
    res.json(settings);
  });

  app.post('/api/settings/email', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    Object.entries(req.body).forEach(([key, value]) => {
      setSetting(key, String(value));
    });
    recordLog(req.user.id, 'UPDATE_EMAIL_SETTINGS', 'settings');
    res.json({ success: true });
  });

  app.post('/api/settings/email/test', authenticate, async (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { to } = req.body;
    try {
      await sendEmail(to, 'Correo de Prueba - Falla System', '<p>Si recibes esto, la configuración de correo es correcta.</p>');
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: e.message });
    }
  });

  // Users
  app.get('/api/users', authenticate, checkCensusView, (req: any, res) => {
    const users = db.prepare('SELECT id, username, full_name, dni, phone, email, role_name, status, must_change_password, family_members, avatar, birth_date, registration_date, withdrawal_date FROM users').all();
    const parsedUsers = users.map((u: any) => ({
      ...u,
      family_members: JSON.parse(u.family_members || '[]')
    }));
    res.json(parsedUsers);
  });

  const isValidDNI = (dni: string) => {
    if (!dni) return true; // Assuming DNI is optional
    const dniRegex = /^[0-9]{8}[TRWAGMYFPDXBNJZSQVHLCKE]$/i;
    if (!dniRegex.test(dni)) return false;
    
    const number = parseInt(dni.slice(0, 8), 10);
    const letter = dni.slice(8).toUpperCase();
    const sequence = "TRWAGMYFPDXBNJZSQVHLCKE";
    const expectedLetter = sequence[number % 23];
    
    return letter === expectedLetter;
  };

  app.post('/api/users', authenticate, checkCensusView, (req: any, res) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (!isAdmin) return res.status(403).json({ error: 'Forbidden' });
    const { username, password, full_name, dni, phone, email, role_name, family_members, birth_date, registration_date, linked_from_user_id, linked_from_member_id, honorary_title } = req.body;
    
    if (dni && !isValidDNI(dni)) {
      return res.status(400).json({ error: 'El DNI no es válido' });
    }

    if (dni) {
      const existingDni = db.prepare('SELECT id FROM users WHERE dni = ?').get(dni);
      if (existingDni) {
        return res.status(400).json({ error: 'Ya existe un usuario con este DNI' });
      }
    }

    const hash = bcrypt.hashSync(password || '1234', 10);
    const now = registration_date || new Date().toISOString();
    try {
      const result = db.prepare('INSERT INTO users (username, password, full_name, dni, phone, email, role_name, must_change_password, family_members, birth_date, registration_date, honorary_title) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)')
        .run(username, hash, full_name, dni, phone, email, role_name, JSON.stringify(family_members || []), birth_date, now, honorary_title || null);
      
      const newUserId = result.lastInsertRowid;

      // Handle linking if promoted from family
      if (linked_from_user_id && linked_from_member_id) {
        const parent = db.prepare('SELECT family_members FROM users WHERE id = ?').get(linked_from_user_id) as any;
        if (parent) {
          const members = JSON.parse(parent.family_members || '[]');
          const updated = members.map((m: any) => {
            if (m.id === linked_from_member_id) {
              return { ...m, linked_user_id: newUserId };
            }
            return m;
          });
          db.prepare('UPDATE users SET family_members = ? WHERE id = ?').run(JSON.stringify(updated), linked_from_user_id);
        }
      }

      recordLog(req.user.id, 'ADD_USER');
      res.json({ success: true, id: newUserId });
    } catch (e: any) {
      console.error(e);
      res.status(400).json({ error: 'El usuario ya existe' });
    }
  });

  app.put('/api/users/:id', authenticate, checkCensusView, (req: any, res) => {
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (!isAdmin) return res.status(403).json({ error: 'Forbidden' });
    const { full_name, role_name, status, dni, phone, email, family_members, birth_date, registration_date, withdrawal_date, honorary_title } = req.body;
    
    if (dni && !isValidDNI(dni)) {
      return res.status(400).json({ error: 'El DNI no es válido' });
    }

    if (dni) {
      const existingDni = db.prepare('SELECT id FROM users WHERE dni = ? AND id != ?').get(dni, req.params.id);
      if (existingDni) {
        return res.status(400).json({ error: 'Ya existe un usuario con este DNI' });
      }
    }

    const oldUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as any;

    // Auto-update withdrawal_date if status changes to blocked/inactive
    let currentWithdrawal = withdrawal_date;
    if (status === 'blocked' && !withdrawal_date) {
      currentWithdrawal = new Date().toISOString();
    } else if (status === 'active') {
      currentWithdrawal = null;
    }

    db.prepare('UPDATE users SET full_name = ?, role_name = ?, status = ?, dni = ?, phone = ?, email = ?, family_members = ?, birth_date = ?, registration_date = ?, withdrawal_date = ?, honorary_title = ? WHERE id = ?')
      .run(full_name, role_name, status, dni, phone, email, JSON.stringify(family_members || []), birth_date, registration_date, currentWithdrawal, honorary_title || null, req.params.id);
    
    const newUser = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id) as any;
    recordLog(req.user.id, 'UPDATE_USER', 'users', parseInt(req.params.id), oldUser, newUser);
    res.json({ success: true });
  });

  app.delete('/api/users/:id', authenticate, checkCensusView, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
    recordLog(req.user.id, 'DELETE_USER');
    res.json({ success: true });
  });

  app.get('/api/representatives/history', authenticate, (req, res) => {
    const history = db.prepare('SELECT DISTINCT exercise_year FROM representatives ORDER BY exercise_year DESC').all();
    res.json(history.map((h: any) => h.exercise_year));
  });

  app.get('/api/representatives/year/:year', authenticate, (req, res) => {
    const year = parseInt(req.params.year);
    let reps = db.prepare('SELECT * FROM representatives WHERE exercise_year = ?').all(year);
    
    // If no reps found for current year, check legacy data if it's the current exercise
    if (reps.length === 0) {
      const info = db.prepare('SELECT exercise_start_date FROM falla_info WHERE id = 1').get() as any;
      const currentExerciseYear = info ? new Date(info.exercise_start_date).getFullYear() : new Date().getFullYear();
      
      if (year === currentExerciseYear) {
        const users = db.prepare("SELECT id, full_name, honorary_title, avatar, family_members FROM users WHERE honorary_title IS NOT NULL OR family_members LIKE '%honorary_title%'").all();
        const legacyReps: any[] = [];
        
        users.forEach((u: any) => {
          if (u.honorary_title) {
            legacyReps.push({
              id: `u-${u.id}`,
              name: u.full_name,
              title: u.honorary_title,
              avatar: u.avatar,
              exercise_year: year
            });
          }
          
          const family = JSON.parse(u.family_members || '[]');
          family.forEach((m: any) => {
            if (m.honorary_title) {
              legacyReps.push({
                id: `m-${m.id}`,
                name: m.name || m.full_name,
                title: m.honorary_title,
                avatar: m.avatar || null,
                exercise_year: year
              });
            }
          });
        });
        reps = legacyReps;
      }
    }
    
    res.json(reps);
  });

  app.post('/api/representatives', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { user_id, family_member_id, name, title, avatar, exercise_year } = req.body;
    const result = db.prepare('INSERT INTO representatives (user_id, family_member_id, name, title, avatar, exercise_year) VALUES (?, ?, ?, ?, ?, ?)')
      .run(user_id || null, family_member_id || null, name, title, avatar || null, exercise_year);
    res.json({ id: result.lastInsertRowid });
  });

  app.delete('/api/representatives/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    db.prepare('DELETE FROM representatives WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  app.get('/api/representatives', authenticate, (req, res) => {
    const info = db.prepare('SELECT exercise_start_date FROM falla_info WHERE id = 1').get() as any;
    const currentYear = info ? new Date(info.exercise_start_date).getFullYear() : new Date().getFullYear();
    
    let reps = db.prepare('SELECT * FROM representatives WHERE exercise_year = ?').all(currentYear);
    
    if (reps.length === 0) {
      // Fallback to searching in users (legacy/un-migrated data)
      const users = db.prepare("SELECT id, full_name, honorary_title, avatar, family_members FROM users WHERE honorary_title IS NOT NULL OR family_members LIKE '%honorary_title%'").all();
      const legacyReps: any[] = [];
      
      users.forEach((u: any) => {
        if (u.honorary_title) {
          legacyReps.push({
            id: `u-${u.id}`,
            name: u.full_name,
            title: u.honorary_title,
            avatar: u.avatar,
            exercise_year: currentYear
          });
        }
        
        const members = JSON.parse(u.family_members || '[]');
        members.forEach((m: any) => {
          if (m.honorary_title) {
            legacyReps.push({
              id: `f-${m.id}`,
              name: m.name || m.full_name,
              title: m.honorary_title,
              avatar: m.avatar || null,
              exercise_year: currentYear
            });
          }
        });
      });
      return res.json(legacyReps);
    }
    
    res.json(reps);
  });

  // Roles
  app.get('/api/roles', authenticate, (req, res) => {
    const roles = db.prepare('SELECT * FROM roles').all();
    res.json(roles);
  });

  // Categories
  app.get('/api/categories', (req, res) => {
    const categories = db.prepare('SELECT * FROM categories').all();
    res.json(categories);
  });

  app.post('/api/categories', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { name, type } = req.body;
    const result = db.prepare('INSERT INTO categories (name, type) VALUES (?, ?)').run(name, type);
    res.json({ id: result.lastInsertRowid, name, type });
  });

  app.put('/api/categories/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { name, type } = req.body;
    db.prepare('UPDATE categories SET name = ?, type = ? WHERE id = ?').run(name, type, req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/categories/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    db.prepare('DELETE FROM categories WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  app.post('/api/roles', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { name, permissions, can_manage_expenses, can_manage_charges, can_verify_quotas, can_view_census, can_manage_events } = req.body;
    try {
      db.prepare('INSERT INTO roles (name, permissions, can_manage_expenses, can_manage_charges, can_verify_quotas, can_view_census, can_manage_events) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(name, JSON.stringify(permissions || []), can_manage_expenses ? 1 : 0, can_manage_charges ? 1 : 0, can_verify_quotas ? 1 : 0, can_view_census ? 1 : 0, can_manage_events ? 1 : 0);
      res.json({ success: true });
    } catch (e: any) {
      res.status(400).json({ error: 'El rol ya existe' });
    }
  });

  app.put('/api/roles/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const { name, permissions, can_manage_expenses, can_manage_charges, can_verify_quotas, can_view_census, can_manage_events } = req.body;
    const oldRole = db.prepare('SELECT * FROM roles WHERE id = ?').get(req.params.id) as any;
    
    db.prepare('UPDATE roles SET name = ?, permissions = ?, can_manage_expenses = ?, can_manage_charges = ?, can_verify_quotas = ?, can_view_census = ?, can_manage_events = ? WHERE id = ?')
      .run(name, JSON.stringify(permissions || []), can_manage_expenses ? 1 : 0, can_manage_charges ? 1 : 0, can_verify_quotas ? 1 : 0, can_view_census ? 1 : 0, can_manage_events ? 1 : 0, req.params.id);
    
    const newRole = db.prepare('SELECT * FROM roles WHERE id = ?').get(req.params.id) as any;
    recordLog(req.user.id, 'UPDATE_ROLE', 'roles', parseInt(req.params.id), oldRole, newRole);
    res.json({ success: true });
  });

  // Events API
  app.get('/api/events', authenticate, (req, res) => {
    const events = db.prepare(`
      SELECT e.*, 
             COALESCE(SUM(r.total_attendees), 0) as current_attendees,
             COALESCE(SUM(r.adult_count), 0) as total_adults,
             COALESCE(SUM(r.infant_count), 0) as total_infants
      FROM events e
      LEFT JOIN event_registrations r ON e.id = r.event_id
      GROUP BY e.id
      ORDER BY e.event_date ASC
    `).all();
    res.json(events);
  });

  app.get('/api/events/:id/registrations', authenticate, (req: any, res) => {
    const registrations = db.prepare(`
      SELECT r.*, u.full_name, u.username
      FROM event_registrations r
      JOIN users u ON r.user_id = u.id
      WHERE r.event_id = ?
    `).all(req.params.id);
    res.json(registrations);
  });

  app.post('/api/events', authenticate, (req: any, res) => {
    const role = db.prepare('SELECT can_manage_events FROM roles WHERE name = ?').get(req.user.role) as any;
    if (!role?.can_manage_events && req.user.role !== 'Administrador') {
      return res.status(403).json({ error: 'No tienes permiso para crear eventos' });
    }
    const { title, description, image_url, event_date, registration_start, registration_end, max_attendees } = req.body;
    const result = db.prepare(`
      INSERT INTO events (title, description, image_url, event_date, registration_start, registration_end, max_attendees, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(title, description, image_url, event_date, registration_start, registration_end, max_attendees, req.user.id);
    
    recordLog(req.user.id, `Creó el evento: ${title}`, 'events', Number(result.lastInsertRowid), null, req.body);
    
    // Notify users
    if (getSetting('email_notify_events') === '1') {
      const activeUsers = db.prepare("SELECT email FROM users WHERE status = 'active' AND email IS NOT NULL AND email != ''").all() as any[];
      activeUsers.forEach(u => {
        sendEmail(u.email, `Nuevo Evento: ${title}`, `
          <h2>¡Nuevo evento en la Falla!</h2>
          <p>Se ha creado un nuevo evento: <strong>${title}</strong></p>
          <p>Fecha: ${event_date}</p>
          <p>${description}</p>
          <a href="${process.env.APP_URL || ''}/eventos">Ver detalles e inscribirse</a>
        `);
      });
    }

    res.json({ id: result.lastInsertRowid });
  });

  app.delete('/api/events/:id', authenticate, (req: any, res) => {
    const role = db.prepare('SELECT can_manage_events FROM roles WHERE name = ?').get(req.user.role) as any;
    if (!role?.can_manage_events && req.user.role !== 'Administrador') {
      return res.status(403).json({ error: 'No tienes permiso para eliminar eventos' });
    }
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
    db.prepare('DELETE FROM event_registrations WHERE event_id = ?').run(req.params.id);
    db.prepare('DELETE FROM events WHERE id = ?').run(req.params.id);
    recordLog(req.user.id, `Eliminó el evento: ${event?.title}`, 'events', req.params.id, event, null);
    res.json({ success: true });
  });

  app.put('/api/events/:id', authenticate, (req: any, res) => {
    const role = db.prepare('SELECT can_manage_events FROM roles WHERE name = ?').get(req.user.role) as any;
    if (!role?.can_manage_events && req.user.role !== 'Administrador') {
      return res.status(403).json({ error: 'No tienes permiso para editar eventos' });
    }

    const { title, description, image_url, event_date, registration_start, registration_end, max_attendees } = req.body;
    const oldEvent = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
    
    if (!oldEvent) return res.status(404).json({ error: 'Evento no encontrado' });

    // Check if event has passed
    if (new Date(oldEvent.event_date) < new Date()) {
      return res.status(400).json({ error: 'No se puede editar un evento que ya ha pasado' });
    }

    db.prepare(`
      UPDATE events 
      SET title = ?, description = ?, image_url = ?, event_date = ?, registration_start = ?, registration_end = ?, max_attendees = ?
      WHERE id = ?
    `).run(title, description, image_url, event_date, registration_start, registration_end, max_attendees, req.params.id);

    const updatedEvent = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id);
    recordLog(req.user.id, `Actualizó el evento: ${title}`, 'events', parseInt(req.params.id), oldEvent, updatedEvent);
    
    res.json({ success: true });
  });

  app.post('/api/events/:id/register', authenticate, (req: any, res) => {
    const { adult_count, infant_count } = req.body;
    const event_id = req.params.id;
    const user_id = req.user.id;
    const total = Number(adult_count) + Number(infant_count);

    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(event_id) as any;
    if (!event) return res.status(404).json({ error: 'Evento no encontrado' });

    // Validate family limits
    const user = db.prepare('SELECT birth_date, family_members FROM users WHERE id = ?').get(user_id) as any;
    const falla = db.prepare('SELECT child_age_limit FROM falla_info WHERE id = 1').get() as any;
    const childAgeLimit = falla?.child_age_limit || 14;
    const family = JSON.parse(user.family_members || '[]');
    
    const calculateAge = (bdate: string | null) => {
      if (!bdate) return null;
      const bday = new Date(bdate);
      const now = new Date();
      let age = now.getFullYear() - bday.getFullYear();
      const m = now.getMonth() - bday.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < bday.getDate())) {
        age--;
      }
      return age;
    };

    let maxAdults = 1; // The user themselves
    let maxInfants = 0;

    family.forEach((m: any) => {
      if (m.status === 'approved') {
        const age = calculateAge(m.birth_date);
        if (age === null || age >= childAgeLimit) {
          maxAdults++;
        } else {
          maxInfants++;
        }
      }
    });

    if (adult_count > maxAdults || infant_count > maxInfants) {
      return res.status(400).json({ 
        error: `Inscripción excede el número de miembros aprobados. Máximo permitido: ${maxAdults} adultos y ${maxInfants} infantiles.` 
      });
    }

    const now = new Date().toISOString();
    if (now < event.registration_start || now > event.registration_end) {
      return res.status(400).json({ error: 'El periodo de inscripción no está activo' });
    }

    if (event.max_attendees) {
      const current = db.prepare('SELECT SUM(total_attendees) as total FROM event_registrations WHERE event_id = ?').get(event_id) as any;
      if ((current.total || 0) + total > event.max_attendees) {
        return res.status(400).json({ error: 'No hay suficientes plazas disponibles' });
      }
    }

    try {
      db.prepare(`
        INSERT INTO event_registrations (event_id, user_id, adult_count, infant_count, total_attendees)
        VALUES (?, ?, ?, ?, ?)
      `).run(event_id, user_id, adult_count, infant_count, total);
      
      recordLog(req.user.id, `Se inscribió al evento: ${event.title} (${total} personas)`, 'event_registrations', null, null, req.body);
      
      // Notify user of registration confirmation
      if (getSetting('email_notify_reg_confirm') === '1') {
        sendEmail(req.user.email, `Confirmación de Inscripción: ${event.title}`, `
          <h2>¡Inscripción Confirmada!</h2>
          <p>Te has inscrito correctamente al evento: <strong>${event.title}</strong></p>
          <p>Detalles de asistentes:</p>
          <ul>
            <li>Adultos: ${adult_count}</li>
            <li>Infantiles: ${infant_count}</li>
          </ul>
          <p>Total: ${total} personas.</p>
          <p>Fecha del evento: ${event.event_date}</p>
        `);
      }

      res.json({ success: true });
    } catch (e) {
      res.status(400).json({ error: 'Ya estás inscrito en este evento' });
    }
  });

  app.delete('/api/events/:id/register', authenticate, (req: any, res) => {
    const event = db.prepare('SELECT * FROM events WHERE id = ?').get(req.params.id) as any;
    db.prepare('DELETE FROM event_registrations WHERE event_id = ? AND user_id = ?').run(req.params.id, req.user.id);
    recordLog(req.user.id, `Canceló inscripción al evento: ${event?.title}`, 'event_registrations', null, null, null);
    res.json({ success: true });
  });

  app.delete('/api/roles/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    db.prepare('DELETE FROM roles WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  // Transactions
  app.get('/api/transactions', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') {
      return res.status(403).json({ error: 'Solo los administradores pueden ver los movimientos de caja' });
    }
    const transactions = db.prepare(`
      SELECT t.*, u.full_name, u.username
      FROM transactions t 
      LEFT JOIN users u ON t.user_id = u.id 
      ORDER BY t.date DESC
    `).all();
    res.json(transactions);
  });

  app.get('/api/audit-logs', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Forbidden' });
    const logs = db.prepare(`
      SELECT l.*, u.username, u.full_name 
      FROM audit_logs l 
      LEFT JOIN users u ON l.user_id = u.id 
      ORDER BY l.timestamp DESC 
      LIMIT 1000
    `).all();
    res.json(logs);
  });

  app.get('/api/quotas', authenticate, checkQuotaVerification, (req, res) => {
    const falla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    const exerciseStart = new Date(falla.exercise_start_date || '2025-03-20');
    const now = new Date();
    
    // Calculate months to show (from system start 2025 to now)
    const months = [];
    let current = new Date(2025, 0, 1); // Start from Jan 2025
    while (current <= now) {
      months.push({
        year: current.getFullYear(),
        month: current.getMonth() + 1
      });
      current.setMonth(current.getMonth() + 1);
    }

    const users = db.prepare(`
      SELECT u.id, u.full_name, u.family_members, u.birth_date, u.registration_date
      FROM users u 
      WHERE u.status = 'active' 
      AND u.username != 'admin' 
      AND u.role_name != 'Administrador'
    `).all() as any[];
    const verifiedQuotas = db.prepare("SELECT * FROM user_monthly_quotas").all() as any[];

    const result = users.map(u => {
      const userQuotas = verifiedQuotas.filter(q => q.user_id === u.id);
      
      const breakdown = {
        main_user: { name: u.full_name, amount: falla.adult_quota || 0, type: 'adult' },
        family_members: [] as any[]
      };

      let monthlyAmount = (falla.adult_quota || 0);
      const members = JSON.parse(u.family_members || '[]');
      members.forEach((m: any) => {
        if (m.status !== 'approved' || m.linked_user_id) return;
        
        let memberAmount = 0;
        let type = 'adult';
        
        if (!m.birth_date) { 
          memberAmount = (falla.adult_quota || 0);
          monthlyAmount += memberAmount;
        } else {
          const bday = new Date(m.birth_date);
          let age = exerciseStart.getFullYear() - bday.getFullYear();
          if (exerciseStart.getMonth() < bday.getMonth() || (exerciseStart.getMonth() === bday.getMonth() && exerciseStart.getDate() < bday.getDate())) {
            age--;
          }
          const isChild = age < (falla.child_age_limit || 14);
          memberAmount = isChild ? (falla.child_quota || 0) : (falla.adult_quota || 0);
          type = isChild ? 'child' : 'adult';
          monthlyAmount += memberAmount;
        }

        breakdown.family_members.push({
          name: m.full_name,
          amount: memberAmount,
          type: type
        });
      });

      // For previous history, only include if they exist in the database (paid or exempt)
      const previousHistory = userQuotas
        .filter(vq => {
          const vqDate = new Date(vq.year, vq.month - 1, 1);
          return vqDate < exerciseStart;
        })
        .map(vq => ({
          year: vq.year,
          month: vq.month,
          status: vq.status,
          verified_at: vq.verified_at,
          amount: vq.amount,
          breakdown: [] // Previous records don't strictly need current breakdown calculation
        }));

      const exerciseHistory = months.map(m => {
        const found = userQuotas.find(vq => vq.year === m.year && vq.month === m.month);
        return {
          ...m,
          status: found ? found.status : 'pending',
          verified_at: found ? found.verified_at : null,
          amount: found ? found.amount : monthlyAmount,
          breakdown: found ? [] : breakdown // Only show breakdown for pending items in current exercise
        };
      });

      return {
        id: u.id,
        full_name: u.full_name,
        history: [...previousHistory, ...exerciseHistory].sort((a, b) => {
          if (a.year !== b.year) return a.year - b.year;
          return a.month - b.month;
        })
      };
    });

    res.json({ months, users: result });
  });

  app.post('/api/quotas/verify', authenticate, checkQuotaVerification, (req: any, res) => {
    const { user_id, year, month, amount, status = 'paid' } = req.body;
    try {
      const result = db.prepare(`
        INSERT INTO user_monthly_quotas (user_id, year, month, amount, status, verified_at, verified_by)
        VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
      `).run(user_id, year, month, amount, status, req.user.id);

      const quotaId = Number(result.lastInsertRowid);
      
      // Notify user
      if (getSetting('email_notify_quotas') === '1' && status === 'paid') {
        const userEmailRow = db.prepare('SELECT email FROM users WHERE id = ?').get(user_id) as any;
        if (userEmailRow?.email) {
          const monthNames = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
          sendEmail(userEmailRow.email, `Cuota Verificada: ${monthNames[month - 1]} ${year}`, `
            <h2>Cuota Recibida</h2>
            <p>Se ha verificado el pago de tu cuota de <strong>${monthNames[month - 1]} de ${year}</strong>.</p>
            <p>Importe: ${amount}€</p>
            <p>Gracias por estar al día.</p>
          `);
        }
      }

      const inserted = db.prepare("SELECT * FROM user_monthly_quotas WHERE id = ?").get(quotaId);
      
      // Only create a transaction if it was actually paid
      if (status === 'paid') {
        const user = db.prepare("SELECT full_name, family_members, birth_date FROM users WHERE id = ?").get(user_id) as any;
        let metadata = null;
        if (user && user.family_members) {
          const falla = db.prepare('SELECT adult_quota, child_quota, child_age_limit, exercise_start_date FROM falla_info WHERE id = 1').get() as any;
          const exerciseStart = new Date(falla.exercise_start_date || '2025-03-20');
          const families = JSON.parse(user.family_members);
          const approved = families.filter((f: any) => f.status === 'approved' && !f.linked_user_id);
          
          if (approved.length > 0) {
            const beneficiaries = [];
            
            // Add head
            beneficiaries.push({ name: user.full_name, type: 'head', amount: falla.adult_quota || 0 });
            
            // Add family members with logic
            approved.forEach((m: any) => {
              let memberAmount = (falla.adult_quota || 0);
              let type = 'adult';
              
              if (m.birth_date) {
                const bday = new Date(m.birth_date);
                let age = exerciseStart.getFullYear() - bday.getFullYear();
                if (exerciseStart.getMonth() < bday.getMonth() || (exerciseStart.getMonth() === bday.getMonth() && exerciseStart.getDate() < bday.getDate())) {
                  age--;
                }
                const isChild = age < (falla.child_age_limit || 14);
                memberAmount = isChild ? (falla.child_quota || 0) : (falla.adult_quota || 0);
                type = isChild ? 'child' : 'adult';
              }
              
              beneficiaries.push({ name: m.name || m.full_name, type: 'family', amount: memberAmount, detailType: type });
            });
            
            metadata = JSON.stringify({ beneficiaries });
          }
        }

        db.prepare('INSERT INTO transactions (type, category_name, amount, date, description, user_id, status, verified_at, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)')
          .run('income', 'Cuotas', amount, new Date().toISOString().split('T')[0], `Cuota Mensual: ${month}/${year} (Auto)`, user_id, 'approved', metadata);
      }

      const actionText = status === 'exempt' ? 'Eximio' : 'Verificó';
      const targetUser = db.prepare("SELECT full_name, username FROM users WHERE id = ?").get(user_id) as any;
      const targetName = targetUser ? (targetUser.full_name || targetUser.username) : user_id;
      
      recordLog(req.user.id, `${actionText} pago cuota usuario ${targetName}: ${month}/${year}`, 'user_monthly_quotas', quotaId, null, inserted);

      res.json({ success: true });
    } catch (e: any) {
      if (e.message && e.message.includes('UNIQUE constraint failed')) {
        return res.status(400).json({ error: 'Aquesta quota ja ha estat verificada anteriorment' });
      }
      res.status(400).json({ error: 'Error al verificar la quota: ' + e.message });
    }
  });

  app.post('/api/quotas/unverify', authenticate, checkQuotaVerification, (req: any, res) => {
    const { user_id, year, month } = req.body;
    
    // Check if there is a posterior month verified
    const posterior = db.prepare(`
      SELECT * FROM user_monthly_quotas 
      WHERE user_id = ? AND (year > ? OR (year = ? AND month > ?))
      AND status = 'paid'
      LIMIT 1
    `).get(user_id, year, year, month);

    if (posterior) {
      return res.status(400).json({ error: 'No es pot desverificar si hi ha pagaments posteriors verificats' });
    }

    const old = db.prepare('SELECT * FROM user_monthly_quotas WHERE user_id = ? AND year = ? AND month = ?').get(user_id, year, month) as any;
    if (old) {
      if (old.verified_at) {
        const verifiedAt = new Date(old.verified_at);
        const now = new Date();
        const diffHours = (now.getTime() - verifiedAt.getTime()) / (1000 * 60 * 60);
        if (diffHours > 48) {
          return res.status(400).json({ error: 'No es pot desverificar passades 48h de la seva verificació' });
        }
      }

      // Remove corresponding transaction as well
      db.prepare("DELETE FROM transactions WHERE type = 'income' AND user_id = ? AND description = ?")
        .run(user_id, `Cuota Mensual: ${month}/${year} (Auto)`);
        
      db.prepare('DELETE FROM user_monthly_quotas WHERE id = ?').run(old.id);
      const targetUser = db.prepare("SELECT full_name, username FROM users WHERE id = ?").get(user_id) as any;
      const targetName = targetUser ? (targetUser.full_name || targetUser.username) : user_id;
      recordLog(req.user.id, `Desverificó pago cuota usuario ${targetName}: ${month}/${year}`, 'user_monthly_quotas', old.id, old, null);
    }
    
    res.json({ success: true });
  });

  app.get('/api/users/balances', authenticate, (req: any, res, next) => {
    if (req.user.role === 'Administrador' || req.user.can_manage_expenses === 1) {
      next();
    } else {
      res.status(403).json({ error: 'No tiene permisos para ver los saldos de usuarios' });
    }
  }, (req, res) => {
    const falla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    const exerciseStart = new Date(falla.exercise_start_date || '2025-03-20');
    const now = new Date();
    
    // Months of current exercise elapsed
    const totalMonths = (now.getFullYear() - exerciseStart.getFullYear()) * 12 + (now.getMonth() - exerciseStart.getMonth()) + 1;
    const monthsElapsed = Math.max(1, Math.min(12, totalMonths));

    const users = db.prepare(`
      SELECT u.id, u.username, u.full_name, u.family_members, u.birth_date, u.role_name
      FROM users u 
      WHERE u.status = 'active' AND u.username != 'admin'
    `).all() as any[];

    const balances = users.map(u => {
      // 1. Quota calculation
      let monthlyQuota = 0;
      const members = JSON.parse(u.family_members || '[]');

      // Administrators don't pay monthly quotas (themselves or their family)
      if (u.role_name !== 'Administrador') {
        let uAge = 30;
        if (u.birth_date) {
          const b = new Date(u.birth_date);
          uAge = exerciseStart.getFullYear() - b.getFullYear();
          if (exerciseStart.getMonth() < b.getMonth() || (exerciseStart.getMonth() === b.getMonth() && exerciseStart.getDate() < b.getDate())) {
            uAge--;
          }
        }
        monthlyQuota = (uAge < (falla.child_age_limit || 14) ? (falla.child_quota || 0) : (falla.adult_quota || 0));
        
        members.forEach((m: any) => {
          if (m.status !== 'approved' || m.linked_user_id) return;
          if (!m.birth_date) {
             monthlyQuota += (falla.adult_quota || 0);
             return;
          }
          const bday = new Date(m.birth_date);
          let age = exerciseStart.getFullYear() - bday.getFullYear();
          if (exerciseStart.getMonth() < bday.getMonth() || (exerciseStart.getMonth() === bday.getMonth() && exerciseStart.getDate() < bday.getDate())) {
            age--;
          }
          monthlyQuota += age < (falla.child_age_limit || 14) ? (falla.child_quota || 0) : (falla.adult_quota || 0);
        });
      }

      const totalQuotaDebt = monthlyQuota * monthsElapsed;

      // 2. Paid Quotas from verification
      const paidQuotas = db.prepare("SELECT SUM(amount) as sum FROM user_monthly_quotas WHERE user_id = ? AND status = 'paid'").get(u.id) as any;
      const totalPaidQuotas = paidQuotas?.sum || 0;

      // 3. Paid transactions (other income, excluding quotas if they were manually added as transactions)
      // Actually, let's just sum all income transactions as before, but maybe the user wants quotas handled ONLY through verification?
      // "el usuairo que ha de verificar los pagos ha de tener un menú con todos los cobros pendientes... verificando con un check"
      // This suggests verification is the primary way to mark quotas as paid.
      const paidOther = db.prepare("SELECT SUM(amount) as sum FROM transactions WHERE user_id = ? AND type = 'income' AND status = 'approved' AND category_name != 'Cuota'").get(u.id) as any;
      const totalPaidOther = paidOther?.sum || 0;

      // 4. User Charges (extra concepts)
      const charges = db.prepare("SELECT SUM(amount) as sum FROM user_charges WHERE user_id = ? AND status = 'approved'").get(u.id) as any;
      const totalExtraCharges = charges?.sum || 0;

      const debt = totalQuotaDebt + totalExtraCharges - (totalPaidQuotas + totalPaidOther);

      return {
        id: u.id,
        user_id: u.id,
        username: u.username,
        full_name: u.full_name,
        total_paid: totalPaidQuotas + totalPaidOther,
        total_charges: totalQuotaDebt + totalExtraCharges,
        debt: Math.max(0, debt)
      };
    });

    res.json(balances);
  });

  app.post('/api/user-charges', authenticate, checkChargeManagement, (req: any, res) => {
    const { user_ids, concept, amount, family_member_ids, apply_to_all, include_families } = req.body;
    
    let targetUserIds = user_ids || [];
    
    if (apply_to_all) {
      const allUsers = db.prepare("SELECT id FROM users WHERE status = 'active'").all() as any[];
      targetUserIds = allUsers.map(u => u.id);
    }

    if (!targetUserIds || !Array.isArray(targetUserIds) || (targetUserIds.length === 0 && !apply_to_all)) {
      return res.status(400).json({ error: 'Faltan destinatarios para el cargo' });
    }
    
    const stmt = db.prepare("INSERT INTO user_charges (user_id, concept, amount, status, metadata) VALUES (?, ?, ?, 'pending', ?)");
    
    db.transaction(() => {
      for (const id of targetUserIds) {
        let multiplier = 1;
        let beneficiaries = [];
        
        const user = db.prepare("SELECT full_name, family_members FROM users WHERE id = ?").get(id) as any;
        if (user) {
          beneficiaries.push({ name: user.full_name, type: 'head', amount: amount });
          
          if (include_families) {
            const families = JSON.parse(user.family_members || '[]');
            const approvedFamilies = families.filter((f: any) => f.status === 'approved');
            multiplier = 1 + approvedFamilies.length;
            beneficiaries.push(...approvedFamilies.map((f: any) => ({ name: f.name, type: 'family', amount: amount })));
          } else if (family_member_ids && Array.isArray(family_member_ids) && targetUserIds.length === 1) {
            const families = JSON.parse(user.family_members || '[]');
            const selected = families.filter((f: any) => family_member_ids.includes(f.id));
            multiplier = 1 + selected.length;
            beneficiaries.push(...selected.map((f: any) => ({ name: f.name, type: 'family', amount: amount })));
          }
        }
        
        const totalAmount = amount * multiplier;
        const metadata = beneficiaries.length > 1 ? JSON.stringify({ beneficiaries }) : null;
        const result = stmt.run(id, concept, totalAmount, metadata);
        const targetName = user ? (user.full_name || user.username) : id;
        recordLog(req.user.id, `Creó cargo extra: ${concept} (${totalAmount}€, multiplicador x${multiplier}) para usuario ${targetName}`, 'user_charges', Number(result.lastInsertRowid), null, { user_id: id, concept, amount: totalAmount, status: 'pending', metadata });
        
        // Notify user of new charge
        if (getSetting('email_notify_new_charge') === '1') {
          const userEmailRow = db.prepare('SELECT email FROM users WHERE id = ?').get(id) as any;
          if (userEmailRow?.email) {
            sendEmail(userEmailRow.email, `Nuevo Cargo Asignado: ${concept}`, `
              <h2>Nuevo Cargo Extra</h2>
              <p>Se ha asignado un nuevo cargo a tu nombre:</p>
              <p><strong>Concepto:</strong> ${concept}</p>
              <p><strong>Importe:</strong> ${totalAmount}€</p>
              <p>Puedes revisarlo en tu perfil de usuario.</p>
              <p>Gracias por tu colaboración.</p>
            `);
          }
        }
      }
    })();
    
    res.json({ success: true });
  });

  app.put('/api/user-charges/:id', authenticate, checkChargeManagement, (req: any, res) => {
    const { concept, amount } = req.body;
    const chargeId = req.params.id;
    
    const charge = db.prepare('SELECT * FROM user_charges WHERE id = ?').get(chargeId) as any;
    if (!charge) return res.status(404).json({ error: 'Cargo no encontrado' });
    if (charge.status === 'approved') return res.status(400).json({ error: 'No se puede editar un cargo ya aprobado' });
    
    db.prepare('UPDATE user_charges SET concept = ?, amount = ? WHERE id = ?').run(concept, amount, chargeId);
    const updated = db.prepare('SELECT * FROM user_charges WHERE id = ?').get(chargeId) as any;
    
    recordLog(req.user.id, `Actualizó cargo extra: ${concept}`, 'user_charges', Number(chargeId), charge, updated);
    res.json({ success: true });
  });

  app.get('/api/user-charges/pending', authenticate, (req: any, res) => {
    let charges;
    if (req.user.role === 'Administrador' || req.user.can_manage_charges === 1 || req.user.can_verify_quotas === 1) {
      charges = db.prepare("SELECT c.*, u.full_name FROM user_charges c JOIN users u ON c.user_id = u.id WHERE c.status = 'pending'").all();
    } else {
      charges = db.prepare("SELECT c.*, u.full_name FROM user_charges c JOIN users u ON c.user_id = u.id WHERE c.user_id = ? AND c.status = 'pending'").all(req.user.id);
    }
    res.json(charges);
  });

  app.post('/api/user-charges/:id/approve', authenticate, (req: any, res) => {
    const charge = db.prepare('SELECT * FROM user_charges WHERE id = ?').get(req.params.id) as any;
    if (!charge) return res.status(404).json({ error: 'Cargo no encontrado' });
    
    if (req.user.role !== 'Administrador' && req.user.can_manage_charges !== 1) {
      return res.status(403).json({ error: 'No autorizado' });
    }

    if (charge.status === 'approved') {
      return res.status(400).json({ error: 'Este cargo ya ha sido aprobado' });
    }

    db.prepare("UPDATE user_charges SET status = 'approved' WHERE id = ?").run(req.params.id);
    const updated = db.prepare('SELECT * FROM user_charges WHERE id = ?').get(req.params.id) as any;
    
    // Create an income transaction for this extra charge
    db.prepare('INSERT INTO transactions (type, category_name, amount, date, description, user_id, status, verified_at, metadata) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)')
      .run('income', 'Cargos Extra', charge.amount, new Date().toISOString().split('T')[0], charge.concept, charge.user_id, 'approved', charge.metadata);

    recordLog(req.user.id, `Aprobó cargo extra: ${charge.concept}`, 'user_charges', Number(req.params.id), charge, updated);

    // Notify user
    if (getSetting('email_notify_charges') === '1') {
      const user = db.prepare('SELECT email FROM users WHERE id = ?').get(charge.user_id) as any;
      if (user?.email) {
        sendEmail(user.email, `Cargo Aprobado: ${charge.concept}`, `
          <h2>Cargo Extra Aprobado</h2>
          <p>Se ha aprobado el cargo: <strong>${charge.concept}</strong></p>
          <p>Importe: ${charge.amount}€</p>
          <p>Gracias por tu colaboración.</p>
        `);
      }
    }

    res.json({ success: true });
  });

  app.delete('/api/user-charges/:id', authenticate, checkChargeManagement, (req: any, res) => {
    const charge = db.prepare('SELECT * FROM user_charges WHERE id = ?').get(req.params.id) as any;
    if (!charge) return res.status(404).json({ error: 'Cargo no encontrado' });
    
    db.prepare("DELETE FROM user_charges WHERE id = ?").run(req.params.id);
    recordLog(req.user.id, `Eliminó cargo extra: ${charge.concept}`, 'user_charges', Number(req.params.id), charge, null);
    res.json({ success: true });
  });

  app.get('/api/transactions/pending', authenticate, (req: any, res) => {
    if (req.user.role === 'Administrador' || req.user.can_verify_quotas === 1 || req.user.can_manage_charges === 1) {
      // Filter by permissions
      let query = "SELECT t.*, u.full_name FROM transactions t LEFT JOIN users u ON t.user_id = u.id WHERE t.status = 'pending' AND t.type = 'income'";
      const filters = [];
      if (req.user.role !== 'Administrador') {
        if (req.user.can_verify_quotas === 1 && req.user.can_manage_charges !== 1) {
          query += " AND t.category_name = 'Cuotas'";
        } else if (req.user.can_manage_charges === 1 && req.user.can_verify_quotas !== 1) {
          query += " AND t.category_name = 'Cargos Extra'";
        }
      }
      const pending = db.prepare(query).all();
      res.json(pending);
    } else {
      const pending = db.prepare("SELECT * FROM transactions WHERE user_id = ? AND status = 'pending' AND type = 'income'").all(req.user.id);
      res.json(pending);
    }
  });

  app.post('/api/transactions/:id/approve', authenticate, (req: any, res) => {
    const t = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id) as any;
    if (!t) return res.status(404).json({ error: 'Transacción no encontrada' });
    
    let allowed = req.user.role === 'Administrador';
    if (!allowed && req.user.can_verify_quotas === 1 && t.category_name === 'Cuotas') allowed = true;
    if (!allowed && req.user.can_manage_charges === 1 && t.category_name === 'Cargos Extra') allowed = true;

    if (!allowed) {
      return res.status(403).json({ error: 'No tiene permisos para verificar esta transacción' });
    }

    db.prepare("UPDATE transactions SET status = 'approved', verified_at = CURRENT_TIMESTAMP WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.post('/api/transactions/:id/unverify', authenticate, (req: any, res) => {
    const t = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id) as any;
    if (!t) return res.status(404).json({ error: 'Transacción no encontrada' });
    
    if (req.user.role !== 'Administrador' && req.user.can_verify_quotas !== 1 && req.user.can_manage_charges !== 1) {
      return res.status(403).json({ error: 'No autorizado' });
    }

    if (t.status === 'approved' && t.verified_at) {
      const verifiedAt = new Date(t.verified_at);
      const now = new Date();
      const diffHours = (now.getTime() - verifiedAt.getTime()) / (1000 * 60 * 60);
      if (diffHours > 48) {
        return res.status(400).json({ error: 'No es pot desverificar passades 48h de la seva verificació' });
      }
    }

    db.prepare("UPDATE transactions SET status = 'pending', verified_at = NULL WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/transactions/:id', authenticate, (req: any, res) => {
    const t = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id) as any;
    if (!t) return res.status(404).json({ error: 'Transacción no encontrada' });
    
    const isAdmin = req.user.role === 'Administrador';
    const canVerifyQuotas = req.user.can_verify_quotas === 1;
    const canManageCharges = req.user.can_manage_charges === 1;

    // Determine if user has permission based on transaction type and status
    let allowed = isAdmin;
    
    if (!allowed && canVerifyQuotas && t.category_name === 'Cuotas') {
      allowed = true;
    }

    if (!allowed && canManageCharges && (t.category_name === 'Cargos Extra' || t.category_name === 'Cuotas')) {
      allowed = true;
    }

    if (!allowed) {
      return res.status(403).json({ error: 'No autorizado' });
    }

    if (t.status === 'approved' && t.verified_at) {
      const verifiedAt = new Date(t.verified_at);
      const now = new Date();
      const diffHours = (now.getTime() - verifiedAt.getTime()) / (1000 * 60 * 60);
      if (diffHours > 48) {
        return res.status(400).json({ error: 'No es pot eliminar una transacció verificada passades 48h' });
      }
    }

    db.prepare("DELETE FROM transactions WHERE id = ?").run(req.params.id);
    res.json({ success: true });
  });

  app.post('/api/transactions', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Solo los administradores pueden registrar movimientos' });
    const { type, category_name, amount, date, description, receipt_path, user_id, status } = req.body;
    const verified_at = (status === 'approved') ? new Date().toISOString() : null;
    db.prepare('INSERT INTO transactions (type, category_name, amount, date, description, receipt_path, user_id, status, verified_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(type, category_name, amount, date, description, receipt_path, user_id || null, status || 'approved', verified_at);
    res.json({ success: true });
  });

  app.post('/api/payments/bulk-delete', authenticate, (req: any, res) => {
    const { items, user_id } = req.body;
    
    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'Items must be an array' });
    }

    try {
      const db_run = db.transaction(() => {
        for (const item of items) {
          if (item.origin === 'quota') {
            // For quotas, "delete" means marking as exempt
            // userId, year, month, amount, status are needed for verify logic
            const { year, month, amount, status } = item;
            
            // Reusing verify logic
            const existing = db.prepare('SELECT id FROM user_monthly_quotas WHERE user_id = ? AND year = ? AND month = ?').get(user_id, year, month) as any;
            if (existing) {
              db.prepare('UPDATE user_monthly_quotas SET status = ?, verified_at = CURRENT_TIMESTAMP WHERE id = ?')
                .run(status || 'exempt', existing.id);
            } else {
              db.prepare('INSERT INTO user_monthly_quotas (user_id, year, month, status, amount, verified_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)')
                .run(user_id, year, month, status || 'exempt', amount);
            }
          } else if (item.origin === 'charge' || item.origin === 'extra_charge') {
            db.prepare('DELETE FROM user_charges WHERE id = ?').run(item.id);
          }
        }
      });
      
      db_run();
      res.json({ success: true, count: items.length });
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/users/:id/payments', authenticate, (req: any, res) => {
    const targetUserId = Number(req.params.id);
    
    // Check if user is admin, has management role, or is requesting their own data
    if (req.user.role !== 'Administrador' && 
        req.user.can_manage_charges !== 1 && 
        req.user.can_verify_quotas !== 1 && 
        req.user.id !== targetUserId) {
      return res.status(403).json({ error: 'No autorizado' });
    }

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    const user = db.prepare('SELECT birth_date, role_name, username, registration_date, status, family_members, full_name FROM users WHERE id = ?').get(targetUserId) as any;
    const isSpecialAdmin = user && (user.role_name === 'Administrador' || user.username === 'admin');
    const isNotApproved = user && user.status === 'pending';

    // Users not approved have no charges or quotas
    if (isNotApproved) {
      return res.json([]);
    }

    // 1. Get transactions
    const transactions = db.prepare(`
      SELECT 'transaction' as origin, id, type, category_name, amount, date, description, status, verified_at, metadata 
      FROM transactions 
      WHERE user_id = ? 
      ORDER BY date DESC
    `).all(targetUserId) as any[];

    // Process transactions to add month/year if they are quotas
    const processedTransactions = transactions.map(t => {
      if (t.category_name === 'Cuotas') {
        const match = t.description?.match(/Cuota Mensual: (\d+)\/(\d+)/);
        if (match) {
          return { ...t, month: parseInt(match[1]), year: parseInt(match[2]) };
        }
      }
      return t;
    });

    // 2. Get extra charges (excluded for admins)
    const charges = isSpecialAdmin ? [] : db.prepare(`
      SELECT 'charge' as origin, id, 'income' as type, 'Cargos Extra' as category_name, amount, date, concept as description, status, metadata 
      FROM user_charges 
      WHERE user_id = ? AND status = 'pending'
      ORDER BY date DESC
    `).all(targetUserId) as any[];

    // 3. Get pending quotas (excluded for admins)
    const allUserQuotas = isSpecialAdmin ? [] : db.prepare(`
      SELECT year, month, status FROM user_monthly_quotas 
      WHERE user_id = ?
    `).all(targetUserId) as any[];

    const falla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    const exerciseStartRaw = falla.exercise_start_date || '2026-03-20';
    const exerciseStart = new Date(exerciseStartRaw);
    
    // Calculate expected quota amount
    let totalMonthlyAmount = 0;
    
    // User age at exercise start
    let userAge = 30; // default
    if (user?.birth_date) {
      const birth = new Date(user.birth_date);
      userAge = exerciseStart.getFullYear() - birth.getFullYear();
      if (exerciseStart.getMonth() < birth.getMonth() || (exerciseStart.getMonth() === birth.getMonth() && exerciseStart.getDate() < birth.getDate())) {
        userAge--;
      }
    }
    totalMonthlyAmount += userAge < (falla.child_age_limit || 14) ? (falla.child_quota || 0) : (falla.adult_quota || 0);

    // Family members
    if (user && user.family_members) {
      const members = JSON.parse(user.family_members || '[]');
      members.forEach((m: any) => {
        if (m.status !== 'approved' || m.linked_user_id) return;
        
        if (!m.birth_date) {
          totalMonthlyAmount += (falla.adult_quota || 0);
        } else {
          const bday = new Date(m.birth_date);
          let mAge = exerciseStart.getFullYear() - bday.getFullYear();
          if (exerciseStart.getMonth() < bday.getMonth() || (exerciseStart.getMonth() === bday.getMonth() && exerciseStart.getDate() < bday.getDate())) {
            mAge--;
          }
          totalMonthlyAmount += mAge < (falla.child_age_limit || 14) ? (falla.child_quota || 0) : (falla.adult_quota || 0);
        }
      });
    }

    const pendingQuotas: any[] = [];
    if (!isSpecialAdmin && user && user.username !== 'admin_system_placeholder') { 
      // Quotas start from the beginning of the exercise in which the user joined/registered
      let startYear = 2025;
      let startMonth = 1;

      if (user.registration_date) {
        const regDate = new Date(user.registration_date);
        // If registration was in or after current exercise start year, start quotas from the exercise start month
        if (regDate >= exerciseStart) {
          startYear = exerciseStart.getFullYear();
          startMonth = exerciseStart.getMonth() + 1;
        } else {
          startYear = Math.max(2025, regDate.getFullYear());
          startMonth = regDate.getMonth() + 1;
        }
      }

      for (let y = startYear; y <= currentYear; y++) {
        const mStart = (y === startYear) ? startMonth : 1;
        const mEnd = (y === currentYear) ? currentMonth : 12;
        
        for (let m = mStart; m <= mEnd; m++) {
          // Exclude if already verified (in user_monthly_quotas)
          if (allUserQuotas.some(v => v.year === y && v.month === m)) continue;
          
          // Exclude if already in transactions as a pending/verified quota to avoid duplicates in the final merged list
          if (processedTransactions.some(t => t.category_name === 'Cuotas' && t.year === y && t.month === m)) continue;

          pendingQuotas.push({
            origin: 'quota',
            id: m + (y * 100),
            type: 'income',
            category_name: 'Cuotas',
            amount: totalMonthlyAmount,
            date: `${y}-${String(m).padStart(2, '0')}-02`,
            description: `Cuota Mensual: ${m}/${y} (Pendiente)`,
            status: 'pending',
            month: m,
            year: y
          });
        }
      }
    }

    // Merge and sort
    const all = [...processedTransactions, ...charges, ...pendingQuotas].sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
    
    res.json(all);
  });

  app.get('/api/stats', authenticate, (req: any, res) => {
    try {
      const yearParam = req.query.year;
      const falla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
      
      const defaultStartDate = '2026-03-20';
      const defaultEndDate = '2027-03-19';

      // Determine exercise dates for the requested year
      const requestYear = yearParam ? parseInt(yearParam as string) : new Date(falla?.exercise_start_date || defaultStartDate).getFullYear();
      
      let exerciseStart, exerciseEnd;
      const currentExerciseYear = new Date(falla?.exercise_start_date || defaultStartDate).getFullYear();
      
      if (requestYear === currentExerciseYear) {
        exerciseStart = falla?.exercise_start_date || `${requestYear}-03-20`;
        exerciseEnd = falla?.exercise_end_date || `${requestYear + 1}-03-19`;
      } else {
        exerciseStart = `${requestYear}-03-20`;
        exerciseEnd = `${requestYear + 1}-03-19`;
      }

    const exStart = new Date(exerciseStart);
    const exEnd = new Date(exerciseEnd);

    // Query all non-admin users to filter them by registration/withdrawal dates
    const allUsers = db.prepare(`
      SELECT u.id, u.family_members, u.birth_date, u.registration_date, u.withdrawal_date, u.status
      FROM users u 
      WHERE u.username != 'admin' 
      AND u.role_name != 'Administrador'
    `).all() as any[];

    // Filter users who were active during this specific exercise period
    const activeInExercise = allUsers.filter(u => {
      // 1. Must not be "pending" approval (for the requested year)
      // Actually, if they are active now, we check if they were registered by then
      if (u.status === 'pending') return false;

      // 2. Registration Date Check
      if (u.registration_date) {
        const reg = new Date(u.registration_date);
        if (reg > exEnd) return false;
      }

      // 3. Withdrawal Date Check
      if (u.withdrawal_date) {
        const withdr = new Date(u.withdrawal_date);
        // If they left BEFORE the exercise started, they don't count
        if (withdr < exStart) return false;
      }

      return true;
    });

    const totalFalleros = activeInExercise.length;
    
    // Census calculation (Registered + Unique Unregistered Approved Family)
    const unregisteredFamilyKeys = new Set<string>();
    const unregisteredFamilyList: any[] = [];
    
    activeInExercise.forEach(u => {
      const family = JSON.parse(u.family_members || '[]');
      family.forEach((m: any) => {
        // We assume family members were active if the primary user was active, 
        // as long as they are 'approved'.
        if (m.status === 'approved' && !m.linked_user_id) {
          const namePart = (m.name || m.full_name || '').toLowerCase().trim();
          const key = `${namePart}_${m.birth_date}`;
          if (!unregisteredFamilyKeys.has(key)) {
            unregisteredFamilyKeys.add(key);
            unregisteredFamilyList.push(m);
          }
        }
      });
    });

    const totalCensus = totalFalleros + unregisteredFamilyKeys.size;
    
    // Adult/Child breakdown based on the age at the START of the selected exercise
    const childAgeLimit = falla.child_age_limit || 14;
    
    let adultCount = 0;
    let childCount = 0;

    const countPerson = (birthDate: string | null) => {
      if (!birthDate) {
        adultCount++; 
        return;
      }
      const bday = new Date(birthDate);
      let age = exStart.getFullYear() - bday.getFullYear();
      const mon = exStart.getMonth() - bday.getMonth();
      if (mon < 0 || (mon === 0 && exStart.getDate() < bday.getDate())) {
        age--;
      }
      if (age >= childAgeLimit) adultCount++;
      else childCount++;
    };

    activeInExercise.forEach(u => countPerson(u.birth_date));
    unregisteredFamilyList.forEach(m => countPerson(m.birth_date));

    // Calculate Projected Income from Quotas for this specific exercise census
    let projectedQuotaIncome = 0;

    activeInExercise.forEach(u => {
      // User themselves
      let uAge = 30;
      if (u.birth_date) {
        const b = new Date(u.birth_date);
        uAge = exStart.getFullYear() - b.getFullYear();
        if (exStart.getMonth() < b.getMonth() || (exStart.getMonth() === b.getMonth() && exStart.getDate() < b.getDate())) {
          uAge--;
        }
      }
      projectedQuotaIncome += (uAge < childAgeLimit ? (falla.child_quota || 0) : (falla.adult_quota || 0)) * 12;

      // Family members also contribute to projection
      const members = JSON.parse(u.family_members || '[]');
      members.forEach((m: any) => {
        if (m.status !== 'approved' || m.linked_user_id) return;
        
        let ageAtStart = 0;
        if (m.birth_date) {
          const bday = new Date(m.birth_date);
          ageAtStart = exStart.getFullYear() - bday.getFullYear();
          const mon = exStart.getMonth() - bday.getMonth();
          if (mon < 0 || (mon === 0 && exStart.getDate() < bday.getDate())) {
            ageAtStart--;
          }
        }

        if (ageAtStart < childAgeLimit && m.birth_date) {
          projectedQuotaIncome += (falla.child_quota || 0) * 12;
        } else {
          projectedQuotaIncome += (falla.adult_quota || 0) * 12;
        }
      });
    });

    let income, expense, categories;
    
    if (yearParam) {
      // Filter income/expense by the specific exercise dates instead of just the calendar year if possible,
      // but the UI currently sends calendar years. We'll stick to calendar year for transactions for now
      // as requested by previous logic, or adjust to literal dates.
      // Let's use the actual exercise dates for more precision if the user is asking for "ejercicio".
      
      const startStr = exStart.toISOString().split('T')[0];
      const endStr = exEnd.toISOString().split('T')[0];

      income = db.prepare("SELECT SUM(amount) as sum FROM transactions WHERE type = 'income' AND status = 'approved' AND date >= ? AND date <= ?").get(startStr, endStr) as any;
      expense = db.prepare("SELECT SUM(amount) as sum FROM transactions WHERE type = 'expense' AND status = 'approved' AND date >= ? AND date <= ?").get(startStr, endStr) as any;
      categories = db.prepare("SELECT category_name as name, SUM(amount) as value FROM transactions WHERE status = 'approved' AND date >= ? AND date <= ? GROUP BY category_name").all(startStr, endStr);
    } else {
      income = db.prepare("SELECT SUM(amount) as sum FROM transactions WHERE type = 'income' AND status = 'approved'").get() as any;
      expense = db.prepare("SELECT SUM(amount) as sum FROM transactions WHERE type = 'expense' AND status = 'approved'").get() as any;
      categories = db.prepare("SELECT category_name as name, SUM(amount) as value FROM transactions WHERE status = 'approved' GROUP BY category_name").all();
    }
    
    const totalIncome = income?.sum || 0;
    const totalExpense = expense?.sum || 0;
    
      res.json({
        totalFalleros,
        totalCensus,
        adultCount,
        childCount,
        totalIncome,
        totalExpense,
        balance: totalIncome - totalExpense,
        categories,
        projectedQuotaIncome
      });
    } catch (e: any) {
      console.error('Error in /api/stats:', e);
      res.status(500).json({ error: 'Error al obtener estadísticas', details: e.message });
    }
  });

  app.get('/api/census', authenticate, checkCensusView, (req: any, res) => {
    const falla = db.prepare('SELECT * FROM falla_info WHERE id = 1').get() as any;
    const childAgeLimit = falla.child_age_limit || 14;
    const exerciseStart = new Date(falla.exercise_start_date || '2025-03-20');

    const users = db.prepare("SELECT id, full_name, birth_date, family_members, role_name, honorary_title, avatar FROM users WHERE status = 'active' AND username != 'admin'").all() as any[];
    
    const census = users.map(u => {
      const family = JSON.parse(u.family_members || '[]');
      // For the census view, we show unregistered members and linked ones too
      
      const calculateAge = (bdate: string | null) => {
        if (!bdate) return null;
        const bday = new Date(bdate);
        let age = exerciseStart.getFullYear() - bday.getFullYear();
        const mon = exerciseStart.getMonth() - bday.getMonth();
        if (mon < 0 || (mon === 0 && exerciseStart.getDate() < bday.getDate())) {
          age--;
        }
        return age;
      };

      const userAge = calculateAge(u.birth_date);
      
      return {
        userId: u.id,
        headName: u.full_name,
        headAvatar: u.avatar,
        members: [
          {
            id: `user_${u.id}`,
            name: u.full_name,
            birth_date: u.birth_date,
            age: userAge,
            isAdult: userAge === null || userAge >= childAgeLimit,
            isRegistered: true,
            relationship: 'Titular',
            honorary_title: u.honorary_title,
            avatar: u.avatar
          },
          ...family.filter((m: any) => m.status === 'approved').map((m: any) => {
            const age = calculateAge(m.birth_date);
            return {
              id: m.linked_user_id ? `user_${m.linked_user_id}` : m.id,
              name: m.name,
              birth_date: m.birth_date,
              age,
              isAdult: age === null || age >= childAgeLimit,
              isRegistered: !!m.linked_user_id,
              relationship: m.relationship,
              honorary_title: m.honorary_title || null,
              avatar: m.avatar || null
            };
          })
        ]
      };
    });

    res.json(census);
  });

  app.get('/api/history', authenticate, (req, res) => {
    const logs = db.prepare(`
      SELECT l.*, u.username 
      FROM audit_logs l 
      JOIN users u ON l.user_id = u.id 
      ORDER BY l.timestamp DESC 
      LIMIT 50
    `).all();
    res.json(logs);
  });

  // Products & Orders
  app.get('/api/products', authenticate, (req, res) => {
    const products = db.prepare("SELECT * FROM products WHERE status = 'active'").all();
    res.json(products.map((p: any) => ({ 
      ...p, 
      sizes: JSON.parse(p.sizes || '[]'),
      extras: JSON.parse(p.extras || '[]'),
      images: JSON.parse(p.images || '[]')
    })));
  });

  app.get('/api/admin/products', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Access denied' });
    const products = db.prepare("SELECT * FROM products").all();
    res.json(products.map((p: any) => ({ 
      ...p, 
      sizes: JSON.parse(p.sizes || '[]'),
      extras: JSON.parse(p.extras || '[]'),
      images: JSON.parse(p.images || '[]')
    })));
  });

  app.post('/api/admin/products', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Access denied' });
    const { name, description, price, sizes, extras, image, images, stock, start_date, end_date } = req.body;
    const result = db.prepare('INSERT INTO products (name, description, price, sizes, extras, image, images, stock, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(name, description, price, JSON.stringify(sizes || []), JSON.stringify(extras || []), image, JSON.stringify(images || []), stock || null, start_date || null, end_date || null);
    res.json({ id: result.lastInsertRowid });
  });

  app.put('/api/admin/products/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Access denied' });
    const { name, description, price, sizes, extras, image, images, status, stock, start_date, end_date } = req.body;
    db.prepare('UPDATE products SET name = ?, description = ?, price = ?, sizes = ?, extras = ?, image = ?, images = ?, status = ?, stock = ?, start_date = ?, end_date = ? WHERE id = ?')
      .run(name, description, price, JSON.stringify(sizes || []), JSON.stringify(extras || []), image, JSON.stringify(images || []), status, stock || null, start_date || null, end_date || null, req.params.id);
    res.json({ success: true });
  });

  app.delete('/api/admin/products/:id', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Access denied' });
    db.prepare('DELETE FROM products WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  app.get('/api/orders', authenticate, (req: any, res) => {
    const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
    res.json(orders.map((o: any) => ({ ...o, items: JSON.parse(o.items) })));
  });

  app.post('/api/orders', authenticate, (req: any, res) => {
    const { items, total_amount, notes } = req.body;
    const now = new Date().toISOString().split('T')[0];

    // Validate availability for each item
    for (const item of items) {
      const productId = item.product?.id || item.id;
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as any;
      if (!product) return res.status(404).json({ error: `Product ${productId} not found` });

      // Date validation
      if (product.start_date && now < product.start_date) {
        return res.status(400).json({ error: `El producte ${product.name} encara no està disponible.` });
      }
      if (product.end_date && now > product.end_date) {
        return res.status(400).json({ error: `El termini per demanar ${product.name} ha finalitzat.` });
      }

      // Stock validation
      if (product.stock !== null) {
        const orderedUnits = db.prepare(`
          SELECT SUM(
            CASE 
              WHEN json_valid(items) THEN 
                (SELECT SUM(CAST(json_extract(j.value, '$.quantity') AS INTEGER)) 
                 FROM json_each(items) j 
                 WHERE CAST(json_extract(j.value, '$.product.id') AS INTEGER) = ? OR CAST(json_extract(j.value, '$.id') AS INTEGER) = ?)
              ELSE 0 
            END
          ) as total 
          FROM orders 
          WHERE status != 'rejected'
        `).get(productId, productId) as any;
        
        const currentOrdered = orderedUnits?.total || 0;
        if (currentOrdered + item.quantity > product.stock) {
          return res.status(400).json({ error: `No hi ha prou stock de ${product.name}. Disponibles: ${product.stock - currentOrdered}` });
        }
      }
    }

    const result = db.prepare('INSERT INTO orders (user_id, items, total_amount, notes) VALUES (?, ?, ?, ?)')
      .run(req.user.id, JSON.stringify(items), total_amount, notes || null);
    res.json({ id: result.lastInsertRowid });
  });

  app.get('/api/admin/orders', authenticate, (req: any, res) => {
    const userRole = db.prepare('SELECT can_manage_charges FROM roles WHERE lower(name) = ?').get(req.user.role?.toLowerCase()) as any;
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (!userRole?.can_manage_charges && !isAdmin) {
      return res.status(403).json({ error: 'Access denied' });
    }
    
    const orders = db.prepare(`
      SELECT o.*, u.full_name as user_name 
      FROM orders o 
      JOIN users u ON o.user_id = u.id 
      WHERE o.status = 'pending'
      ORDER BY o.created_at ASC
    `).all();
    res.json(orders.map((o: any) => ({ ...o, items: JSON.parse(o.items) })));
  });

  app.post('/api/admin/orders/:id/verify', authenticate, (req: any, res) => {
    const userRole = db.prepare('SELECT can_manage_charges FROM roles WHERE lower(name) = ?').get(req.user.role?.toLowerCase()) as any;
    const isAdmin = req.user.role?.toLowerCase() === 'administrador';
    if (!userRole?.can_manage_charges && !isAdmin) {
      return res.status(403).json({ error: 'Access denied' });
    }

    const { status } = req.body; // 'approved' or 'rejected'
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as any;
    if (!order) return res.status(404).json({ error: 'Order not found' });

    db.transaction(() => {
      db.prepare('UPDATE orders SET status = ?, verified_at = CURRENT_TIMESTAMP, verified_by = ? WHERE id = ?')
        .run(status, req.user.id, req.params.id);

      if (status === 'approved') {
        const items = JSON.parse(order.items);
        const itemNames = items.map((i: any) => `${i.quantity}x ${i.product?.name || i.name}`).join(', ');
        
        // 1. Create user charge
        db.prepare('INSERT INTO user_charges (user_id, concept, amount, status) VALUES (?, ?, ?, ?)')
          .run(order.user_id, `Pedido #${order.id}: ${itemNames}`, order.total_amount, 'pending');

        // Notify user of new charge from order
        if (getSetting('email_notify_new_charge') === '1') {
          const userEmailRow = db.prepare('SELECT email FROM users WHERE id = ?').get(order.user_id) as any;
          if (userEmailRow?.email) {
            sendEmail(userEmailRow.email, `Nuevo Cargo de Pedido #${order.id}`, `
              <h2>Cargo por Pedido Generado</h2>
              <p>Se ha generado un cargo por tu pedido <strong>#${order.id}</strong>.</p>
              <p><strong>Detalles:</strong> ${itemNames}</p>
              <p><strong>Importe:</strong> ${order.total_amount}€</p>
              <p>Gracias por tu compra.</p>
            `);
          }
        }

        // 2. Create income transaction directly as it was verified as paid
        const extraCat = db.prepare("SELECT name FROM categories WHERE type = 'income' AND name LIKE '%Extra%' LIMIT 1").get() as any;
        const categoryName = extraCat?.name || 'Varios';

        db.prepare(`
          INSERT INTO transactions (type, category_name, amount, description, date, user_id, status, verified_at) 
          VALUES ('income', ?, ?, ?, CURRENT_TIMESTAMP, ?, 'approved', CURRENT_TIMESTAMP)
        `).run(categoryName, order.total_amount, `Cobro Pedido #${order.id} - ${itemNames}`, order.user_id);
      }
    })();

    res.json({ success: true });
  });

  // Admin: Export/Import Tools
  app.get('/api/admin/export', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Acceso denegado' });
    
    try {
      const data = {
        roles: db.prepare('SELECT * FROM roles').all(),
        users: db.prepare('SELECT * FROM users').all(),
        falla_info: db.prepare('SELECT * FROM falla_info').all(),
        categories: db.prepare('SELECT * FROM categories').all(),
        products: db.prepare('SELECT * FROM products').all(),
        events: db.prepare('SELECT * FROM events').all(),
        event_registrations: db.prepare('SELECT * FROM event_registrations').all(),
        representatives: db.prepare('SELECT * FROM representatives').all(),
        settings: db.prepare('SELECT * FROM settings').all(),
        transactions: db.prepare('SELECT * FROM transactions').all(),
        user_charges: db.prepare('SELECT * FROM user_charges').all(),
        user_monthly_quotas: db.prepare('SELECT * FROM user_monthly_quotas').all(),
        audit_logs: db.prepare('SELECT * FROM audit_logs').all(),
        orders: db.prepare('SELECT * FROM orders').all(),
        version: '1.2.0',
        exported_at: new Date().toISOString()
      };
      
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=falla_backup.json');
      res.send(JSON.stringify(data, null, 2));
    } catch (error: any) {
      console.error('Export error:', error);
      res.status(500).json({ error: 'Error al exportar: ' + error.message });
    }
  });

  app.post('/api/admin/import', authenticate, (req: any, res) => {
    if (req.user.role !== 'Administrador') return res.status(403).json({ error: 'Acceso denegado' });
    
    const data = req.body;
    if (!data || typeof data !== 'object') return res.status(400).json({ error: 'Datos de importación inválidos' });

    try {
      db.transaction(() => {
        // Clear all relevant tables in reverse order of dependencies
        const tables = [
          'user_monthly_quotas', 
          'audit_logs', 
          'user_charges', 
          'transactions', 
          'categories', 
          'orders',
          'products',
          'event_registrations',
          'events',
          'representatives',
          'settings',
          'users', 
          'roles', 
          'falla_info'
        ];
        
        for (const table of tables) {
          try {
            db.prepare(`DELETE FROM ${table}`).run();
          } catch (e) {
            console.warn(`Could not clear table ${table}:`, e);
          }
        }

        const insert = (table: string, items: any[]) => {
          if (!items || !items.length) return;
          
          // Get valid columns for this table
          const tableInfo = db.prepare(`PRAGMA table_info(${table})`).all() as any[];
          const validColumns = tableInfo.map(c => c.name);
          
          // Use keys from the first item but filtered by valid columns
          const columns = Object.keys(items[0]).filter(col => validColumns.includes(col));
          
          if (columns.length === 0) return;

          const placeholders = columns.map(() => '?').join(',');
          const stmt = db.prepare(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${placeholders})`);
          
          for (const item of items) {
            stmt.run(columns.map(col => item[col]));
          }
        };

        // Insert data in correct order
        if (data.roles) insert('roles', data.roles);
        if (data.users) insert('users', data.users);
        if (data.falla_info) insert('falla_info', data.falla_info);
        if (data.categories) insert('categories', data.categories);
        if (data.products) insert('products', data.products);
        if (data.events) insert('events', data.events);
        if (data.event_registrations) insert('event_registrations', data.event_registrations);
        if (data.representatives) insert('representatives', data.representatives);
        if (data.settings) insert('settings', data.settings);
        if (data.orders) insert('orders', data.orders);
        if (data.transactions) insert('transactions', data.transactions);
        if (data.user_charges) insert('user_charges', data.user_charges);
        if (data.user_monthly_quotas) insert('user_monthly_quotas', data.user_monthly_quotas);
        if (data.audit_logs) insert('audit_logs', data.audit_logs);

        // Sanity check: Ensure at least one admin exists if we just wiped everything and maybe import had no users
        const adminCount = (db.prepare("SELECT COUNT(*) as count FROM users WHERE role_name = 'Administrador'").get() as any).count;
        if (adminCount === 0) {
           const adminHash = bcrypt.hashSync('1234', 10);
           db.prepare('INSERT INTO users (username, password, role_name, must_change_password) VALUES (?, ?, ?, ?)').run('admin', adminHash, 'Administrador', 1);
        }
        
        // Ensure roles exist
        const roleCount = (db.prepare('SELECT COUNT(*) as count FROM roles').get() as any).count;
        if (roleCount === 0) {
          db.prepare('INSERT INTO roles (name, permissions) VALUES (?, ?)').run('Administrador', '["all"]');
          db.prepare('INSERT INTO roles (name, permissions) VALUES (?, ?)').run('Usuario', '["read"]');
        }

        // Ensure falla_info exists
        const fallaCount = (db.prepare('SELECT COUNT(*) as count FROM falla_info').get() as any).count;
        if (fallaCount === 0) {
           db.prepare('INSERT INTO falla_info (id, name, address, cif, foundation_year) VALUES (?, ?, ?, ?, ?)').run(1, 'Falla Exemple', 'Carrer de la Festa, 1', 'G12345678', 1950);
        }
      })();
      
      res.json({ success: true, message: 'Importación completada con éxito' });
    } catch (error: any) {
      console.error('Import error:', error);
      res.status(500).json({ error: 'Error al importar datos: ' + error.message });
    }
  });

  // Global error handler for API
  app.use('/api', (err: any, req: any, res: any, next: any) => {
    console.error('API Error:', err);
    res.status(err.status || 500).json({ 
      error: err.message || 'Internal Server Error',
      details: process.env.NODE_ENV === 'development' ? err.stack : undefined 
    });
  });

  // --- Vite / Static ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
