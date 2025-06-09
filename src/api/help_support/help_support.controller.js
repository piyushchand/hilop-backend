/**
 * Help & Support Controller
 * Handles CRUD operations for help topics and FAQs
 */
const HelpTopic = require('./help_support.model');
const { body, param, query, validationResult } = require('express-validator');
const async_handler = require('../../../middleware/async');
const ErrorResponse = require('../../../utils/errorResponse');

/**
 * Get all topics
 * @route GET /api/v1/help-support
 * @access Public
 */
const get_all_topics = async_handler(async (req, res) => {
  const topics = await HelpTopic
    .find()
    .select('title');
  
  res.status(200).json({
    success: true,
    count: topics.length,
    data: topics
  });
});

/**
 * Get a single topic with FAQs
 * @route GET /api/v1/help-support/:id
 * @access Public
 */
const get_topic = async_handler(async (req, res, next) => {
  const { id } = req.params;
  
  const topic = await HelpTopic
    .findById(id)
    .select('title faqs');
  
  if (!topic) {
    return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
  }
  
  res.status(200).json({
    success: true,
    data: topic
  });
});

/**
 * Create a new topic
 * @route POST /api/v1/help-support
 * @access Private (Admin)
 */
const create_topic = [
  // Validation middleware
  body('title.en').notEmpty().withMessage('English title is required'),
  body('title.hi').notEmpty().withMessage('Hindi title is required'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { title } = req.body;
    
    const topic = await HelpTopic.create({
      title,
      faqs: []
    });
    
    res.status(201).json({
      success: true,
      data: topic
    });
  })
];

/**
 * Update a topic
 * @route PUT /api/v1/help-support/:id
 * @access Private (Admin)
 */
const update_topic = [
  // Validation middleware
  param('id').isMongoId().withMessage('Invalid topic ID'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { id } = req.params;
    const { title } = req.body;
    
    // Prepare update object
    const update_data = {};
    
    if (title) update_data.title = title;
    
    const topic = await HelpTopic.findByIdAndUpdate(
      id, 
      update_data,
      { new: true, runValidators: true }
    );
    
    if (!topic) {
      return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
    }
    
    res.status(200).json({
      success: true,
      data: topic
    });
  })
];

/**
 * Delete a topic
 * @route DELETE /api/v1/help-support/:id
 * @access Private (Admin)
 */
const delete_topic = async_handler(async (req, res, next) => {
  const { id } = req.params;
  
  const topic = await HelpTopic.findByIdAndDelete(id);
  
  if (!topic) {
    return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
  }
  
  res.status(200).json({
    success: true,
    data: {}
  });
});

/**
 * Add a FAQ to a topic
 * @route POST /api/v1/help-support/:id/faq
 * @access Private (Admin)
 */
const add_faq = [
  // Validation middleware
  param('id').isMongoId().withMessage('Invalid topic ID'),
  body('question.en').notEmpty().withMessage('English question is required'),
  body('question.hi').notEmpty().withMessage('Hindi question is required'),
  body('answer.en').notEmpty().withMessage('English answer is required'),
  body('answer.hi').notEmpty().withMessage('Hindi answer is required'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { id } = req.params;
    const { question, answer } = req.body;
    
    const topic = await HelpTopic.findById(id);
    
    if (!topic) {
      return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
    }
    
    topic.faqs.push({
      question,
      answer
    });
    
    await topic.save();
    
    res.status(201).json({
      success: true,
      data: topic
    });
  })
];

/**
 * Update a FAQ
 * @route PUT /api/v1/help-support/:id/faq/:faq_id
 * @access Private (Admin)
 */
const update_faq = [
  // Validation middleware
  param('id').isMongoId().withMessage('Invalid topic ID'),
  param('faq_id').isMongoId().withMessage('Invalid FAQ ID'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { id, faq_id } = req.params;
    const { question, answer } = req.body;
    
    const topic = await HelpTopic.findById(id);
    
    if (!topic) {
      return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
    }
    
    // Find the FAQ to update
    const faq = topic.faqs.id(faq_id);
    
    if (!faq) {
      return next(new ErrorResponse(`FAQ not found with id: ${faq_id}`, 404));
    }
    
    // Update FAQ fields
    if (question) faq.question = question;
    if (answer) faq.answer = answer;
    
    await topic.save();
    
    res.status(200).json({
      success: true,
      data: topic
    });
  })
];

/**
 * Delete a FAQ
 * @route DELETE /api/v1/help-support/:id/faq/:faq_id
 * @access Private (Admin)
 */
const delete_faq = [
  // Validation middleware
  param('id').isMongoId().withMessage('Invalid topic ID'),
  param('faq_id').isMongoId().withMessage('Invalid FAQ ID'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { id, faq_id } = req.params;
    
    const topic = await HelpTopic.findById(id);
    
    if (!topic) {
      return next(new ErrorResponse(`Topic not found with id: ${id}`, 404));
    }
    
    // Find and remove FAQ
    const faq = topic.faqs.id(faq_id);
    
    if (!faq) {
      return next(new ErrorResponse(`FAQ not found with id: ${faq_id}`, 404));
    }
    
    topic.faqs.pull({ _id: faq_id });
    await topic.save();
    
    res.status(200).json({
      success: true,
      data: {}
    });
  })
];

/**
 * Search topics and FAQs
 * @route GET /api/v1/help-support/search
 * @access Public
 */
const search_help_support = [
  // Validation middleware
  query('q').notEmpty().withMessage('Search query is required'),
  
  async_handler(async (req, res, next) => {
    // Check validation results
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }
    
    const { q, lang = 'en' } = req.query;
    
    // Use aggregate for more control over the search results
    const results = await HelpTopic.aggregate([
      {
        $match: {
          $or: [
            { [`title.${lang}`]: { $regex: q, $options: 'i' } },
            { 'faqs.question.en': { $regex: q, $options: 'i' } },
            { 'faqs.answer.en': { $regex: q, $options: 'i' } }
          ]
        }
      },
      {
        $project: {
          _id: 1,
          title: 1,
          // Filter faqs that match the search term
          matching_faqs: {
            $filter: {
              input: '$faqs',
              as: 'faq',
              cond: {
                $or: [
                  { $regexMatch: { input: `$$faq.question.${lang}`, regex: q, options: 'i' } },
                  { $regexMatch: { input: `$$faq.answer.${lang}`, regex: q, options: 'i' } }
                ]
              }
            }
          }
        }
      }
    ]);
    
    res.status(200).json({
      success: true,
      count: results.length,
      data: results
    });
  })
];

module.exports = {
  get_all_topics,
  get_topic,
  create_topic,
  update_topic,
  delete_topic,
  add_faq,
  update_faq,
  delete_faq,
  search_help_support
};
