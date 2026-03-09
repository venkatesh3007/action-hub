const Joi = require('joi');

// Common validation patterns
const idSchema = Joi.string().uuid().required();
const optionalIdSchema = Joi.string().uuid().optional();
const nameSchema = Joi.string().min(2).max(100).required();
const emailSchema = Joi.string().email().required();
const phoneSchema = Joi.string().pattern(/^[6-9]\d{9}$/).optional();
const passwordSchema = Joi.string().min(6).max(50).required();
const dateSchema = Joi.date().iso().optional();
const textSchema = Joi.string().max(1000).optional();
const longTextSchema = Joi.string().max(5000).optional();

// User validation schemas
const userSchemas = {
  login: Joi.object({
    email: emailSchema,
    password: passwordSchema
  }),

  register: Joi.object({
    name: nameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    role: Joi.string().valid('admin', 'manager', 'member').default('member'),
    team_id: optionalIdSchema
  }),

  update: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    email: Joi.string().email().optional(),
    phone: phoneSchema,
    role: Joi.string().valid('admin', 'manager', 'member').optional(),
    team_id: optionalIdSchema,
    is_active: Joi.boolean().optional()
  })
};

// Project validation schemas
const projectSchemas = {
  create: Joi.object({
    name: nameSchema,
    description: textSchema,
    status: Joi.string().valid('active', 'completed', 'on_hold', 'cancelled').default('active'),
    manager_id: optionalIdSchema,
    start_date: dateSchema,
    target_date: dateSchema
  }),

  update: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    description: textSchema,
    status: Joi.string().valid('active', 'completed', 'on_hold', 'cancelled').optional(),
    manager_id: optionalIdSchema,
    start_date: dateSchema,
    target_date: dateSchema
  })
};

// Team validation schemas
const teamSchemas = {
  create: Joi.object({
    name: nameSchema,
    description: textSchema,
    manager_id: optionalIdSchema,
    project_id: optionalIdSchema
  }),

  update: Joi.object({
    name: Joi.string().min(2).max(100).optional(),
    description: textSchema,
    manager_id: optionalIdSchema,
    project_id: optionalIdSchema
  }),

  addMember: Joi.object({
    user_id: idSchema
  })
};

// Meeting validation schemas
const meetingSchemas = {
  create: Joi.object({
    title: nameSchema,
    type: Joi.string().valid('weekly', 'daily', 'townhall', 'ceo', 'cross_functional', 'ad_hoc').required(),
    project_id: optionalIdSchema,
    meeting_date: Joi.date().iso().required(),
    attendees: Joi.array().items(Joi.string().uuid()).min(1).required(),
    summary: longTextSchema
  }),

  update: Joi.object({
    title: Joi.string().min(2).max(100).optional(),
    type: Joi.string().valid('weekly', 'daily', 'townhall', 'ceo', 'cross_functional', 'ad_hoc').optional(),
    project_id: optionalIdSchema,
    meeting_date: Joi.date().iso().optional(),
    attendees: Joi.array().items(Joi.string().uuid()).optional(),
    summary: longTextSchema
  }),

  bulkActionItems: Joi.object({
    action_items: Joi.array().items(Joi.object({
      title: nameSchema,
      description: textSchema,
      type: Joi.string().valid('action', 'info', 'decision').default('action'),
      priority: Joi.string().valid('critical', 'high', 'medium', 'low').default('medium'),
      assigned_to: optionalIdSchema,
      target_date: dateSchema
    })).min(1).required()
  })
};

// Action Item validation schemas
const actionItemSchemas = {
  create: Joi.object({
    meeting_id: optionalIdSchema,
    project_id: idSchema,
    title: nameSchema,
    description: longTextSchema,
    type: Joi.string().valid('action', 'info', 'decision').default('action'),
    priority: Joi.string().valid('critical', 'high', 'medium', 'low').default('medium'),
    assigned_to: optionalIdSchema,
    source: Joi.string().valid('meeting', 'whatsapp', 'email', 'direct').default('direct'),
    source_reference: textSchema,
    target_date: dateSchema
  }),

  update: Joi.object({
    title: Joi.string().min(2).max(100).optional(),
    description: longTextSchema,
    type: Joi.string().valid('action', 'info', 'decision').optional(),
    status: Joi.string().valid('open', 'in_progress', 'closed', 'overdue').optional(),
    priority: Joi.string().valid('critical', 'high', 'medium', 'low').optional(),
    assigned_to: optionalIdSchema,
    target_date: dateSchema
  }),

  bulk: Joi.object({
    items: Joi.array().items(Joi.object({
      project_id: idSchema,
      title: nameSchema,
      description: longTextSchema,
      type: Joi.string().valid('action', 'info', 'decision').default('action'),
      priority: Joi.string().valid('critical', 'high', 'medium', 'low').default('medium'),
      assigned_to: optionalIdSchema,
      source: Joi.string().valid('meeting', 'whatsapp', 'email', 'direct').required(),
      source_reference: textSchema,
      target_date: dateSchema
    })).min(1).required()
  }),

  remark: Joi.object({
    remark: Joi.string().min(1).max(2000).required(),
    status_update: Joi.string().valid('open', 'in_progress', 'closed', 'overdue').optional()
  })
};

// Document validation schemas
const documentSchemas = {
  create: Joi.object({
    title: nameSchema,
    description: longTextSchema,
    project_id: optionalIdSchema,
    file_url: Joi.string().uri().optional(),
    file_type: Joi.string().max(50).optional(),
    type: Joi.string().valid('design', 'specification', 'report', 'feedback', 'proposal', 'manual').required(),
    source: Joi.string().valid('email', 'upload', 'whatsapp', 'meeting').default('upload')
  }),

  update: Joi.object({
    title: Joi.string().min(2).max(100).optional(),
    description: longTextSchema,
    project_id: optionalIdSchema,
    file_url: Joi.string().uri().optional(),
    file_type: Joi.string().max(50).optional(),
    type: Joi.string().valid('design', 'specification', 'report', 'feedback', 'proposal', 'manual').optional(),
    source: Joi.string().valid('email', 'upload', 'whatsapp', 'meeting').optional()
  }),

  createReviews: Joi.object({
    reviewers: Joi.array().items(Joi.object({
      assigned_to: idSchema,
      due_date: dateSchema
    })).min(1).required()
  }),

  submitReview: Joi.object({
    feedback: Joi.string().min(1).max(5000).required()
  })
};

// Query parameter validation
const querySchemas = {
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string().max(50).optional(),
    order: Joi.string().valid('asc', 'desc').default('desc')
  }),

  actionItemFilters: Joi.object({
    project_id: optionalIdSchema,
    assigned_to: optionalIdSchema,
    status: Joi.string().valid('open', 'in_progress', 'closed', 'overdue').optional(),
    priority: Joi.string().valid('critical', 'high', 'medium', 'low').optional(),
    source: Joi.string().valid('meeting', 'whatsapp', 'email', 'direct').optional(),
    overdue: Joi.boolean().optional(),
    start_date: dateSchema,
    end_date: dateSchema,
    search: Joi.string().max(100).optional()
  }),

  meetingFilters: Joi.object({
    project_id: optionalIdSchema,
    type: Joi.string().valid('weekly', 'daily', 'townhall', 'ceo', 'cross_functional', 'ad_hoc').optional(),
    start_date: dateSchema,
    end_date: dateSchema,
    attendee: optionalIdSchema
  }),

  documentFilters: Joi.object({
    project_id: optionalIdSchema,
    type: Joi.string().valid('design', 'specification', 'report', 'feedback', 'proposal', 'manual').optional(),
    source: Joi.string().valid('email', 'upload', 'whatsapp', 'meeting').optional(),
    created_by: optionalIdSchema
  })
};

// Validation middleware
const validate = (schema, property = 'body') => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message,
        value: detail.context.value
      }));

      return res.status(400).json({
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: errors
      });
    }

    req[property] = value;
    next();
  };
};

// Combine pagination and filters for common use cases
const validateListQuery = (filterSchema) => {
  const combinedSchema = Joi.object({
    ...querySchemas.pagination.describe().keys,
    ...filterSchema.describe().keys
  });

  return validate(combinedSchema, 'query');
};

module.exports = {
  userSchemas,
  projectSchemas,
  teamSchemas,
  meetingSchemas,
  actionItemSchemas,
  documentSchemas,
  querySchemas,
  validate,
  validateListQuery
};