const express = require('express');
const { v4: uuidv4 } = require('uuid');
const database = require('../models/database');
const AuthService = require('../middleware/auth');
const { validate, projectSchemas, validateListQuery, querySchemas } = require('../utils/validation');

const router = express.Router();

// All routes require authentication
router.use(AuthService.authenticate);

// List projects with pagination and filters
router.get('/', 
  validateListQuery(querySchemas.pagination),
  (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        sort = 'name', 
        order = 'asc',
        status,
        manager_id,
        search
      } = req.query;

      const offset = (page - 1) * limit;

      // Build filter conditions
      let whereConditions = [];
      let params = [];

      if (status) {
        whereConditions.push('p.status = ?');
        params.push(status);
      }

      if (manager_id) {
        whereConditions.push('p.manager_id = ?');
        params.push(manager_id);
      }

      if (search) {
        whereConditions.push('(p.name LIKE ? OR p.description LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      // Access control for non-admin users
      if (req.user.role !== 'admin') {
        if (req.user.role === 'manager') {
          // Managers can see projects they manage or are part of
          whereConditions.push(`(
            p.manager_id = ? OR 
            p.id IN (
              SELECT DISTINCT t.project_id 
              FROM teams t 
              WHERE t.manager_id = ? OR t.id = ?
            )
          )`);
          params.push(req.user.id, req.user.id, req.user.team_id);
        } else {
          // Members can only see projects they're part of through teams
          whereConditions.push(`p.id IN (
            SELECT DISTINCT t.project_id 
            FROM teams t 
            WHERE t.id = ?
          )`);
          params.push(req.user.team_id);
        }
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}` 
        : '';

      // Validate sort column
      const allowedSortColumns = ['name', 'status', 'created_at', 'target_date'];
      const sortColumn = allowedSortColumns.includes(sort) ? sort : 'name';

      // Get projects with manager and team info
      const projectsStmt = database.prepare(`
        SELECT 
          p.*,
          u.name as manager_name,
          u.email as manager_email,
          (SELECT COUNT(*) FROM teams WHERE project_id = p.id) as teams_count,
          (SELECT COUNT(*) FROM action_items WHERE project_id = p.id) as action_items_count,
          (SELECT COUNT(*) FROM action_items WHERE project_id = p.id AND status != 'closed') as open_action_items,
          (SELECT COUNT(*) FROM meetings WHERE project_id = p.id) as meetings_count
        FROM projects p
        LEFT JOIN users u ON p.manager_id = u.id
        ${whereClause}
        ORDER BY p.${sortColumn} ${order}
        LIMIT ? OFFSET ?
      `);

      const projects = projectsStmt.all(...params, limit, offset);

      // Get total count
      const countStmt = database.prepare(`
        SELECT COUNT(*) as total 
        FROM projects p
        ${whereClause}
      `);
      const { total } = countStmt.get(...params.slice(0, -2));

      res.json({
        success: true,
        projects: projects.map(project => ({
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          start_date: project.start_date,
          target_date: project.target_date,
          manager: project.manager_id ? {
            id: project.manager_id,
            name: project.manager_name,
            email: project.manager_email
          } : null,
          stats: {
            teams_count: project.teams_count,
            action_items_count: project.action_items_count,
            open_action_items: project.open_action_items,
            meetings_count: project.meetings_count
          },
          created_at: project.created_at,
          updated_at: project.updated_at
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
      console.error('Projects list error:', error);
      res.status(500).json({
        error: 'Failed to fetch projects',
        code: 'PROJECTS_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

// Create new project
router.post('/', 
  validate(projectSchemas.create),
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const {
        name,
        description,
        status,
        manager_id,
        start_date,
        target_date
      } = req.body;

      const projectId = uuidv4();

      // If no manager specified, assign current user (if manager/admin)
      const finalManagerId = manager_id || (req.user.role !== 'member' ? req.user.id : null);

      const insertStmt = database.prepare(`
        INSERT INTO projects (
          id, name, description, status, manager_id, start_date, target_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      insertStmt.run(
        projectId, name, description, status, finalManagerId, start_date, target_date
      );

      // Get created project with manager info
      const createdProjectStmt = database.prepare(`
        SELECT 
          p.*,
          u.name as manager_name,
          u.email as manager_email
        FROM projects p
        LEFT JOIN users u ON p.manager_id = u.id
        WHERE p.id = ?
      `);

      const project = createdProjectStmt.get(projectId);

      res.status(201).json({
        success: true,
        message: 'Project created successfully',
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          start_date: project.start_date,
          target_date: project.target_date,
          manager: project.manager_id ? {
            id: project.manager_id,
            name: project.manager_name,
            email: project.manager_email
          } : null,
          created_at: project.created_at,
          updated_at: project.updated_at
        }
      });

    } catch (error) {
      console.error('Project creation error:', error);
      res.status(500).json({
        error: 'Failed to create project',
        code: 'PROJECT_CREATE_FAILED',
        details: error.message
      });
    }
  }
);

// Get project by ID with detailed information
router.get('/:id', AuthService.checkProjectAccess, (req, res) => {
  try {
    const { id } = req.params;

    const projectStmt = database.prepare(`
      SELECT 
        p.*,
        u.name as manager_name,
        u.email as manager_email,
        u.phone as manager_phone
      FROM projects p
      LEFT JOIN users u ON p.manager_id = u.id
      WHERE p.id = ?
    `);

    const project = projectStmt.get(id);

    if (!project) {
      return res.status(404).json({
        error: 'Project not found',
        code: 'PROJECT_NOT_FOUND'
      });
    }

    // Get project teams
    const teamsStmt = database.prepare(`
      SELECT 
        t.*,
        u.name as manager_name,
        (SELECT COUNT(*) FROM users WHERE team_id = t.id AND is_active = 1) as members_count
      FROM teams t
      LEFT JOIN users u ON t.manager_id = u.id
      WHERE t.project_id = ?
      ORDER BY t.name
    `);

    const teams = teamsStmt.all(id);

    // Get recent action items
    const recentActionsStmt = database.prepare(`
      SELECT 
        ai.id, ai.title, ai.status, ai.priority, ai.target_date,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      WHERE ai.project_id = ?
      ORDER BY ai.created_at DESC
      LIMIT 10
    `);

    const recentActions = recentActionsStmt.all(id);

    // Get recent meetings
    const recentMeetingsStmt = database.prepare(`
      SELECT 
        m.id, m.title, m.type, m.meeting_date, m.action_items_count,
        u.name as created_by_name
      FROM meetings m
      JOIN users u ON m.created_by = u.id
      WHERE m.project_id = ?
      ORDER BY m.meeting_date DESC
      LIMIT 5
    `);

    const recentMeetings = recentMeetingsStmt.all(id);

    // Get project statistics
    const statsStmt = database.prepare(`
      SELECT 
        (SELECT COUNT(*) FROM teams WHERE project_id = ?) as teams_count,
        (SELECT COUNT(*) FROM users u JOIN teams t ON u.team_id = t.id WHERE t.project_id = ? AND u.is_active = 1) as total_members,
        (SELECT COUNT(*) FROM action_items WHERE project_id = ?) as total_action_items,
        (SELECT COUNT(*) FROM action_items WHERE project_id = ? AND status = 'open') as open_action_items,
        (SELECT COUNT(*) FROM action_items WHERE project_id = ? AND status = 'closed') as closed_action_items,
        (SELECT COUNT(*) FROM action_items WHERE project_id = ? AND status = 'overdue') as overdue_action_items,
        (SELECT COUNT(*) FROM action_items WHERE project_id = ? AND priority = 'critical') as critical_action_items,
        (SELECT COUNT(*) FROM meetings WHERE project_id = ?) as meetings_count,
        (SELECT COUNT(*) FROM documents WHERE project_id = ?) as documents_count
    `);

    const stats = statsStmt.get(id, id, id, id, id, id, id, id, id);

    res.json({
      success: true,
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        start_date: project.start_date,
        target_date: project.target_date,
        manager: project.manager_id ? {
          id: project.manager_id,
          name: project.manager_name,
          email: project.manager_email,
          phone: project.manager_phone
        } : null,
        teams: teams.map(team => ({
          id: team.id,
          name: team.name,
          description: team.description,
          manager: team.manager_id ? {
            id: team.manager_id,
            name: team.manager_name
          } : null,
          members_count: team.members_count,
          created_at: team.created_at
        })),
        recent_action_items: recentActions.map(action => ({
          ...action,
          is_overdue: !!action.is_overdue
        })),
        recent_meetings: recentMeetings,
        stats,
        created_at: project.created_at,
        updated_at: project.updated_at
      }
    });

  } catch (error) {
    console.error('Project fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch project',
      code: 'PROJECT_FETCH_FAILED',
      details: error.message
    });
  }
});

// Update project
router.put('/:id', 
  validate(projectSchemas.update),
  AuthService.checkProjectAccess,
  AuthService.authorize(['admin', 'manager']),
  (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;

      // Check if project exists
      const existingProject = database.prepare('SELECT * FROM projects WHERE id = ?').get(id);
      if (!existingProject) {
        return res.status(404).json({
          error: 'Project not found',
          code: 'PROJECT_NOT_FOUND'
        });
      }

      // Check if user can update this project
      if (req.user.role !== 'admin' && existingProject.manager_id !== req.user.id) {
        return res.status(403).json({
          error: 'Access denied to update this project',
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
        UPDATE projects 
        SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
        WHERE id = ?
      `);

      updateStmt.run(...values, id);

      // Get updated project
      const updatedProjectStmt = database.prepare(`
        SELECT 
          p.*,
          u.name as manager_name,
          u.email as manager_email
        FROM projects p
        LEFT JOIN users u ON p.manager_id = u.id
        WHERE p.id = ?
      `);

      const project = updatedProjectStmt.get(id);

      res.json({
        success: true,
        message: 'Project updated successfully',
        project: {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          start_date: project.start_date,
          target_date: project.target_date,
          manager: project.manager_id ? {
            id: project.manager_id,
            name: project.manager_name,
            email: project.manager_email
          } : null,
          created_at: project.created_at,
          updated_at: project.updated_at
        }
      });

    } catch (error) {
      console.error('Project update error:', error);
      res.status(500).json({
        error: 'Failed to update project',
        code: 'PROJECT_UPDATE_FAILED',
        details: error.message
      });
    }
  }
);

// Get project statistics and health metrics
router.get('/:id/stats', AuthService.checkProjectAccess, (req, res) => {
  try {
    const { id } = req.params;

    // Check if project exists
    const project = database.prepare('SELECT name FROM projects WHERE id = ?').get(id);
    if (!project) {
      return res.status(404).json({
        error: 'Project not found',
        code: 'PROJECT_NOT_FOUND'
      });
    }

    // Action items statistics
    const actionStatsStmt = database.prepare(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed,
        SUM(CASE WHEN target_date < date('now') AND status != 'closed' THEN 1 ELSE 0 END) as overdue,
        SUM(CASE WHEN priority = 'critical' THEN 1 ELSE 0 END) as critical,
        SUM(CASE WHEN priority = 'high' THEN 1 ELSE 0 END) as high_priority
      FROM action_items 
      WHERE project_id = ?
    `);

    const actionStats = actionStatsStmt.get(id);

    // Action items by priority
    const priorityStatsStmt = database.prepare(`
      SELECT priority, COUNT(*) as count
      FROM action_items 
      WHERE project_id = ?
      GROUP BY priority
    `);

    const priorityStats = priorityStatsStmt.all(id);

    // Action items by source
    const sourceStatsStmt = database.prepare(`
      SELECT source, COUNT(*) as count
      FROM action_items 
      WHERE project_id = ?
      GROUP BY source
    `);

    const sourceStats = sourceStatsStmt.all(id);

    // Team performance
    const teamPerformanceStmt = database.prepare(`
      SELECT 
        t.name as team_name,
        COUNT(u.id) as members_count,
        COUNT(ai.id) as assigned_actions,
        SUM(CASE WHEN ai.status = 'closed' THEN 1 ELSE 0 END) as completed_actions
      FROM teams t
      LEFT JOIN users u ON u.team_id = t.id AND u.is_active = 1
      LEFT JOIN action_items ai ON ai.assigned_to = u.id
      WHERE t.project_id = ?
      GROUP BY t.id, t.name
      ORDER BY t.name
    `);

    const teamPerformance = teamPerformanceStmt.all(id);

    // Recent activity (last 30 days)
    const activityStmt = database.prepare(`
      SELECT 
        date(created_at) as date,
        COUNT(*) as actions_created
      FROM action_items 
      WHERE project_id = ? AND created_at >= date('now', '-30 days')
      GROUP BY date(created_at)
      ORDER BY date
    `);

    const recentActivity = activityStmt.all(id);

    // Completion trend (actions closed by day, last 30 days)
    const completionTrendStmt = database.prepare(`
      SELECT 
        date(closed_date) as date,
        COUNT(*) as actions_completed
      FROM action_items 
      WHERE project_id = ? AND closed_date >= date('now', '-30 days')
      GROUP BY date(closed_date)
      ORDER BY date
    `);

    const completionTrend = completionTrendStmt.all(id);

    // Top performers (most actions completed)
    const topPerformersStmt = database.prepare(`
      SELECT 
        u.name,
        COUNT(*) as assigned_count,
        SUM(CASE WHEN ai.status = 'closed' THEN 1 ELSE 0 END) as completed_count,
        AVG(julianday(ai.closed_date) - julianday(ai.created_at)) as avg_completion_days
      FROM action_items ai
      JOIN users u ON ai.assigned_to = u.id
      WHERE ai.project_id = ? AND ai.assigned_to IS NOT NULL
      GROUP BY ai.assigned_to, u.name
      HAVING assigned_count >= 3
      ORDER BY completed_count DESC, avg_completion_days ASC
      LIMIT 10
    `);

    const topPerformers = topPerformersStmt.all(id);

    // Calculate health score (0-100)
    const totalActions = actionStats.total || 1;
    const completionRate = (actionStats.closed / totalActions) * 100;
    const overdueRate = (actionStats.overdue / totalActions) * 100;
    const criticalRate = (actionStats.critical / totalActions) * 100;

    let healthScore = 100;
    healthScore -= overdueRate * 2; // Heavily penalize overdue items
    healthScore -= criticalRate * 1.5; // Penalize critical items
    healthScore = Math.max(0, Math.min(100, healthScore));

    res.json({
      success: true,
      project: {
        id,
        name: project.name
      },
      stats: {
        overview: {
          ...actionStats,
          completion_rate: completionRate.toFixed(1),
          health_score: healthScore.toFixed(1)
        },
        action_items: {
          by_priority: priorityStats,
          by_source: sourceStats
        },
        team_performance: teamPerformance.map(team => ({
          ...team,
          completion_rate: team.assigned_actions > 0 
            ? ((team.completed_actions / team.assigned_actions) * 100).toFixed(1)
            : 0
        })),
        trends: {
          recent_activity: recentActivity,
          completion_trend: completionTrend
        },
        top_performers: topPerformers.map(performer => ({
          ...performer,
          completion_rate: performer.assigned_count > 0 
            ? ((performer.completed_count / performer.assigned_count) * 100).toFixed(1)
            : 0,
          avg_completion_days: performer.avg_completion_days 
            ? parseFloat(performer.avg_completion_days).toFixed(1)
            : null
        }))
      },
      generated_at: new Date().toISOString()
    });

  } catch (error) {
    console.error('Project stats error:', error);
    res.status(500).json({
      error: 'Failed to fetch project statistics',
      code: 'PROJECT_STATS_FAILED',
      details: error.message
    });
  }
});

// Delete project (admin only)
router.delete('/:id', 
  AuthService.authorize(['admin']),
  (req, res) => {
    try {
      const { id } = req.params;

      // Check if project has associated data
      const hasDataStmt = database.prepare(`
        SELECT 
          (SELECT COUNT(*) FROM teams WHERE project_id = ?) as teams_count,
          (SELECT COUNT(*) FROM action_items WHERE project_id = ?) as actions_count,
          (SELECT COUNT(*) FROM meetings WHERE project_id = ?) as meetings_count
      `);

      const hasData = hasDataStmt.get(id, id, id);

      if (hasData.teams_count > 0 || hasData.actions_count > 0 || hasData.meetings_count > 0) {
        return res.status(409).json({
          error: 'Cannot delete project with associated data',
          code: 'PROJECT_HAS_DATA',
          details: {
            teams: hasData.teams_count,
            action_items: hasData.actions_count,
            meetings: hasData.meetings_count
          },
          suggestion: 'Consider setting project status to "cancelled" instead'
        });
      }

      const deleteStmt = database.prepare('DELETE FROM projects WHERE id = ?');
      const result = deleteStmt.run(id);

      if (result.changes === 0) {
        return res.status(404).json({
          error: 'Project not found',
          code: 'PROJECT_NOT_FOUND'
        });
      }

      res.json({
        success: true,
        message: 'Project deleted successfully'
      });

    } catch (error) {
      console.error('Project deletion error:', error);
      res.status(500).json({
        error: 'Failed to delete project',
        code: 'PROJECT_DELETE_FAILED',
        details: error.message
      });
    }
  }
);

module.exports = router;