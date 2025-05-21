const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * Answer Schema
 * Represents a single answer option for a question
 */
const AnswerSchema = new mongoose.Schema({
  text_en: {
    type: String,
    required: [true, 'Answer text in English is required']
  },
  text_hi: {
    type: String,
    required: [true, 'Answer text in Hindi is required']
  }
});

/**
 * Question Schema
 * Represents a single question in a test
 */
const QuestionSchema = new mongoose.Schema({
  text_en: {
    type: String,
    required: [true, 'Question text in English is required']
  },
  text_hi: {
    type: String,
    required: [true, 'Question text in Hindi is required']
  },
  answers: {
    type: [AnswerSchema],
    validate: {
      validator: function(answers) {
        return answers && answers.length > 0;
      },
      message: 'At least one answer is required for each question'
    }
  },
  is_bmi_question: {
    type: Boolean,
    default: false
  }
});

/**
 * Test Schema
 * Represents a test with multiple questions
 */
const TestSchema = new mongoose.Schema({
  product_id: {
    type: Schema.Types.ObjectId,
    ref: 'Product',
    required: [true, 'Product ID is required']
  },
  title_en: {
    type: String,
    required: [true, 'Test title in English is required'],
    trim: true,
    maxlength: [100, 'Test title cannot be more than 100 characters']
  },
  title_hi: {
    type: String,
    required: [true, 'Test title in Hindi is required'],
    trim: true,
    maxlength: [100, 'Test title cannot be more than 100 characters']
  },
  questions: {
    type: [QuestionSchema],
    validate: {
      validator: function(questions) {
        return questions && questions.length > 0;
      },
      message: 'At least one question is required for a test'
    }
  },
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
});

// Update the 'updated_at' field before saving
TestSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

module.exports = mongoose.model('Test', TestSchema);
