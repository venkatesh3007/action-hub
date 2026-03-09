const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const database = require('../models/database');

const JWT_SECRET = process.env.JWT_SECRET || 'actionhub-secret-key-2026';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

class AuthService {
  // Hash password
  static async hashPassword(password) {
    return await bcrypt.hash(password, 12);
  }

  // Compare password
  static async comparePassword(password, hash) {
    return await bcrypt.compare(password, hash);
  }

  // Generate JWT token
  static generateToken(user) {
    return jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        team_id: user.team_id
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES }
    );
  }

  // Verify JWT token
  static verifyToken(token) {
    try {
      return jwt.verify(token, JWT_SECRET);
    } catch (error) {
      throw new Error('Invalid or expired token');
    }
  }

  // Get user from database
  static getUser(userId) {
    const stmt = database.prepare(`
      SELECT u.*, t.name as team_name 
      FROM users u 
      LEFT JOIN teams t ON u.team_id = t.id 
      WHERE u.id = ? AND u.is_active = 1
    `);
    return stmt.get(userId);
  }

  // Authentication middleware
  static authenticate(req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      
      if (!authHeader) {
        return res.status(401).json({
          error: 'Access token required',
          code: 'TOKEN_REQUIRED'
        });
      }

      const token = authHeader.startsWith('Bearer ') 
        ? authHeader.slice(7) 
        : authHeader;

      const decoded = AuthService.verifyToken(token);
      const user = AuthService.getUser(decoded.id);

      if (!user) {
        return res.status(401).json({
          error: 'User not found or inactive',
          code: 'USER_NOT_FOUND'
        });
      }

      // Add user info to request
      req.user = user;
      req.token = decoded;
      
      next();
    } catch (error) {
      return res.status(401).json({
        error: error.message,
        code: 'AUTHENTICATION_FAILED'
      });
    }
  }

  // Role-based authorization
  static authorize(roles = []) {
    return (req, res, next) => {
      if (!req.user) {
        return res.status(401).json({
          error: 'Authentication required',
          code: 'AUTH_REQUIRED'
        });
      }

      if (roles.length && !roles.includes(req.user.role)) {
        return res.status(403).json({
          error: 'Insufficient permissions',
          code: 'INSUFFICIENT_PERMISSIONS',
          required: roles,
          current: req.user.role
        });
      }

      next();
    };
  }

  // Optional authentication (for endpoints that work with or without auth)
  static optionalAuth(req, res, next) {
    try {
      const authHeader = req.headers.authorization;
      
      if (authHeader) {
        const token = authHeader.startsWith('Bearer ') 
          ? authHeader.slice(7) 
          : authHeader;

        const decoded = AuthService.verifyToken(token);
        const user = AuthService.getUser(decoded.id);

        if (user) {
          req.user = user;
          req.token = decoded;
        }
      }
      
      next();
    } catch (error) {
      // Ignore auth errors for optional auth
      next();
    }
  }

  // Team access check (user can access their team's data)
  static checkTeamAccess(req, res, next) {
    const { teamId } = req.params;
    
    if (!teamId) {
      return next();
    }

    // Admin can access all teams
    if (req.user.role === 'admin') {
      return next();
    }

    // Managers can access their team and teams in their projects
    if (req.user.role === 'manager') {
      const userTeamStmt = database.prepare(`
        SELECT t1.id 
        FROM teams t1
        JOIN teams t2 ON t1.project_id = t2.project_id
        WHERE t2.manager_id = ? AND t1.id = ?
      `);
      const hasAccess = userTeamStmt.get(req.user.id, teamId);
      
      if (hasAccess || req.user.team_id === teamId) {
        return next();
      }
    }

    // Members can only access their own team
    if (req.user.team_id === teamId) {
      return next();
    }

    return res.status(403).json({
      error: 'Access denied to this team',
      code: 'TEAM_ACCESS_DENIED'
    });
  }

  // Project access check
  static checkProjectAccess(req, res, next) {
    const { projectId } = req.params;
    
    if (!projectId) {
      return next();
    }

    // Admin can access all projects
    if (req.user.role === 'admin') {
      return next();
    }

    // Check if user has access to project (via team or as manager)
    const projectAccessStmt = database.prepare(`
      SELECT DISTINCT p.id
      FROM projects p
      LEFT JOIN teams t ON t.project_id = p.id
      WHERE p.id = ? AND (
        p.manager_id = ? OR 
        t.manager_id = ? OR 
        t.id = ?
      )
    `);
    
    const hasAccess = projectAccessStmt.get(
      projectId, 
      req.user.id, 
      req.user.id, 
      req.user.team_id
    );

    if (hasAccess) {
      return next();
    }

    return res.status(403).json({
      error: 'Access denied to this project',
      code: 'PROJECT_ACCESS_DENIED'
    });
  }
}

module.exports = AuthService;