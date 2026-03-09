const express = require('express');
const { v4: uuidv4 } = require('uuid');
const database = require('../models/database');
const AuthService = require('../middleware/auth');
const { validate, userSchemas } = require('../utils/validation');

const router = express.Router();

// Login endpoint
router.post('/login', validate(userSchemas.login), async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const stmt = database.prepare(`
      SELECT u.*, t.name as team_name, p.name as project_name
      FROM users u
      LEFT JOIN teams t ON u.team_id = t.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE u.email = ? AND u.is_active = 1
    `);
    
    const user = stmt.get(email);

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS'
      });
    }

    // Check password
    const isValidPassword = await AuthService.comparePassword(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Invalid email or password',
        code: 'INVALID_CREDENTIALS'
      });
    }

    // Generate token
    const token = AuthService.generateToken(user);

    // Remove sensitive data
    delete user.password_hash;

    // Update last login (if needed in future)
    // const updateStmt = database.prepare('UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?');
    // updateStmt.run(user.id);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        team: user.team_id ? {
          id: user.team_id,
          name: user.team_name,
          project_name: user.project_name
        } : null,
        created_at: user.created_at
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      error: 'Login failed',
      code: 'LOGIN_FAILED',
      details: error.message
    });
  }
});

// Register endpoint (admin only or self-registration if enabled)
router.post('/register', validate(userSchemas.register), async (req, res) => {
  try {
    const { name, email, phone, password, role, team_id } = req.body;

    // Check if user already exists
    const existingUser = database.prepare('SELECT id FROM users WHERE email = ?').get(email);
    
    if (existingUser) {
      return res.status(409).json({
        error: 'User with this email already exists',
        code: 'EMAIL_EXISTS'
      });
    }

    // Hash password
    const password_hash = await AuthService.hashPassword(password);
    
    // Generate user ID
    const userId = uuidv4();

    // Insert user
    const insertStmt = database.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, team_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run(userId, name, email, phone, password_hash, role, team_id);

    // Get created user with team info
    const userStmt = database.prepare(`
      SELECT u.*, t.name as team_name, p.name as project_name
      FROM users u
      LEFT JOIN teams t ON u.team_id = t.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE u.id = ?
    `);
    
    const user = userStmt.get(userId);

    // Generate token
    const token = AuthService.generateToken(user);

    // Remove sensitive data
    delete user.password_hash;

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        team: user.team_id ? {
          id: user.team_id,
          name: user.team_name,
          project_name: user.project_name
        } : null,
        created_at: user.created_at
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      error: 'Registration failed',
      code: 'REGISTRATION_FAILED',
      details: error.message
    });
  }
});

// Verify token endpoint
router.post('/verify', AuthService.authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Token is valid',
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      team: req.user.team_id ? {
        id: req.user.team_id,
        name: req.user.team_name
      } : null
    }
  });
});

// Refresh token endpoint
router.post('/refresh', AuthService.authenticate, (req, res) => {
  try {
    const newToken = AuthService.generateToken(req.user);

    res.json({
      success: true,
      message: 'Token refreshed successfully',
      token: newToken
    });

  } catch (error) {
    console.error('Token refresh error:', error);
    res.status(500).json({
      error: 'Token refresh failed',
      code: 'REFRESH_FAILED',
      details: error.message
    });
  }
});

// Change password endpoint
router.post('/change-password', AuthService.authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        error: 'Current password and new password are required',
        code: 'MISSING_PASSWORDS'
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        error: 'New password must be at least 6 characters long',
        code: 'WEAK_PASSWORD'
      });
    }

    // Get current password hash
    const userStmt = database.prepare('SELECT password_hash FROM users WHERE id = ?');
    const user = userStmt.get(req.user.id);

    // Verify current password
    const isValidPassword = await AuthService.comparePassword(currentPassword, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({
        error: 'Current password is incorrect',
        code: 'INVALID_CURRENT_PASSWORD'
      });
    }

    // Hash new password
    const newPasswordHash = await AuthService.hashPassword(newPassword);

    // Update password
    const updateStmt = database.prepare(`
      UPDATE users 
      SET password_hash = ?, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);
    
    updateStmt.run(newPasswordHash, req.user.id);

    res.json({
      success: true,
      message: 'Password changed successfully'
    });

  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({
      error: 'Password change failed',
      code: 'PASSWORD_CHANGE_FAILED',
      details: error.message
    });
  }
});

// Logout endpoint (optional - mainly for client-side token removal)
router.post('/logout', AuthService.authenticate, (req, res) => {
  res.json({
    success: true,
    message: 'Logged out successfully'
  });
});

module.exports = router;