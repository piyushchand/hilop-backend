const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * Test Result Schema
 * Stores user's test results and answers
 */
const TestResultSchema = new mongoose.Schema({
  user_id: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  test_id: {
    type: Schema.Types.ObjectId,
    ref: 'Test',
    required: [true, 'Test ID is required']
  },
  answers: [
    {
      question_id: {
        type: Schema.Types.ObjectId,
        required: [true, 'Question ID is required']
      },
      question_text: {
        type: String,
        required: [true, 'Question text is required']
      },
      answer_id: {
        type: Schema.Types.ObjectId,
        required: [true, 'Answer ID is required']
      },
      answer_text: {
        type: String,
        required: [true, 'Answer text is required']
      }
    }
  ],
  bmi_data: {
    height: {
      type: Number,
      default: null
    },
    weight: {
      type: Number,
      default: null
    },
    bmi_value: {
      type: Number,
      default: null
    }
  },
  is_completed: {
    type: Boolean,
    default: false
  },
  completed_at: {
    type: Date,
    default: null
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
TestResultSchema.pre('save', function(next) {
  this.updated_at = Date.now();
  next();
});

module.exports = mongoose.model('TestResult', TestResultSchema);
