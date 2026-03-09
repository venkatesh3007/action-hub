const express = require('express');
const { v4: uuidv4 } = require('uuid');
const database = require('../models/database');
const AuthService = require('../middleware/auth');
const { validate, teamSchemas, validateListQuery, querySchemas } = require('../utils/validation');

const router = express.Router();

// All routes require authentication
router.use(AuthService.authenticate);

// List teams with pagination and filters
router.get('/', 
  validateListQuery(querySchemas.pagination),
  (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        sort = 'name', 
        order = 'asc',
        project_id,
        manager_id,
        search
      } = req.query;

      const offset = (page - 1) * limit;

      // Build filter conditions
      let whereConditions = [];
      let params = [];

      if (project_id) {
        whereConditions.push('t.project_id = ?');
        params.push(project_id);
      }

      if (manager_id) {
        whereConditions.push('t.manager_id = ?');
        params.push(manager_id);
      }

      if (search) {
        whereConditions.push('(t.name LIKE ? OR t.description LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      // Access control for non-admin users
      if (req.user.role !== 'admin') {
        if (req.user.role === 'manager') {
          // Managers can see teams they manage or teams in their projects
          whereConditions.push(`(
            t.manager_id = ? OR 
            t.project_id IN (
              SELECT DISTINCT t2.project_id 
              FROM teams t2 
              WHERE t2.manager_id = ? OR t2.id = ?
            )
          )`);
          params.push(req.user.id, req.user.id, req.user.team_id);
        } else {
          // Members can only see their own team and related teams in same project
          whereConditions.push(`(
            t.id = ? OR 
            t.project_id IN (
              SELECT t2.project_id 
              FROM teams t2 
              WHERE t2.id = ?
            )
          )`);
          params.push(req.user.team_id, req.user.team_id);
        }
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}` 
        : '';

      // Validate sort column
      const allowedSortColumns = ['name', 'created_at'];
      const sortColumn = allowedSortColumns.includes(sort) ? sort : 'name';

      // Get teams with manager and project info
      const teamsStmt = database.prepare(`
        SELECT 
          t.*,
          u.name as manager_name,
          u.email as manager_email,
          p.name as project_name,
          p.status as project_status,
          (SELECT COUNT(*) FROM users WHERE team_id = t.id AND is_active = 1) as members_count,
          (SELECT COUNT(*) FROM action_items WHERE assigned_to IN (
            SELECT id FROM users WHERE team_id = t.id
          )) as action_items_count,
          (SELECT COUNT(*) FROM action_items WHERE assigned_to IN (
            SELECT id FROM users WHERE team_id = t.id
          ) AND status != 'closed') as open_action_items
        FROM teams t
        LEFT JOIN users u ON t.manager_id = u.id
        LEFT JOIN projects p ON t.project_id = p.id
        ${whereClause}
        ORDER BY t.${sortColumn} ${order}
        LIMIT ? OFFSET ?
      `);

      const teams = teamsStmt.all(...params, limit, offset);

      // Get total count
      const countStmt = database.prepare(`
        SELECT COUNT(*) as total 
        FROM teams t
        LEFT JOIN projects p ON t.project_id = p.id
        ${whereClause}
      `);
      const { total } = countStmt.get(...params.slice(0, -2));

      res.json({
        success: true,
        teams: teams.map(team => ({
          id: team.id,
          name: team.name,
          description: team.description,
          manager: team.manager_id ? {
            id: team.manager_id,
            name: team.manager_name,
            email: team.manager_email
          } : null,
          project: team.project_id ? {
            id: team.project_id,
            name: team.project_name,
            status: team.project_status
          } : null,
          stats: {
            members_count: team.members_count,
            action_items_count: team.action_items_count,
            open_action_items: team.open_action_items
          },
          created_at: team.created_at,
          updated_at: team.updated_at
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
      console.error('Teams list error:', error);
      res.status(500).json({
        error: 'Failed to fetch teams',
        code: 'TEAMS_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

// Create new team
router.post('/', 
  validate(teamSchemas.create),
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { name, description, manager_id, project_id } = req.body;

      const teamId = uuidv4();

      const insertStmt = database.prepare(`
        INSERT INTO teams (id, name, description, manager_id, project_id)
        VALUES (?, ?, ?, ?, ?)
      `);

      insertStmt.run(teamId, name, description, manager_id, project_id);

      // Get created team with related info
      const createdTeamStmt = database.prepare(`
        SELECT 
          t.*,
          u.name as manager_name,
          u.email as manager_email,
          p.name as project_name
        FROM teams t
        LEFT JOIN users u ON t.manager_id = u.id
        LEFT JOIN projects p ON t.project_id = p.id
        WHERE t.id = ?
      `);

      const team = createdTeamStmt.get(teamId);

      res.status(201).json({
        success: true,
        message: 'Team created successfully',
        team: {
          id: team.id,
          name: team.name,
          description: team.description,
          manager: team.manager_id ? {
            id: team.manager_id,
            name: team.manager_name,
            email: team.manager_email
          } : null,
          project: team.project_id ? {
            id: team.project_id,
            name: team.project_name
          } : null,
          created_at: team.created_at,
          updated_at: team.updated_at
        }
      });

    } catch (error) {
      console.error('Team creation error:', error);
      res.status(500).json({
        error: 'Failed to create team',
        code: 'TEAM_CREATE_FAILED',
        details: error.message
      });
    }
  }
);

// Get team by ID with detailed information
router.get('/:id', AuthService.checkTeamAccess, (req, res) => {
  try {
    const { id } = req.params;

    const teamStmt = database.prepare(`
      SELECT 
        t.*,
        u.name as manager_name,
        u.email as manager_email,
        u.phone as manager_phone,
        p.name as project_name,
        p.status as project_status,
        p.description as project_description
      FROM teams t
      LEFT JOIN users u ON t.manager_id = u.id
      LEFT JOIN projects p ON t.project_id = p.id
      WHERE t.id = ?
    `);

    const team = teamStmt.get(id);

    if (!team) {
      return res.status(404).json({
        error: 'Team not found',
        code: 'TEAM_NOT_FOUND'
      });
    }

    // Get team members
    const membersStmt = database.prepare(`
      SELECT 
        u.id, u.name, u.email, u.phone, u.role, u.is_active,
        u.created_at,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status != 'closed') as open_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status = 'closed') as completed_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status = 'overdue') as overdue_actions
      FROM users u
      WHERE u.team_id = ? AND u.is_active = 1
      ORDER BY u.name
    `);

    const members = membersStmt.all(id);

    // Get recent team action items
    const recentActionsStmt = database.prepare(`
      SELECT 
        ai.id, ai.title, ai.status, ai.priority, ai.target_date,
        ai.created_at,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name,
        p.name as project_name,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      LEFT JOIN projects p ON ai.project_id = p.id
      WHERE u1.team_id = ?
      ORDER BY ai.created_at DESC
      LIMIT 10
    `);

    const recentActions = recentActionsStmt.all(id);

    // Get team statistics
    const statsStmt = database.prepare(`
      SELECT 
        COUNT(DISTINCT u.id) as total_members,
        COUNT(DISTINCT CASE WHEN u.is_active = 1 THEN u.id END) as active_members,
        COUNT(DISTINCT ai.id) as total_action_items,
        COUNT(DISTINCT CASE WHEN ai.status = 'open' THEN ai.id END) as open_action_items,
        COUNT(DISTINCT CASE WHEN ai.status = 'closed' THEN ai.id END) as closed_action_items,
        COUNT(DISTINCT CASE WHEN ai.status = 'overdue' THEN ai.id END) as overdue_action_items,
        COUNT(DISTINCT CASE WHEN ai.priority = 'critical' THEN ai.id END) as critical_action_items,
        COUNT(DISTINCT m.id) as meetings_attended
      FROM users u
      LEFT JOIN action_items ai ON ai.assigned_to = u.id
      LEFT JOIN meetings m ON json_extract(m.attendees, '$') LIKE '%"' || u.id || '"%'
      WHERE u.team_id = ?
    `);

    const stats = statsStmt.get(id);

    res.json({
      success: true,
      team: {
        id: team.id,
        name: team.name,
        description: team.description,
        manager: team.manager_id ? {
          id: team.manager_id,
          name: team.manager_name,
          email: team.manager_email,
          phone: team.manager_phone
        } : null,
        project: team.project_id ? {
          id: team.project_id,
          name: team.project_name,
          status: team.project_status,
          description: team.project_description
        } : null,
        members: members.map(member => ({
          id: member.id,
          name: member.name,
          email: member.email,
          phone: member.phone,
          role: member.role,
          is_active: !!member.is_active,
          stats: {
            open_actions: member.open_actions,
            completed_actions: member.completed_actions,
            overdue_actions: member.overdue_actions
          },
          created_at: member.created_at
        })),
        recent_action_items: recentActions.map(action => ({
          ...action,
          is_overdue: !!action.is_overdue
        })),
        stats,
        created_at: team.created_at,
        updated_at: team.updated_at
      }
    });

  } catch (error) {
    console.error('Team fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch team',
      code: 'TEAM_FETCH_FAILED',
      details: error.message
    });
  }
});

// Update team
router.put('/:id', 
  validate(teamSchemas.update),
  AuthService.checkTeamAccess,
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Check if team exists
      const existingTeam = database.prepare('SELECT * FROM teams WHERE id = ?').get(id);
      if (!existingTeam) {
        return res.status(404).json({
          error: 'Team not found',
          code: 'TEAM_NOT_FOUND'
        });
      }

      // Check if user can update this team
      if (req.user.role !== 'admin' && existingTeam.manager_id !== req.user.id) {
        return res.status(403).json({
          error: 'Access denied to update this team',
          code: 'UPDATE_ACCESS_DENIED'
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
        UPDATE teams 
        SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `);

      updateStmt.run(...values, id);

      // Get updated team
      const updatedTeamStmt = database.prepare(`
        SELECT 
          t.*,
          u.name as manager_name,
          u.email as manager_email,
          p.name as project_name
        FROM teams t
        LEFT JOIN users u ON t.manager_id = u.id
        LEFT JOIN projects p ON t.project_id = p.id
        WHERE t.id = ?
      `);

      const team = updatedTeamStmt.get(id);

      res.json({
        success: true,
        message: 'Team updated successfully',
        team: {
          id: team.id,
          name: team.name,
          description: team.description,
          manager: team.manager_id ? {
            id: team.manager_id,
            name: team.manager_name,
            email: team.manager_email
          } : null,
          project: team.project_id ? {
            id: team.project_id,
            name: team.project_name
          } : null,
          created_at: team.created_at,
          updated_at: team.updated_at
        }
      });

    } catch (error) {
      console.error('Team update error:', error);
      res.status(500).json({
        error: 'Failed to update team',
        code: 'TEAM_UPDATE_FAILED',
        details: error.message
      });
    }
  }
);

// Get team members
router.get('/:id/members', AuthService.checkTeamAccess, (req, res) => {
  try {
    const { id } = req.params;

    // Check if team exists
    const team = database.prepare('SELECT name FROM teams WHERE id = ?').get(id);
    if (!team) {
      return res.status(404).json({
        error: 'Team not found',
        code: 'TEAM_NOT_FOUND'
      });
    }

    const membersStmt = database.prepare(`
      SELECT 
        u.id, u.name, u.email, u.phone, u.role, u.is_active,
        u.created_at, u.updated_at,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status != 'closed') as open_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status = 'closed') as completed_actions,
        (SELECT COUNT(*) FROM action_items WHERE assigned_to = u.id AND status = 'overdue') as overdue_actions,
        (SELECT COUNT(*) FROM meetings WHERE json_extract(attendees, '$') LIKE '%"' || u.id || '"%') as meetings_attended
      FROM users u
      WHERE u.team_id = ?
      ORDER BY u.is_active DESC, u.name
    `);

    const members = membersStmt.all(id);

    res.json({
      success: true,
      team: {
        id,
        name: team.name
      },
      members: members.map(member => ({
        id: member.id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        role: member.role,
        is_active: !!member.is_active,
        stats: {
          open_actions: member.open_actions,
          completed_actions: member.completed_actions,
          overdue_actions: member.overdue_actions,
          meetings_attended: member.meetings_attended
        },
        created_at: member.created_at,
        updated_at: member.updated_at
      })),
      count: members.length
    });

  } catch (error) {
    console.error('Team members fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch team members',
      code: 'TEAM_MEMBERS_FETCH_FAILED',
      details: error.message
    });
  }
});

// Add member to team
router.post('/:id/members', 
  validate(teamSchemas.addMember),
  AuthService.checkTeamAccess,
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { id } = req.params;
      const { user_id } = req.body;

      // Check if team exists
      const team = database.prepare('SELECT * FROM teams WHERE id = ?').get(id);
      if (!team) {
        return res.status(404).json({
          error: 'Team not found',
          code: 'TEAM_NOT_FOUND'
        });
      }

      // Check if user can modify this team
      if (req.user.role !== 'admin' && team.manager_id !== req.user.id) {
        return res.status(403).json({
          error: 'Access denied to modify this team',
          code: 'MODIFY_ACCESS_DENIED'
        });
      }

      // Check if user exists and is not already in a team
      const user = database.prepare('SELECT * FROM users WHERE id = ? AND is_active = 1').get(user_id);
      if (!user) {
        return res.status(404).json({
          error: 'User not found or inactive',
          code: 'USER_NOT_FOUND'
        });
      }

      if (user.team_id && user.team_id !== id) {
        return res.status(409).json({
          error: 'User is already a member of another team',
          code: 'USER_ALREADY_IN_TEAM',
          current_team: user.team_id
        });
      }

      if (user.team_id === id) {
        return res.status(409).json({
          error: 'User is already a member of this team',
          code: 'USER_ALREADY_IN_THIS_TEAM'
        });
      }

      // Add user to team
      const updateUserStmt = database.prepare(`
        UPDATE users 
        SET team_id = ?, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `);

      updateUserStmt.run(id, user_id);

      // Get updated user info
      const updatedUserStmt = database.prepare(`
        SELECT 
          u.id, u.name, u.email, u.phone, u.role, u.is_active,
          u.created_at, u.updated_at
        FROM users u
        WHERE u.id = ?
      `);

      const updatedUser = updatedUserStmt.get(user_id);

      res.json({
        success: true,
        message: 'User added to team successfully',
        team: {
          id: team.id,
          name: team.name
        },
        member: {
          id: updatedUser.id,
          name: updatedUser.name,
          email: updatedUser.email,
          phone: updatedUser.phone,
          role: updatedUser.role,
          is_active: !!updatedUser.is_active,
          created_at: updatedUser.created_at,
          updated_at: updatedUser.updated_at
        }
      });

    } catch (error) {
      console.error('Add team member error:', error);
      res.status(500).json({
        error: 'Failed to add member to team',
        code: 'ADD_MEMBER_FAILED',
        details: error.message
      });
    }
  }
);

// Remove member from team
router.delete('/:id/members/:userId', 
  AuthService.checkTeamAccess,
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { id, userId } = req.params;

      // Check if team exists
      const team = database.prepare('SELECT * FROM teams WHERE id = ?').get(id);
      if (!team) {
        return res.status(404).json({
          error: 'Team not found',
          code: 'TEAM_NOT_FOUND'
        });
      }

      // Check if user can modify this team
      if (req.user.role !== 'admin' && team.manager_id !== req.user.id) {
        return res.status(403).json({
          error: 'Access denied to modify this team',
          code: 'MODIFY_ACCESS_DENIED'
        });
      }

      // Check if user is in this team
      const user = database.prepare('SELECT * FROM users WHERE id = ? AND team_id = ?').get(userId, id);
      if (!user) {
        return res.status(404).json({
          error: 'User not found in this team',
          code: 'USER_NOT_IN_TEAM'
        });
      }

      // Prevent removing team manager
      if (team.manager_id === userId) {
        return res.status(409).json({
          error: 'Cannot remove team manager. Assign a new manager first.',
          code: 'CANNOT_REMOVE_MANAGER'
        });
      }

      // Remove user from team
      const updateUserStmt = database.prepare(`
        UPDATE users 
        SET team_id = NULL, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `);

      updateUserStmt.run(userId);

      res.json({
        success: true,
        message: 'User removed from team successfully'
      });

    } catch (error) {
      console.error('Remove team member error:', error);
      res.status(500).json({
        error: 'Failed to remove member from team',
        code: 'REMOVE_MEMBER_FAILED',
        details: error.message
      });
    }
  }
);

// Delete team (admin only)
router.delete('/:id', 
  AuthService.authorize(['admin']),
  (req, res) => {
    try {
      const { id } = req.params;

      // Check if team has members or associated data
      const hasDataStmt = database.prepare(`
        SELECT 
          (SELECT COUNT(*) FROM users WHERE team_id = ?) as members_count,
          (SELECT COUNT(*) FROM action_items ai JOIN users u ON ai.assigned_to = u.id WHERE u.team_id = ?) as actions_count
      `);

      const hasData = hasDataStmt.get(id, id);

      if (hasData.members_count > 0 || hasData.actions_count > 0) {
        return res.status(409).json({
          error: 'Cannot delete team with members or associated data',
          code: 'TEAM_HAS_DATA',
          details: {
            members: hasData.members_count,
            action_items: hasData.actions_count
          },
          suggestion: 'Remove all members and reassign action items before deleting'
        });
      }

      const deleteStmt = database.prepare('DELETE FROM teams WHERE id = ?');
      const result = deleteStmt.run(id);

      if (result.changes === 0) {
        return res.status(404).json({
          error: 'Team not found',
          code: 'TEAM_NOT_FOUND'
        });
      }

      res.json({
        success: true,
        message: 'Team deleted successfully'
      });

    } catch (error) {
      console.error('Team deletion error:', error);
      res.status(500).json({
        error: 'Failed to delete team',
        code: 'TEAM_DELETE_FAILED',
        details: error.message
      });
    }
  }
);

module.exports = router;