const express = require('express');
const { v4: uuidv4 } = require('uuid');
const database = require('../models/database');
const AuthService = require('../middleware/auth');
const { validate, userSchemas, validateListQuery, querySchemas } = require('../utils/validation');

const router = express.Router();

// All routes require authentication
router.use(AuthService.authenticate);

// List users with pagination and filters
router.get('/', 
  validateListQuery(querySchemas.pagination),
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { page, limit, sort = 'name', order, search, role, team_id, is_active } = req.query;
      const offset = (page - 1) * limit;

      // Build filter conditions
      let whereConditions = [];
      let params = [];

      if (search) {
        whereConditions.push('(u.name LIKE ? OR u.email LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      if (role) {
        whereConditions.push('u.role = ?');
        params.push(role);
      }

      if (team_id) {
        whereConditions.push('u.team_id = ?');
        params.push(team_id);
      }

      if (is_active !== undefined) {
        whereConditions.push('u.is_active = ?');
        params.push(is_active ? 1 : 0);
      }

      // If user is a manager, restrict to their team and related teams
      if (req.user.role === 'manager') {
        whereConditions.push(`(
          u.team_id = ? OR 
          u.team_id IN (
            SELECT t.id FROM teams t 
            JOIN teams mt ON t.project_id = mt.project_id 
            WHERE mt.manager_id = ?
          )
        )`);
        params.push(req.user.team_id, req.user.id);
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}` 
        : '';

      // Validate sort column
      const allowedSortColumns = ['name', 'email', 'role', 'created_at', 'team_name'];
      const sortColumn = allowedSortColumns.includes(sort) ? sort : 'name';

      // Get users with team and project info
      const usersStmt = database.prepare(`
        SELECT 
          u.id, u.name, u.email, u.phone, u.role, u.team_id, u.is_active, 
          u.created_at, u.updated_at,
          t.name as team_name,
          p.name as project_name
        FROM users u
        LEFT JOIN teams t ON u.team_id = t.id
        LEFT JOIN projects p ON t.project_id = p.id
        ${whereClause}
        ORDER BY ${sortColumn === 'team_name' ? 't.name' : 'u.' + sortColumn} ${order}
        LIMIT ? OFFSET ?
      `);

      const users = usersStmt.all(...params, limit, offset);

      // Get total count
      const countStmt = database.prepare(`
        SELECT COUNT(*) as total 
        FROM users u
        LEFT JOIN teams t ON u.team_id = t.id
        ${whereClause}
      `);
      const { total } = countStmt.get(...params.slice(0, -2));

      res.json({
        success: true,
        users: users.map(user => ({
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          is_active: !!user.is_active,
          team: user.team_id ? {
            id: user.team_id,
            name: user.team_name,
            project_name: user.project_name
          } : null,
          created_at: user.created_at,
          updated_at: user.updated_at
        })),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
          hasNext: offset + limit < total,
          hasPrev: page > 1
        }
      });

    } catch (error) {
      console.error('Users list error:', error);
      res.status(500).json({
        error: 'Failed to fetch users',
        code: 'USERS_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

// Get user by ID
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;

    // Check access: admin can see all, manager can see team members, users can see themselves
    if (req.user.role !== 'admin' && req.user.id !== id) {
      if (req.user.role === 'manager') {
        // Check if user is in manager's team or related teams
        const accessStmt = database.prepare(`
          SELECT u.id 
          FROM users u
          JOIN teams t ON u.team_id = t.id
          JOIN teams mt ON t.project_id = mt.project_id
          WHERE u.id = ? AND mt.manager_id = ?
        `);
        const hasAccess = accessStmt.get(id, req.user.id);
        
        if (!hasAccess) {
          return res.status(403).json({
            error: 'Access denied to this user',
            code: 'USER_ACCESS_DENIED'
          });
        }
      } else {
        return res.status(403).json({
          error: 'Access denied to this user',
          code: 'USER_ACCESS_DENIED'
        });
      }
    }

    const userStmt = database.prepare(`
      SELECT 
        u.id, u.name, u.email, u.phone, u.role, u.team_id, u.is_active,
        u.created_at, u.updated_at,
        t.name as team_name,
        p.name as project_name,
        p.id as project_id
      FROM users u
      LEFT JOIN teams t ON u.team_id = t.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE u.id = ?
    `);

    const user = userStmt.get(id);

    if (!user) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Get user statistics
    const statsStmt = database.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND status != 'closed') as open_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND status = 'closed') as completed_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND status = 'overdue') as overdue_actions,
        (SELECT COUNT(*) FROM meetings WHERE created_by = ?) as meetings_created,
        (SELECT COUNT(*) FROM documents WHERE created_by = ?) as documents_created
    `);
    
    const stats = statsStmt.get(id, id, id, id, id);

    res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        is_active: !!user.is_active,
        team: user.team_id ? {
          id: user.team_id,
          name: user.team_name,
          project: user.project_id ? {
            id: user.project_id,
            name: user.project_name
          } : null
        } : null,
        stats,
        created_at: user.created_at,
        updated_at: user.updated_at
      }
    });

  } catch (error) {
    console.error('User fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch user',
      code: 'USER_FETCH_FAILED',
      details: error.message
    });
  }
});

// Update user
router.put('/:id', validate(userSchemas.update), (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Check permissions
    if (req.user.role !== 'admin' && req.user.id !== id) {
      // Managers can update their team members (limited fields)
      if (req.user.role === 'manager') {
        const managerTeamStmt = database.prepare(`
          SELECT u.id 
          FROM users u
          WHERE u.id = ? AND u.team_id = ?
        `);
        const isTeamMember = managerTeamStmt.get(id, req.user.team_id);
        
        if (!isTeamMember) {
          return res.status(403).json({
            error: 'Access denied to update this user',
            code: 'UPDATE_ACCESS_DENIED'
          });
        }

        // Managers can only update limited fields
        const allowedFields = ['name', 'phone'];
        Object.keys(updates).forEach(key => {
          if (!allowedFields.includes(key)) {
            delete updates[key];
          }
        });
      } else {
        return res.status(403).json({
          error: 'Access denied to update this user',
          code: 'UPDATE_ACCESS_DENIED'
        });
      }
    }

    // Check if user exists
    const existingUser = database.prepare('SELECT id FROM users WHERE id = ?').get(id);
    if (!existingUser) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    // Build update query
    const fields = Object.keys(updates);
    if (fields.length === 0) {
      return res.status(400).json({
        error: 'No valid fields to update',
        code: 'NO_UPDATES'
      });
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = Object.values(updates);
    
    const updateStmt = database.prepare(`
      UPDATE users 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);

    updateStmt.run(...values, id);

    // Get updated user
    const updatedUserStmt = database.prepare(`
      SELECT 
        u.id, u.name, u.email, u.phone, u.role, u.team_id, u.is_active,
        u.created_at, u.updated_at,
        t.name as team_name,
        p.name as project_name
      FROM users u
      LEFT JOIN teams t ON u.team_id = t.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE u.id = ?
    `);

    const user = updatedUserStmt.get(id);

    res.json({
      success: true,
      message: 'User updated successfully',
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        is_active: !!user.is_active,
        team: user.team_id ? {
          id: user.team_id,
          name: user.team_name,
          project_name: user.project_name
        } : null,
        created_at: user.created_at,
        updated_at: user.updated_at
      }
    });

  } catch (error) {
    console.error('User update error:', error);
    res.status(500).json({
      error: 'Failed to update user',
      code: 'USER_UPDATE_FAILED',
      details: error.message
    });
  }
});

// User dashboard - my tasks, overdue items, upcoming deadlines
router.get('/:id/dashboard', (req, res) => {
  try {
    const { id } = req.params;

    // Users can only access their own dashboard unless admin/manager
    if (req.user.role === 'member' && req.user.id !== id) {
      return res.status(403).json({
        error: 'Access denied to this dashboard',
        code: 'DASHBOARD_ACCESS_DENIED'
      });
    }

    // Get my action items
    const myActionsStmt = database.prepare(`
      SELECT 
        ai.*, p.name as project_name,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      WHERE ai.assigned_to = ?
      ORDER BY 
        is_overdue DESC,
        ai.priority CASE 
          WHEN ai.priority = 'critical' THEN 1
          WHEN ai.priority = 'high' THEN 2
          WHEN ai.priority = 'medium' THEN 3
          ELSE 4
        END,
        ai.target_date ASC
      LIMIT 20
    `);

    const myActions = myActionsStmt.all(id);

    // Get action items assigned by me
    const assignedByMeStmt = database.prepare(`
      SELECT 
        ai.*, p.name as project_name, u.name as assigned_to_name,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u ON ai.assigned_to = u.id
      WHERE ai.assigned_by = ? AND ai.status != 'closed'
      ORDER BY 
        is_overdue DESC,
        ai.priority CASE 
          WHEN ai.priority = 'critical' THEN 1
          WHEN ai.priority = 'high' THEN 2
          WHEN ai.priority = 'medium' THEN 3
          ELSE 4
        END,
        ai.target_date ASC
      LIMIT 10
    `);

    const assignedByMe = assignedByMeStmt.all(id);

    // Get upcoming meetings
    const upcomingMeetingsStmt = database.prepare(`
      SELECT m.*, p.name as project_name
      FROM meetings m
      LEFT JOIN projects p ON m.project_id = p.id
      WHERE m.meeting_date >= datetime('now') AND (
        m.created_by = ? OR 
        json_extract(m.attendees, '$') LIKE '%"' || ? || '"%'
      )
      ORDER BY m.meeting_date ASC
      LIMIT 5
    `);

    const upcomingMeetings = upcomingMeetingsStmt.all(id, id);

    // Get pending document reviews
    const pendingReviewsStmt = database.prepare(`
      SELECT 
        dr.*, d.title as document_title, d.type as document_type,
        p.name as project_name
      FROM document_reviews dr
      JOIN documents d ON dr.document_id = d.id
      LEFT JOIN projects p ON d.project_id = p.id
      WHERE dr.assigned_to = ? AND dr.status = 'pending'
      ORDER BY dr.due_date ASC
      LIMIT 5
    `);

    const pendingReviews = pendingReviewsStmt.all(id);

    // Get summary statistics
    const summaryStmt = database.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND status != 'closed') as open_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND status = 'overdue') as overdue_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = ? AND target_date BETWEEN date('now') AND date('now', '+7 days') AND status != 'closed') as due_this_week,
        (SELECT COUNT(*) FROM document_reviews WHERE assigned_to = ? AND status = 'pending') as pending_reviews
    `);

    const summary = summaryStmt.get(id, id, id, id);

    res.json({
      success: true,
      dashboard: {
        user_id: id,
        summary,
        my_action_items: myActions.map(action => ({
          ...action,
          is_overdue: !!action.is_overdue
        })),
        assigned_by_me: assignedByMe.map(action => ({
          ...action,
          is_overdue: !!action.is_overdue
        })),
        upcoming_meetings: upcomingMeetings,
        pending_reviews: pendingReviews
      },
      generated_at: new Date().toISOString()
    });

  } catch (error) {
    console.error('User dashboard error:', error);
    res.status(500).json({
      error: 'Failed to fetch user dashboard',
      code: 'DASHBOARD_FETCH_FAILED',
      details: error.message
    });
  }
});

// Deactivate user (soft delete)
router.delete('/:id', AuthService.authorize(['admin']), (req, res) => {
  try {
    const { id } = req.params;

    const deactivateStmt = database.prepare(`
      UPDATE users 
      SET is_active = 0, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);

    const result = deactivateStmt.run(id);

    if (result.changes === 0) {
      return res.status(404).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND'
      });
    }

    res.json({
      success: true,
      message: 'User deactivated successfully'
    });

  } catch (error) {
    console.error('User deactivation error:', error);
    res.status(500).json({
      error: 'Failed to deactivate user',
      code: 'USER_DEACTIVATION_FAILED',
      details: error.message
    });
  }
});

module.exports = router;