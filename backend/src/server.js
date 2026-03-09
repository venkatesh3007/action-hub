const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');

const database = require('./models/database');

// Import routes
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const projectRoutes = require('./routes/projects');
const teamRoutes = require('./routes/teams');
const meetingRoutes = require('./routes/meetings');
const actionItemRoutes = require('./routes/action-items');
const documentRoutes = require('./routes/documents');
const dashboardRoutes = require('./routes/dashboard');
const notificationRoutes = require('./routes/notifications');

const app = express();

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: process.env.NODE_ENV === 'production' ? 1000 : 10000, // Production: 1000 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
    code: 'RATE_LIMIT_EXCEEDED'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Security and middleware
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"]
    }
  }
}));

app.use(cors({
  origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(compression());

// Logging
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
app.use('/api/', limiter);

// Health check endpoint
app.get('/health', (req, res) => {
  const dbHealth = database.healthCheck();
  const dbStats = database.getStats();
  
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'ActionHub Backend API',
    version: '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    database: {
      ...dbHealth,
      stats: dbStats
    },
    uptime: process.uptime()
  });
});

// API Documentation
app.get('/api', (req, res) => {
  res.json({
    name: 'ActionHub Backend API',
    version: '1.0.0',
    description: 'Project Management Backend for Manufacturing Company',
    documentation: {
      auth: {
        login: 'POST /api/auth/login',
        register: 'POST /api/auth/register'
      },
      users: {
        list: 'GET /api/users',
        create: 'POST /api/users',
        get: 'GET /api/users/:id',
        update: 'PUT /api/users/:id',
        dashboard: 'GET /api/users/:id/dashboard'
      },
      projects: {
        list: 'GET /api/projects',
        create: 'POST /api/projects',
        get: 'GET /api/projects/:id',
        update: 'PUT /api/projects/:id',
        delete: 'DELETE /api/projects/:id',
        stats: 'GET /api/projects/:id/stats'
      },
      teams: {
        list: 'GET /api/teams',
        create: 'POST /api/teams',
        get: 'GET /api/teams/:id',
        update: 'PUT /api/teams/:id',
        delete: 'DELETE /api/teams/:id',
        members: 'GET /api/teams/:id/members',
        addMember: 'POST /api/teams/:id/members'
      },
      meetings: {
        list: 'GET /api/meetings',
        create: 'POST /api/meetings',
        get: 'GET /api/meetings/:id',
        update: 'PUT /api/meetings/:id',
        delete: 'DELETE /api/meetings/:id',
        bulkActionItems: 'POST /api/meetings/:id/action-items'
      },
      actionItems: {
        list: 'GET /api/action-items',
        create: 'POST /api/action-items',
        bulk: 'POST /api/action-items/bulk',
        get: 'GET /api/action-items/:id',
        update: 'PUT /api/action-items/:id',
        delete: 'DELETE /api/action-items/:id',
        remarks: 'GET /api/action-items/:id/remarks',
        addRemark: 'POST /api/action-items/:id/remarks',
        overdue: 'GET /api/action-items/overdue',
        stats: 'GET /api/action-items/stats'
      },
      documents: {
        list: 'GET /api/documents',
        create: 'POST /api/documents',
        get: 'GET /api/documents/:id',
        update: 'PUT /api/documents/:id',
        delete: 'DELETE /api/documents/:id',
        createReviews: 'POST /api/documents/:id/reviews',
        getReviews: 'GET /api/documents/:id/reviews',
        submitReview: 'PUT /api/documents/:id/reviews/:reviewId',
        consolidated: 'GET /api/documents/:id/consolidated'
      },
      dashboard: {
        user: 'GET /api/dashboard/:userId',
        project: 'GET /api/dashboard/project/:projectId',
        team: 'GET /api/dashboard/team/:teamId',
        overview: 'GET /api/dashboard/overview'
      },
      notifications: {
        list: 'GET /api/notifications/:userId',
        markRead: 'PUT /api/notifications/:id/read',
        markAllRead: 'PUT /api/notifications/:userId/read-all'
      }
    },
    features: [
      'JWT Authentication with role-based access',
      'Project and team management',
      'Meeting management with action items',
      'Action item tracking with remarks',
      'Document management and reviews',
      'Real-time notifications',
      'Comprehensive dashboards',
      'Advanced filtering and search'
    ]
  });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/action-items', actionItemRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);

// Serve static files (uploaded documents)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 404 handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'API endpoint not found',
    code: 'ENDPOINT_NOT_FOUND',
    method: req.method,
    path: req.path,
    message: `${req.method} ${req.originalUrl} is not a valid endpoint`,
    availableEndpoints: '/api'
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);

  // Determine error status
  let status = err.status || err.statusCode || 500;
  let code = err.code || 'INTERNAL_ERROR';
  let message = err.message || 'Internal Server Error';

  // Handle specific error types
  if (err.name === 'ValidationError') {
    status = 400;
    code = 'VALIDATION_ERROR';
  } else if (err.name === 'UnauthorizedError' || err.name === 'JsonWebTokenError') {
    status = 401;
    code = 'UNAUTHORIZED';
    message = 'Invalid or expired token';
  } else if (err.code === 'SQLITE_CONSTRAINT') {
    status = 409;
    code = 'CONSTRAINT_VIOLATION';
    message = 'Database constraint violation';
  }

  res.status(status).json({
    error: message,
    code,
    timestamp: new Date().toISOString(),
    path: req.path,
    method: req.method,
    ...(process.env.NODE_ENV === 'development' && { 
      stack: err.stack,
      details: err 
    })
  });
});

// 404 handler for non-API routes
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Route not found',
    message: `${req.method} ${req.originalUrl} is not available`,
    availableRoutes: {
      health: 'GET /health',
      api: 'GET /api',
      documentation: 'Visit /api for complete API documentation'
    }
  });
});

// Server startup
async function startServer() {
  try {
    const PORT = process.env.PORT || 3000;
    
    const server = app.listen(PORT, () => {
      console.log(`🚀 ActionHub Backend running on port ${PORT}`);
      console.log(`📚 API documentation: http://localhost:${PORT}/api`);
      console.log(`🏥 Health check: http://localhost:${PORT}/health`);
      console.log(`📊 Database stats:`, database.getStats());
      console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    // Graceful shutdown
    const gracefulShutdown = (signal) => {
      console.log(`\n${signal} received. Shutting down gracefully...`);
      server.close(() => {
        console.log('HTTP server closed');
        database.close();
        console.log('Database connection closed');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

    return server;
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Only start server if this file is run directly
if (require.main === module) {
  startServer();
}

module.exports = app;