const express = require('express');
const { v4: uuidv4 } = require('uuid');
const database = require('../models/database');
const AuthService = require('../middleware/auth');
const { validate, actionItemSchemas, validateListQuery, querySchemas } = require('../utils/validation');

const router = express.Router();

// All routes require authentication
router.use(AuthService.authenticate);

// List action items with extensive filtering
router.get('/', 
  validateListQuery(querySchemas.actionItemFilters),
  (req, res) => {
    try {
      const { 
        page = 1, 
        limit = 20, 
        sort = 'created_at', 
        order = 'desc',
        project_id,
        assigned_to,
        status,
        priority,
        source,
        overdue,
        start_date,
        end_date,
        search
      } = req.query;

      const offset = (page - 1) * limit;

      // Build filter conditions
      let whereConditions = [];
      let params = [];

      // Project filter
      if (project_id) {
        whereConditions.push('ai.project_id = ?');
        params.push(project_id);
      }

      // Assigned to filter
      if (assigned_to) {
        whereConditions.push('ai.assigned_to = ?');
        params.push(assigned_to);
      }

      // Status filter
      if (status) {
        whereConditions.push('ai.status = ?');
        params.push(status);
      }

      // Priority filter
      if (priority) {
        whereConditions.push('ai.priority = ?');
        params.push(priority);
      }

      // Source filter
      if (source) {
        whereConditions.push('ai.source = ?');
        params.push(source);
      }

      // Overdue filter
      if (overdue === 'true') {
        whereConditions.push(`ai.target_date < date('now') AND ai.status != 'closed'`);
      }

      // Date range filters
      if (start_date) {
        whereConditions.push('ai.created_at >= ?');
        params.push(start_date);
      }

      if (end_date) {
        whereConditions.push('ai.created_at <= ?');
        params.push(end_date);
      }

      // Search filter
      if (search) {
        whereConditions.push('(ai.title LIKE ? OR ai.description LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      // Access control: members see only their assigned items and items they created
      if (req.user.role === 'member') {
        whereConditions.push('(ai.assigned_to = ? OR ai.assigned_by = ?)');
        params.push(req.user.id, req.user.id);
      } else if (req.user.role === 'manager') {
        // Managers see items in their projects
        whereConditions.push(`(
          ai.project_id IN (
            SELECT DISTINCT t.project_id 
            FROM teams t 
            WHERE t.manager_id = ? OR t.id = ?
          ) OR 
          ai.assigned_to = ? OR 
          ai.assigned_by = ?
        )`);
        params.push(req.user.id, req.user.team_id, req.user.id, req.user.id);
      }

      const whereClause = whereConditions.length > 0 
        ? `WHERE ${whereConditions.join(' AND ')}` 
        : '';

      // Validate sort column
      const allowedSortColumns = ['title', 'status', 'priority', 'target_date', 'created_at', 'updated_at'];
      const sortColumn = allowedSortColumns.includes(sort) ? sort : 'created_at';

      // Get action items
      const actionItemsStmt = database.prepare(`
        SELECT 
          ai.*,
          p.name as project_name,
          u1.name as assigned_to_name,
          u2.name as assigned_by_name,
          m.title as meeting_title,
          CASE 
            WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
            ELSE 0 
          END as is_overdue,
          (SELECT COUNT(*) FROM action_remarks WHERE action_item_id = ai.id) as remarks_count
        FROM action_items ai
        JOIN projects p ON ai.project_id = p.id
        LEFT JOIN users u1 ON ai.assigned_to = u1.id
        LEFT JOIN users u2 ON ai.assigned_by = u2.id
        LEFT JOIN meetings m ON ai.meeting_id = m.id
        ${whereClause}
        ORDER BY ai.${sortColumn} ${order}
        LIMIT ? OFFSET ?
      `);

      const actionItems = actionItemsStmt.all(...params, limit, offset);

      // Get total count
      const countStmt = database.prepare(`
        SELECT COUNT(*) as total 
        FROM action_items ai
        JOIN projects p ON ai.project_id = p.id
        ${whereClause}
      `);
      const { total } = countStmt.get(...params.slice(0, -2));

      // Get summary stats
      const statsStmt = database.prepare(`
        SELECT 
          COUNT(*) as total_items,
          SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) as open_items,
          SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_items,
          SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as closed_items,
          SUM(CASE WHEN target_date < date('now') AND status != 'closed' THEN 1 ELSE 0 END) as overdue_items,
          SUM(CASE WHEN priority = 'critical' THEN 1 ELSE 0 END) as critical_items
        FROM action_items ai
        JOIN projects p ON ai.project_id = p.id
        ${whereClause}
      `);
      const stats = statsStmt.get(...params.slice(0, -2));

      res.json({
        success: true,
        action_items: actionItems.map(item => ({
          ...item,
          is_overdue: !!item.is_overdue
        })),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
          hasNext: offset + limit < total,
          hasPrev: page > 1
        },
        stats
      });

    } catch (error) {
      console.error('Action items list error:', error);
      res.status(500).json({
        error: 'Failed to fetch action items',
        code: 'ACTION_ITEMS_FETCH_FAILED',
        details: error.message
      });
    }
  }
);

// Create single action item
router.post('/', validate(actionItemSchemas.create), (req, res) => {
  try {
    const {
      meeting_id,
      project_id,
      title,
      description,
      type,
      priority,
      assigned_to,
      source,
      source_reference,
      target_date
    } = req.body;

    const actionItemId = uuidv4();
    const assigned_by = req.user.id;

    // Update action item status to overdue if target date is past
    let status = 'open';
    if (target_date && new Date(target_date) < new Date()) {
      status = 'overdue';
    }

    const insertStmt = database.prepare(`
      INSERT INTO action_items (
        id, meeting_id, project_id, title, description, type, status,
        priority, assigned_to, assigned_by, source, source_reference, target_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertStmt.run(
      actionItemId, meeting_id, project_id, title, description, type, status,
      priority, assigned_to, assigned_by, source, source_reference, target_date
    );

    // Update meeting action items count if from meeting
    if (meeting_id) {
      const updateMeetingStmt = database.prepare(`
        UPDATE meetings 
        SET action_items_count = action_items_count + 1 
        WHERE id = ?
      `);
      updateMeetingStmt.run(meeting_id);
    }

    // Get created action item with related data
    const createdItemStmt = database.prepare(`
      SELECT 
        ai.*,
        p.name as project_name,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name,
        m.title as meeting_title
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      LEFT JOIN meetings m ON ai.meeting_id = m.id
      WHERE ai.id = ?
    `);

    const actionItem = createdItemStmt.get(actionItemId);

    // Create notification for assignee (if not self-assigned)
    if (assigned_to && assigned_to !== assigned_by) {
      const notificationStmt = database.prepare(`
        INSERT INTO notifications (id, user_id, type, reference_type, reference_id, message)
        VALUES (?, ?, 'assignment', 'action_item', ?, ?)
      `);
      
      notificationStmt.run(
        uuidv4(),
        assigned_to,
        actionItemId,
        `New action item assigned: "${title}"`
      );
    }

    res.status(201).json({
      success: true,
      message: 'Action item created successfully',
      action_item: actionItem
    });

  } catch (error) {
    console.error('Action item creation error:', error);
    res.status(500).json({
      error: 'Failed to create action item',
      code: 'ACTION_ITEM_CREATE_FAILED',
      details: error.message
    });
  }
});

// Bulk create action items
router.post('/bulk', validate(actionItemSchemas.bulk), (req, res) => {
  try {
    const { items } = req.body;
    const assigned_by = req.user.id;
    const createdItems = [];

    // Use transaction for bulk creation
    const transaction = database.transaction(() => {
      for (const item of items) {
        const actionItemId = uuidv4();
        
        // Update action item status to overdue if target date is past
        let status = 'open';
        if (item.target_date && new Date(item.target_date) < new Date()) {
          status = 'overdue';
        }

        const insertStmt = database.prepare(`
          INSERT INTO action_items (
            id, project_id, title, description, type, status, priority,
            assigned_to, assigned_by, source, source_reference, target_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        insertStmt.run(
          actionItemId,
          item.project_id,
          item.title,
          item.description,
          item.type || 'action',
          status,
          item.priority || 'medium',
          item.assigned_to,
          assigned_by,
          item.source,
          item.source_reference,
          item.target_date
        );

        createdItems.push(actionItemId);

        // Create notification for assignee (if not self-assigned)
        if (item.assigned_to && item.assigned_to !== assigned_by) {
          const notificationStmt = database.prepare(`
            INSERT INTO notifications (id, user_id, type, reference_type, reference_id, message)
            VALUES (?, ?, 'assignment', 'action_item', ?, ?)
          `);
          
          notificationStmt.run(
            uuidv4(),
            item.assigned_to,
            actionItemId,
            `New action item assigned: "${item.title}"`
          );
        }
      }
    });

    transaction();

    // Get created items with details
    const createdItemsStmt = database.prepare(`
      SELECT 
        ai.*,
        p.name as project_name,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      WHERE ai.id IN (${createdItems.map(() => '?').join(',')})
    `);

    const actionItems = createdItemsStmt.all(...createdItems);

    res.status(201).json({
      success: true,
      message: `${items.length} action items created successfully`,
      action_items: actionItems,
      count: items.length
    });

  } catch (error) {
    console.error('Bulk action items creation error:', error);
    res.status(500).json({
      error: 'Failed to create action items',
      code: 'BULK_ACTION_ITEMS_FAILED',
      details: error.message
    });
  }
});

// Get specific action item with details
router.get('/:id', (req, res) => {
  try {
    const { id } = req.params;

    const actionItemStmt = database.prepare(`
      SELECT 
        ai.*,
        p.name as project_name,
        u1.name as assigned_to_name,
        u1.email as assigned_to_email,
        u2.name as assigned_by_name,
        u2.email as assigned_by_email,
        m.title as meeting_title,
        m.meeting_date,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      LEFT JOIN meetings m ON ai.meeting_id = m.id
      WHERE ai.id = ?
    `);

    const actionItem = actionItemStmt.get(id);

    if (!actionItem) {
      return res.status(404).json({
        error: 'Action item not found',
        code: 'ACTION_ITEM_NOT_FOUND'
      });
    }

    // Check access permissions
    const hasAccess = req.user.role === 'admin' ||
      actionItem.assigned_to === req.user.id ||
      actionItem.assigned_by === req.user.id ||
      (req.user.role === 'manager' && (
        // Manager of the project or team
        req.user.id === actionItem.assigned_by ||
        req.user.team_id === actionItem.assigned_to
      ));

    if (!hasAccess) {
      return res.status(403).json({
        error: 'Access denied to this action item',
        code: 'ACTION_ITEM_ACCESS_DENIED'
      });
    }

    res.json({
      success: true,
      action_item: {
        ...actionItem,
        is_overdue: !!actionItem.is_overdue
      }
    });

  } catch (error) {
    console.error('Action item fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch action item',
      code: 'ACTION_ITEM_FETCH_FAILED',
      details: error.message
    });
  }
});

// Update action item
router.put('/:id', validate(actionItemSchemas.update), (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    // Get current action item
    const currentStmt = database.prepare(`
      SELECT ai.*, p.name as project_name 
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      WHERE ai.id = ?
    `);
    
    const currentItem = currentStmt.get(id);

    if (!currentItem) {
      return res.status(404).json({
        error: 'Action item not found',
        code: 'ACTION_ITEM_NOT_FOUND'
      });
    }

    // Check permissions
    const canUpdate = req.user.role === 'admin' ||
      currentItem.assigned_to === req.user.id ||
      currentItem.assigned_by === req.user.id;

    if (!canUpdate) {
      return res.status(403).json({
        error: 'Access denied to update this action item',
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

    // Handle status change
    if (updates.status) {
      if (updates.status === 'closed' && !currentItem.closed_date) {
        updates.closed_date = new Date().toISOString();
      } else if (updates.status !== 'closed' && currentItem.closed_date) {
        updates.closed_date = null;
      }
    }

    const setClause = fields.map(field => `${field} = ?`).join(', ');
    const values = Object.values(updates);

    const updateStmt = database.prepare(`
      UPDATE action_items 
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `);

    updateStmt.run(...values, id);

    // Get updated action item
    const updatedItemStmt = database.prepare(`
      SELECT 
        ai.*,
        p.name as project_name,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name,
        CASE 
          WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 
          ELSE 0 
        END as is_overdue
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      WHERE ai.id = ?
    `);

    const actionItem = updatedItemStmt.get(id);

    // Create notification for status change (if changed and not self-update)
    if (updates.status && updates.status !== currentItem.status) {
      const notificationTargets = [];
      
      if (currentItem.assigned_to && currentItem.assigned_to !== req.user.id) {
        notificationTargets.push(currentItem.assigned_to);
      }
      if (currentItem.assigned_by && currentItem.assigned_by !== req.user.id) {
        notificationTargets.push(currentItem.assigned_by);
      }

      notificationTargets.forEach(userId => {
        const notificationStmt = database.prepare(`
          INSERT INTO notifications (id, user_id, type, reference_type, reference_id, message)
          VALUES (?, ?, 'assignment', 'action_item', ?, ?)
        `);
        
        notificationStmt.run(
          uuidv4(),
          userId,
          id,
          `Action item "${currentItem.title}" status changed to ${updates.status}`
        );
      });
    }

    res.json({
      success: true,
      message: 'Action item updated successfully',
      action_item: {
        ...actionItem,
        is_overdue: !!actionItem.is_overdue
      }
    });

  } catch (error) {
    console.error('Action item update error:', error);
    res.status(500).json({
      error: 'Failed to update action item',
      code: 'ACTION_ITEM_UPDATE_FAILED',
      details: error.message
    });
  }
});

// Add remark to action item
router.post('/:id/remarks', validate(actionItemSchemas.remark), (req, res) => {
  try {
    const { id } = req.params;
    const { remark, status_update } = req.body;
    const user_id = req.user.id;

    // Check if action item exists and user has access
    const actionItemStmt = database.prepare('SELECT * FROM action_items WHERE id = ?');
    const actionItem = actionItemStmt.get(id);

    if (!actionItem) {
      return res.status(404).json({
        error: 'Action item not found',
        code: 'ACTION_ITEM_NOT_FOUND'
      });
    }

    const remarkId = uuidv4();

    // Use transaction for remark and status update
    const transaction = database.transaction(() => {
      // Insert remark
      const insertRemarkStmt = database.prepare(`
        INSERT INTO action_remarks (id, action_item_id, user_id, remark, status_update)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      insertRemarkStmt.run(remarkId, id, user_id, remark, status_update);

      // Update action item status if provided
      if (status_update) {
        const updateStmt = database.prepare(`
          UPDATE action_items 
          SET status = ?, updated_at = CURRENT_TIMESTAMP,
              closed_date = CASE WHEN ? = 'closed' THEN CURRENT_TIMESTAMP ELSE closed_date END
          WHERE id = ?
        `);
        
        updateStmt.run(status_update, status_update, id);
      }
    });

    transaction();

    // Get created remark with user details
    const createdRemarkStmt = database.prepare(`
      SELECT ar.*, u.name as user_name
      FROM action_remarks ar
      JOIN users u ON ar.user_id = u.id
      WHERE ar.id = ?
    `);

    const createdRemark = createdRemarkStmt.get(remarkId);

    res.status(201).json({
      success: true,
      message: 'Remark added successfully',
      remark: createdRemark
    });

  } catch (error) {
    console.error('Action item remark error:', error);
    res.status(500).json({
      error: 'Failed to add remark',
      code: 'REMARK_ADD_FAILED',
      details: error.message
    });
  }
});

// Get action item remarks timeline
router.get('/:id/remarks', (req, res) => {
  try {
    const { id } = req.params;

    // Check if action item exists
    const actionItemStmt = database.prepare('SELECT id FROM action_items WHERE id = ?');
    const actionItem = actionItemStmt.get(id);

    if (!actionItem) {
      return res.status(404).json({
        error: 'Action item not found',
        code: 'ACTION_ITEM_NOT_FOUND'
      });
    }

    const remarksStmt = database.prepare(`
      SELECT ar.*, u.name as user_name, u.role as user_role
      FROM action_remarks ar
      JOIN users u ON ar.user_id = u.id
      WHERE ar.action_item_id = ?
      ORDER BY ar.created_at ASC
    `);

    const remarks = remarksStmt.all(id);

    res.json({
      success: true,
      action_item_id: id,
      remarks,
      count: remarks.length
    });

  } catch (error) {
    console.error('Action item remarks fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch remarks',
      code: 'REMARKS_FETCH_FAILED',
      details: error.message
    });
  }
});

// Get overdue action items
router.get('/overdue', (req, res) => {
  try {
    const overdueStmt = database.prepare(`
      SELECT 
        ai.*,
        p.name as project_name,
        u1.name as assigned_to_name,
        u2.name as assigned_by_name,
        julianday('now') - julianday(ai.target_date) as days_overdue
      FROM action_items ai
      JOIN projects p ON ai.project_id = p.id
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      LEFT JOIN users u2 ON ai.assigned_by = u2.id
      WHERE ai.target_date < date('now') AND ai.status != 'closed'
      ORDER BY ai.target_date ASC
    `);

    const overdueItems = overdueStmt.all();

    res.json({
      success: true,
      overdue_items: overdueItems,
      count: overdueItems.length
    });

  } catch (error) {
    console.error('Overdue items fetch error:', error);
    res.status(500).json({
      error: 'Failed to fetch overdue items',
      code: 'OVERDUE_FETCH_FAILED',
      details: error.message
    });
  }
});

// Get action items statistics
router.get('/stats', (req, res) => {
  try {
    const { project_id, team_id } = req.query;

    let whereConditions = [];
    let params = [];

    if (project_id) {
      whereConditions.push('ai.project_id = ?');
      params.push(project_id);
    }

    if (team_id) {
      whereConditions.push('u1.team_id = ?');
      params.push(team_id);
    }

    const whereClause = whereConditions.length > 0 
      ? `WHERE ${whereConditions.join(' AND ')}` 
      : '';

    const statsStmt = database.prepare(`
      SELECT 
        COUNT(*) as total_items,
        SUM(CASE WHEN ai.status = 'open' THEN 1 ELSE 0 END) as open_items,
        SUM(CASE WHEN ai.status = 'in_progress' THEN 1 ELSE 0 END) as in_progress_items,
        SUM(CASE WHEN ai.status = 'closed' THEN 1 ELSE 0 END) as closed_items,
        SUM(CASE WHEN ai.target_date < date('now') AND ai.status != 'closed' THEN 1 ELSE 0 END) as overdue_items,
        SUM(CASE WHEN ai.priority = 'critical' THEN 1 ELSE 0 END) as critical_items,
        SUM(CASE WHEN ai.priority = 'high' THEN 1 ELSE 0 END) as high_priority_items
      FROM action_items ai
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      ${whereClause}
    `);

    const stats = statsStmt.get(...params);

    // Get stats by source
    const sourceStatsStmt = database.prepare(`
      SELECT 
        source,
        COUNT(*) as count,
        SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) as completed
      FROM action_items ai
      LEFT JOIN users u1 ON ai.assigned_to = u1.id
      ${whereClause}
      GROUP BY source
    `);

    const sourceStats = sourceStatsStmt.all(...params);

    // Get top assignees
    const assigneesStmt = database.prepare(`
      SELECT 
        u.name,
        COUNT(*) as assigned_count,
        SUM(CASE WHEN ai.status = 'closed' THEN 1 ELSE 0 END) as completed_count
      FROM action_items ai
      JOIN users u ON ai.assigned_to = u.id
      ${whereClause}
      GROUP BY ai.assigned_to, u.name
      ORDER BY assigned_count DESC
      LIMIT 10
    `);

    const topAssignees = assigneesStmt.all(...params);

    res.json({
      success: true,
      stats: {
        overview: stats,
        by_source: sourceStats,
        top_assignees: topAssignees,
        completion_rate: stats.total_items > 0 
          ? ((stats.closed_items / stats.total_items) * 100).toFixed(1) 
          : 0
      }
    });

  } catch (error) {
    console.error('Action items stats error:', error);
    res.status(500).json({
      error: 'Failed to fetch action items statistics',
      code: 'STATS_FETCH_FAILED',
      details: error.message
    });
  }
});

// Delete action item (admin only)
router.delete('/:id', AuthService.authorize(['admin']), (req, res) => {
  try {
    const { id } = req.params;

    // Use transaction to delete action item and related data
    const transaction = database.transaction(() => {
      // Delete remarks first (due to foreign key)
      const deleteRemarksStmt = database.prepare('DELETE FROM action_remarks WHERE action_item_id = ?');
      deleteRemarksStmt.run(id);

      // Delete action item
      const deleteItemStmt = database.prepare('DELETE FROM action_items WHERE id = ?');
      const result = deleteItemStmt.run(id);

      if (result.changes === 0) {
        throw new Error('Action item not found');
      }
    });

    transaction();

    res.json({
      success: true,
      message: 'Action item deleted successfully'
    });

  } catch (error) {
    if (error.message === 'Action item not found') {
      return res.status(404).json({
        error: 'Action item not found',
        code: 'ACTION_ITEM_NOT_FOUND'
      });
    }

    console.error('Action item deletion error:', error);
    res.status(500).json({
      error: 'Failed to delete action item',
      code: 'ACTION_ITEM_DELETE_FAILED',
      details: error.message
    });
  }
});

module.exports = router;