const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const database = require('../models/database');

async function seedDatabase() {
  try {
    console.log('🌱 Starting ActionHub database seeding...');

    // Check if data already exists
    const userCount = database.prepare('SELECT COUNT(*) as count FROM users').get();
    if (userCount.count > 0) {
      console.log('📦 Data already exists, skipping seed...');
      return;
    }

    console.log('📊 Creating projects...');

    // Create Projects
    const projects = [
      {
        id: uuidv4(),
        name: 'Minda Plant Setup',
        description: 'Complete setup of new manufacturing plant in Minda industrial area with electrical infrastructure, process lines, and quality control systems',
        status: 'active',
        start_date: '2024-01-15',
        target_date: '2024-12-31'
      },
      {
        id: uuidv4(),
        name: 'Corporate Operations',
        description: 'Ongoing corporate operations including HR, finance, admin, and business development activities',
        status: 'active',
        start_date: '2024-01-01',
        target_date: null
      },
      {
        id: uuidv4(),
        name: 'Internal Engineering',
        description: 'Internal engineering projects, R&D initiatives, process improvements, and technical innovations',
        status: 'active',
        start_date: '2024-02-01',
        target_date: '2024-11-30'
      }
    ];

    const insertProjectStmt = database.prepare(`
      INSERT INTO projects (id, name, description, status, manager_id, start_date, target_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    projects.forEach(project => {
      insertProjectStmt.run(
        project.id, project.name, project.description, project.status,
        null, project.start_date, project.target_date
      );
    });

    console.log('👥 Creating users...');

    // Create Users with realistic names and roles
    const users = [
      // Management Team (8 people)
      { name: 'Rajesh Kumar', email: 'rajesh.kumar@company.com', phone: '9876543210', role: 'admin' },
      { name: 'Priya Sharma', email: 'priya.sharma@company.com', phone: '9876543211', role: 'admin' },
      { name: 'Amit Patel', email: 'amit.patel@company.com', phone: '9876543212', role: 'manager' },
      { name: 'Deepika Singh', email: 'deepika.singh@company.com', phone: '9876543213', role: 'manager' },
      { name: 'Vikash Gupta', email: 'vikash.gupta@company.com', phone: '9876543214', role: 'manager' },
      { name: 'Sunita Verma', email: 'sunita.verma@company.com', phone: '9876543215', role: 'manager' },
      { name: 'Manoj Thakur', email: 'manoj.thakur@company.com', phone: '9876543216', role: 'manager' },
      { name: 'Kavita Joshi', email: 'kavita.joshi@company.com', phone: '9876543217', role: 'manager' },

      // Engineering Team (12 people)
      { name: 'Suresh Reddy', email: 'suresh.reddy@company.com', phone: '9876543218', role: 'member' },
      { name: 'Anita Kulkarni', email: 'anita.kulkarni@company.com', phone: '9876543219', role: 'member' },
      { name: 'Ravi Kumar', email: 'ravi.kumar@company.com', phone: '9876543220', role: 'member' },
      { name: 'Meera Agarwal', email: 'meera.agarwal@company.com', phone: '9876543221', role: 'member' },
      { name: 'Sanjay Mishra', email: 'sanjay.mishra@company.com', phone: '9876543222', role: 'member' },
      { name: 'Pooja Nair', email: 'pooja.nair@company.com', phone: '9876543223', role: 'member' },
      { name: 'Arun Krishnan', email: 'arun.krishnan@company.com', phone: '9876543224', role: 'member' },
      { name: 'Sneha Pandey', email: 'sneha.pandey@company.com', phone: '9876543225', role: 'member' },
      { name: 'Rohit Sharma', email: 'rohit.sharma@company.com', phone: '9876543226', role: 'member' },
      { name: 'Divya Tiwari', email: 'divya.tiwari@company.com', phone: '9876543227', role: 'member' },
      { name: 'Kiran Yadav', email: 'kiran.yadav@company.com', phone: '9876543228', role: 'member' },
      { name: 'Rajat Bansal', email: 'rajat.bansal@company.com', phone: '9876543229', role: 'member' },

      // Process Engineering Team (7 people)
      { name: 'Dr. Ashok Mehta', email: 'ashok.mehta@company.com', phone: '9876543230', role: 'member' },
      { name: 'Neha Kapoor', email: 'neha.kapoor@company.com', phone: '9876543231', role: 'member' },
      { name: 'Harish Chand', email: 'harish.chand@company.com', phone: '9876543232', role: 'member' },
      { name: 'Lakshmi Iyer', email: 'lakshmi.iyer@company.com', phone: '9876543233', role: 'member' },
      { name: 'Sachin Jain', email: 'sachin.jain@company.com', phone: '9876543234', role: 'member' },
      { name: 'Rashmi Sinha', email: 'rashmi.sinha@company.com', phone: '9876543235', role: 'member' },
      { name: 'Vinod Kumar', email: 'vinod.kumar@company.com', phone: '9876543236', role: 'member' },

      // Plant Operations Team (10 people)
      { name: 'Ramesh Pal', email: 'ramesh.pal@company.com', phone: '9876543237', role: 'member' },
      { name: 'Geeta Devi', email: 'geeta.devi@company.com', phone: '9876543238', role: 'member' },
      { name: 'Mukesh Singh', email: 'mukesh.singh@company.com', phone: '9876543239', role: 'member' },
      { name: 'Shanti Lal', email: 'shanti.lal@company.com', phone: '9876543240', role: 'member' },
      { name: 'Prakash Dubey', email: 'prakash.dubey@company.com', phone: '9876543241', role: 'member' },
      { name: 'Sudha Rani', email: 'sudha.rani@company.com', phone: '9876543242', role: 'member' },
      { name: 'Ajay Goel', email: 'ajay.goel@company.com', phone: '9876543243', role: 'member' },
      { name: 'Manju Kumari', email: 'manju.kumari@company.com', phone: '9876543244', role: 'member' },
      { name: 'Dinesh Kumar', email: 'dinesh.kumar@company.com', phone: '9876543245', role: 'member' },
      { name: 'Usha Sharma', email: 'usha.sharma@company.com', phone: '9876543246', role: 'member' }
    ];

    // Create users with hashed passwords
    const insertUserStmt = database.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, team_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const userIds = [];
    const defaultPassword = await bcrypt.hash('password123', 12);

    for (const user of users) {
      const userId = uuidv4();
      userIds.push(userId);
      insertUserStmt.run(userId, user.name, user.email, user.phone, defaultPassword, user.role, null);
    }

    console.log('🏢 Creating teams...');

    // Create Teams
    const teams = [
      {
        id: uuidv4(),
        name: 'Management',
        description: 'Executive leadership and strategic planning team',
        project_id: projects[1].id, // Corporate Operations
        members: userIds.slice(0, 8)
      },
      {
        id: uuidv4(),
        name: 'Engineering',
        description: 'Core engineering team for design and development',
        project_id: projects[2].id, // Internal Engineering
        members: userIds.slice(8, 20)
      },
      {
        id: uuidv4(),
        name: 'Process Engineering',
        description: 'Process design and optimization specialists',
        project_id: projects[0].id, // Minda Plant Setup
        members: userIds.slice(20, 27)
      },
      {
        id: uuidv4(),
        name: 'Plant Operations',
        description: 'Manufacturing operations and maintenance team',
        project_id: projects[0].id, // Minda Plant Setup
        members: userIds.slice(27, 37)
      }
    ];

    const insertTeamStmt = database.prepare(`
      INSERT INTO teams (id, name, description, manager_id, project_id)
      VALUES (?, ?, ?, ?, ?)
    `);

    const teamIds = [];
    teams.forEach((team, index) => {
      teamIds.push(team.id);
      // Assign managers (first member of each team becomes manager)
      const managerId = team.members[0];
      insertTeamStmt.run(team.id, team.name, team.description, managerId, team.project_id);
    });

    // Update users with team assignments
    const updateUserTeamStmt = database.prepare('UPDATE users SET team_id = ? WHERE id = ?');
    teams.forEach(team => {
      team.members.forEach(memberId => {
        updateUserTeamStmt.run(team.id, memberId);
      });
    });

    // Update projects with managers
    const updateProjectManagerStmt = database.prepare('UPDATE projects SET manager_id = ? WHERE id = ?');
    updateProjectManagerStmt.run(userIds[2], projects[0].id); // Amit Patel -> Minda Plant Setup
    updateProjectManagerStmt.run(userIds[0], projects[1].id); // Rajesh Kumar -> Corporate Operations  
    updateProjectManagerStmt.run(userIds[3], projects[2].id); // Deepika Singh -> Internal Engineering

    console.log('📅 Creating meetings...');

    // Create Sample Meetings
    const meetings = [
      {
        id: uuidv4(),
        title: 'Weekly Plant Setup Review',
        type: 'weekly',
        project_id: projects[0].id,
        created_by: userIds[2], // Amit Patel
        meeting_date: '2024-03-08 10:00:00',
        attendees: JSON.stringify([userIds[2], userIds[4], userIds[20], userIds[21], userIds[27]]),
        summary: 'Reviewed electrical installation progress, discussed panel placement issues, and planned next week activities'
      },
      {
        id: uuidv4(),
        title: 'CEO Monthly Review',
        type: 'ceo',
        project_id: projects[1].id,
        created_by: userIds[0], // Rajesh Kumar
        meeting_date: '2024-03-05 14:00:00',
        attendees: JSON.stringify([userIds[0], userIds[1], userIds[2], userIds[3], userIds[4]]),
        summary: 'Monthly business review covering all projects, budget discussions, and strategic planning for Q2'
      },
      {
        id: uuidv4(),
        title: 'Engineering Sprint Planning',
        type: 'weekly',
        project_id: projects[2].id,
        created_by: userIds[3], // Deepika Singh
        meeting_date: '2024-03-06 09:00:00',
        attendees: JSON.stringify([userIds[3], userIds[8], userIds[9], userIds[10], userIds[11]]),
        summary: 'Sprint planning for R&D projects, resource allocation, and technical milestone planning'
      },
      {
        id: uuidv4(),
        title: 'Cross-functional Coordination',
        type: 'cross_functional',
        project_id: projects[0].id,
        created_by: userIds[4], // Vikash Gupta
        meeting_date: '2024-03-07 16:00:00',
        attendees: JSON.stringify([userIds[4], userIds[20], userIds[27], userIds[8], userIds[12]]),
        summary: 'Coordination between engineering and operations teams for smooth plant commissioning'
      },
      {
        id: uuidv4(),
        title: 'Daily Standup - Operations',
        type: 'daily',
        project_id: projects[0].id,
        created_by: userIds[27], // Ramesh Pal
        meeting_date: '2024-03-09 08:30:00',
        attendees: JSON.stringify([userIds[27], userIds[28], userIds[29], userIds[30]]),
        summary: 'Daily operational updates, safety briefing, and immediate action items discussion'
      }
    ];

    const insertMeetingStmt = database.prepare(`
      INSERT INTO meetings (id, title, type, project_id, created_by, meeting_date, attendees, summary)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    meetings.forEach(meeting => {
      insertMeetingStmt.run(
        meeting.id, meeting.title, meeting.type, meeting.project_id,
        meeting.created_by, meeting.meeting_date, meeting.attendees, meeting.summary
      );
    });

    console.log('📋 Creating action items...');

    // Create Action Items with realistic scenarios
    const actionItems = [
      // From Weekly Plant Setup Review Meeting
      {
        id: uuidv4(),
        meeting_id: meetings[0].id,
        project_id: projects[0].id,
        title: 'Finalize electrical panel placement in Building A',
        description: 'Work with electrical contractor to determine optimal placement for main distribution panels considering safety clearances and maintenance access',
        type: 'action',
        status: 'in_progress',
        priority: 'high',
        assigned_to: userIds[20], // Dr. Ashok Mehta
        assigned_by: userIds[2], // Amit Patel
        source: 'meeting',
        target_date: '2024-03-12'
      },
      {
        id: uuidv4(),
        meeting_id: meetings[0].id,
        project_id: projects[0].id,
        title: 'Submit fire safety compliance documentation',
        description: 'Prepare and submit all required fire safety documents to local authorities for Building A and B',
        type: 'action',
        status: 'open',
        priority: 'critical',
        assigned_to: userIds[21], // Neha Kapoor
        assigned_by: userIds[2], // Amit Patel
        source: 'meeting',
        target_date: '2024-03-10'
      },
      {
        id: uuidv4(),
        meeting_id: meetings[0].id,
        project_id: projects[0].id,
        title: 'Order backup generator for critical systems',
        description: 'Procure 500KVA diesel generator for backup power during outages, coordinate with vendor for installation timeline',
        type: 'action',
        status: 'open',
        priority: 'medium',
        assigned_to: userIds[27], // Ramesh Pal
        assigned_by: userIds[2], // Amit Patel
        source: 'meeting',
        target_date: '2024-03-15'
      },

      // From CEO Monthly Review
      {
        id: uuidv4(),
        meeting_id: meetings[1].id,
        project_id: projects[1].id,
        title: 'Prepare Q1 financial report',
        description: 'Compile comprehensive Q1 financial report including all project expenditures, revenue projections, and budget variance analysis',
        type: 'action',
        status: 'open',
        priority: 'high',
        assigned_to: userIds[5], // Sunita Verma
        assigned_by: userIds[0], // Rajesh Kumar
        source: 'meeting',
        target_date: '2024-03-20'
      },
      {
        id: uuidv4(),
        meeting_id: meetings[1].id,
        project_id: projects[1].id,
        title: 'Review vendor contracts for cost optimization',
        description: 'Analyze all major vendor contracts to identify cost-saving opportunities and renegotiation possibilities',
        type: 'action',
        status: 'in_progress',
        priority: 'medium',
        assigned_to: userIds[6], // Manoj Thakur
        assigned_by: userIds[0], // Rajesh Kumar
        source: 'meeting',
        target_date: '2024-03-25'
      },

      // From Engineering Sprint Planning
      {
        id: uuidv4(),
        meeting_id: meetings[2].id,
        project_id: projects[2].id,
        title: 'Complete prototype testing for new product line',
        description: 'Finalize testing protocol and complete validation testing for the new automotive component prototype',
        type: 'action',
        status: 'in_progress',
        priority: 'high',
        assigned_to: userIds[8], // Suresh Reddy
        assigned_by: userIds[3], // Deepika Singh
        source: 'meeting',
        target_date: '2024-03-14'
      },
      {
        id: uuidv4(),
        meeting_id: meetings[2].id,
        project_id: projects[2].id,
        title: 'Update CAD drawings for manufacturing floor layout',
        description: 'Revise CAD drawings based on latest feedback from operations team and finalize for approval',
        type: 'action',
        status: 'open',
        priority: 'medium',
        assigned_to: userIds[9], // Anita Kulkarni
        assigned_by: userIds[3], // Deepika Singh
        source: 'meeting',
        target_date: '2024-03-16'
      },

      // WhatsApp-sourced action items
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[0].id,
        title: 'Emergency repair of water pump in Building C',
        description: 'Water pump failed this morning, need immediate replacement to avoid production delays',
        type: 'action',
        status: 'closed',
        priority: 'critical',
        assigned_to: userIds[28], // Geeta Devi
        assigned_by: userIds[27], // Ramesh Pal
        source: 'whatsapp',
        source_reference: 'WhatsApp group: Plant Operations',
        target_date: '2024-03-08',
        closed_date: '2024-03-08 14:30:00'
      },
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[2].id,
        title: 'Update safety training materials',
        description: 'Received feedback from safety audit, need to update training materials to include new protocols',
        type: 'action',
        status: 'in_progress',
        priority: 'medium',
        assigned_to: userIds[11], // Meera Agarwal
        assigned_by: userIds[8], // Suresh Reddy
        source: 'whatsapp',
        source_reference: 'WhatsApp chat with Safety Officer',
        target_date: '2024-03-18'
      },

      // Email-sourced action items
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[1].id,
        title: 'Respond to client inquiry about delivery timelines',
        description: 'Client sent email asking about delivery schedule for their orders, need to provide detailed timeline',
        type: 'action',
        status: 'open',
        priority: 'high',
        assigned_to: userIds[6], // Manoj Thakur
        assigned_by: userIds[1], // Priya Sharma
        source: 'email',
        source_reference: 'Email from client@majorclient.com',
        target_date: '2024-03-11'
      },
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[0].id,
        title: 'Submit environmental clearance documents',
        description: 'Government office requesting additional environmental compliance documents for final clearance',
        type: 'action',
        status: 'overdue',
        priority: 'critical',
        assigned_to: userIds[22], // Harish Chand
        assigned_by: userIds[4], // Vikash Gupta
        source: 'email',
        source_reference: 'Email from Environmental Board',
        target_date: '2024-03-05'
      },

      // Direct action items
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[2].id,
        title: 'Inventory audit for Q1 closing',
        description: 'Complete physical inventory count and reconciliation for quarter-end financial closing',
        type: 'action',
        status: 'open',
        priority: 'medium',
        assigned_to: userIds[13], // Sanjay Mishra
        assigned_by: userIds[5], // Sunita Verma
        source: 'direct',
        target_date: '2024-03-31'
      },
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[0].id,
        title: 'Install new quality control equipment',
        description: 'Set up and calibrate new CMM machine for precision measurement in quality control lab',
        type: 'action',
        status: 'in_progress',
        priority: 'medium',
        assigned_to: userIds[23], // Lakshmi Iyer
        assigned_by: userIds[20], // Dr. Ashok Mehta
        source: 'direct',
        target_date: '2024-03-20'
      },

      // Additional overdue items for realism
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[1].id,
        title: 'Annual insurance policy renewal',
        description: 'Renew comprehensive insurance policies for plant and equipment before expiration',
        type: 'action',
        status: 'overdue',
        priority: 'high',
        assigned_to: userIds[7], // Kavita Joshi
        assigned_by: userIds[0], // Rajesh Kumar
        source: 'direct',
        target_date: '2024-03-01'
      },
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[0].id,
        title: 'Complete electrical safety inspection',
        description: 'Schedule and complete mandatory electrical safety inspection for all new installations',
        type: 'action',
        status: 'overdue',
        priority: 'critical',
        assigned_to: userIds[24], // Sachin Jain
        assigned_by: userIds[2], // Amit Patel
        source: 'direct',
        target_date: '2024-03-03'
      },

      // Some closed items for completion stats
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[2].id,
        title: 'Complete vendor onboarding for new suppliers',
        description: 'Finalize onboarding process for three new component suppliers including documentation and agreements',
        type: 'action',
        status: 'closed',
        priority: 'medium',
        assigned_to: userIds[14], // Pooja Nair
        assigned_by: userIds[3], // Deepika Singh
        source: 'direct',
        target_date: '2024-02-28',
        closed_date: '2024-02-26 16:00:00'
      },
      {
        id: uuidv4(),
        meeting_id: null,
        project_id: projects[0].id,
        title: 'Installation of HVAC system in office area',
        description: 'Complete installation and commissioning of air conditioning system for administrative offices',
        type: 'action',
        status: 'closed',
        priority: 'medium',
        assigned_to: userIds[29], // Shanti Lal
        assigned_by: userIds[27], // Ramesh Pal
        source: 'direct',
        target_date: '2024-02-25',
        closed_date: '2024-02-24 12:00:00'
      },

      // Information and decision type items
      {
        id: uuidv4(),
        meeting_id: meetings[1].id,
        project_id: projects[1].id,
        title: 'Market research findings on competitor pricing',
        description: 'Research shows competitors have reduced pricing by 8-12% in Q1, need strategy discussion',
        type: 'info',
        status: 'open',
        priority: 'medium',
        assigned_to: userIds[6], // Manoj Thakur
        assigned_by: userIds[1], // Priya Sharma
        source: 'meeting',
        target_date: '2024-03-15'
      },
      {
        id: uuidv4(),
        meeting_id: meetings[2].id,
        project_id: projects[2].id,
        title: 'Decision needed: Technology stack for new automation project',
        description: 'Need to decide between PLC-based vs PC-based automation solution for the new production line',
        type: 'decision',
        status: 'open',
        priority: 'high',
        assigned_to: userIds[8], // Suresh Reddy
        assigned_by: userIds[3], // Deepika Singh
        source: 'meeting',
        target_date: '2024-03-12'
      }
    ];

    const insertActionItemStmt = database.prepare(`
      INSERT INTO action_items (
        id, meeting_id, project_id, title, description, type, status,
        priority, assigned_to, assigned_by, source, source_reference, target_date, closed_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    actionItems.forEach(item => {
      insertActionItemStmt.run(
        item.id, item.meeting_id, item.project_id, item.title, item.description,
        item.type, item.status, item.priority, item.assigned_to, item.assigned_by,
        item.source, item.source_reference || null, item.target_date, item.closed_date || null
      );
    });

    console.log('💬 Creating action remarks...');

    // Create realistic action remarks showing progress
    const remarks = [
      {
        id: uuidv4(),
        action_item_id: actionItems[0].id, // Electrical panel placement
        user_id: userIds[20], // Dr. Ashok Mehta
        remark: 'Met with electrical contractor today. Identified 3 potential locations. Need to check with safety team on clearance requirements.',
        status_update: null
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[0].id,
        user_id: userIds[20],
        remark: 'Safety clearances confirmed for Location B. Contractor will submit detailed drawings by tomorrow.',
        status_update: 'in_progress'
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[1].id, // Fire safety documentation
        user_id: userIds[21], // Neha Kapoor
        remark: 'Collected all documents from contractors. Working on compilation and review. Should be ready for submission by deadline.',
        status_update: null
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[5].id, // Prototype testing
        user_id: userIds[8], // Suresh Reddy
        remark: 'Completed initial testing phase. Found minor issues with tolerance levels. Running additional tests with modified parameters.',
        status_update: null
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[7].id, // Emergency water pump repair
        user_id: userIds[28], // Geeta Devi
        remark: 'Pump replaced successfully. New pump is running normally. Added to preventive maintenance schedule.',
        status_update: 'closed'
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[8].id, // Safety training update
        user_id: userIds[11], // Meera Agarwal
        remark: 'Reviewed audit feedback. Started updating materials with new safety protocols. About 60% complete.',
        status_update: 'in_progress'
      },
      {
        id: uuidv4(),
        action_item_id: actionItems[11].id, // Environmental documents
        user_id: userIds[22], // Harish Chand
        remark: 'Documents were delayed due to consultant availability. Working with external consultant to expedite submission.',
        status_update: null
      }
    ];

    const insertRemarkStmt = database.prepare(`
      INSERT INTO action_remarks (id, action_item_id, user_id, remark, status_update)
      VALUES (?, ?, ?, ?, ?)
    `);

    remarks.forEach(remark => {
      insertRemarkStmt.run(remark.id, remark.action_item_id, remark.user_id, remark.remark, remark.status_update);
    });

    console.log('📄 Creating documents...');

    // Create document entries
    const documents = [
      {
        id: uuidv4(),
        title: 'Office Design Layout - Final',
        description: 'Detailed architectural layout for new office space including furniture placement and workspace design',
        project_id: projects[0].id,
        type: 'design',
        source: 'upload',
        created_by: userIds[9] // Anita Kulkarni
      },
      {
        id: uuidv4(),
        title: 'Electrical Panel Placement Specifications',
        description: 'Technical specifications and safety requirements for electrical panel placement in manufacturing area',
        project_id: projects[0].id,
        type: 'specification',
        source: 'meeting',
        created_by: userIds[20] // Dr. Ashok Mehta
      }
    ];

    const insertDocumentStmt = database.prepare(`
      INSERT INTO documents (id, title, description, project_id, type, source, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    documents.forEach(doc => {
      insertDocumentStmt.run(doc.id, doc.title, doc.description, doc.project_id, doc.type, doc.source, doc.created_by);
    });

    console.log('📝 Creating document reviews...');

    // Create document reviews
    const documentReviews = [
      {
        id: uuidv4(),
        document_id: documents[0].id, // Office Design Layout
        assigned_to: userIds[2], // Amit Patel
        status: 'reviewed',
        feedback: 'Layout looks good overall. Suggest moving the conference room closer to the main entrance for better client access.',
        due_date: '2024-03-10',
        completed_at: '2024-03-08 14:20:00'
      },
      {
        id: uuidv4(),
        document_id: documents[0].id,
        assigned_to: userIds[4], // Vikash Gupta
        status: 'pending',
        feedback: null,
        due_date: '2024-03-12',
        completed_at: null
      },
      {
        id: uuidv4(),
        document_id: documents[1].id, // Electrical Panel Specs
        assigned_to: userIds[27], // Ramesh Pal
        status: 'reviewed',
        feedback: 'Specifications are comprehensive. Maintenance access requirements are well addressed. Approved for implementation.',
        due_date: '2024-03-11',
        completed_at: '2024-03-09 10:15:00'
      }
    ];

    const insertDocumentReviewStmt = database.prepare(`
      INSERT INTO document_reviews (id, document_id, assigned_to, status, feedback, due_date, completed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    documentReviews.forEach(review => {
      insertDocumentReviewStmt.run(
        review.id, review.document_id, review.assigned_to, review.status,
        review.feedback, review.due_date, review.completed_at
      );
    });

    console.log('🔔 Creating notifications...');

    // Create some sample notifications
    const notifications = [
      {
        id: uuidv4(),
        user_id: userIds[21], // Neha Kapoor
        type: 'overdue',
        reference_type: 'action_item',
        reference_id: actionItems[1].id,
        message: 'Fire safety compliance documentation is overdue',
        read: false
      },
      {
        id: uuidv4(),
        user_id: userIds[22], // Harish Chand
        type: 'overdue',
        reference_type: 'action_item',
        reference_id: actionItems[11].id,
        message: 'Environmental clearance documents submission is overdue',
        read: false
      },
      {
        id: uuidv4(),
        user_id: userIds[4], // Vikash Gupta
        type: 'review_due',
        reference_type: 'document_review',
        reference_id: documentReviews[1].id,
        message: 'Document review for "Office Design Layout - Final" is due in 2 days',
        read: false
      },
      {
        id: uuidv4(),
        user_id: userIds[8], // Suresh Reddy
        type: 'assignment',
        reference_type: 'action_item',
        reference_id: actionItems[18].id,
        message: 'New action item assigned: "Decision needed: Technology stack for new automation project"',
        read: true
      }
    ];

    const insertNotificationStmt = database.prepare(`
      INSERT INTO notifications (id, user_id, type, reference_type, reference_id, message, read)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    notifications.forEach(notification => {
      insertNotificationStmt.run(
        notification.id, notification.user_id, notification.type,
        notification.reference_type, notification.reference_id,
        notification.message, notification.read ? 1 : 0
      );
    });

    // Update meeting action item counts
    const updateMeetingCountsStmt = database.prepare(`
      UPDATE meetings 
      SET action_items_count = (
        SELECT COUNT(*) FROM action_items WHERE meeting_id = meetings.id
      )
    `);
    updateMeetingCountsStmt.run();

    console.log('✅ Database seeding completed successfully!');
    console.log(`📊 Created:
    • 3 Projects (Minda Plant Setup, Corporate Operations, Internal Engineering)
    • 4 Teams (Management: 8, Engineering: 12, Process Engineering: 7, Plant Operations: 10)
    • 37 Users across all teams with realistic names and roles
    • 5 Meetings (weekly reviews, CEO meeting, sprint planning, coordination, daily standup)
    • ${actionItems.length} Action Items with various statuses and sources
    • ${remarks.length} Action remarks showing progress updates
    • ${documents.length} Documents with reviews
    • ${notifications.length} Notifications for overdue items and assignments`);

    console.log(`
🔑 Default Login Credentials:
   Email: rajesh.kumar@company.com (Admin)
   Password: password123
   
   Email: priya.sharma@company.com (Admin)  
   Password: password123
   
   Email: amit.patel@company.com (Manager - Minda Plant)
   Password: password123`);

  } catch (error) {
    console.error('❌ Database seeding failed:', error);
    throw error;
  }
}

// Export for use in other files
module.exports = { seedDatabase };

// Run if called directly
if (require.main === module) {
  seedDatabase()
    .then(() => {
      console.log('🌟 Seeding completed successfully');
      process.exit(0);
    })
    .catch(error => {
      console.error('Failed to seed database:', error);
      process.exit(1);
    });
}