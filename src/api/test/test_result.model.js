/**
 * Test Result Model
 * Stores user test results and answers
 */
const mongoose = require('mongoose');

const answer_schema = new mongoose.Schema(
  {
    question: {
      type: Object,
      required: [true, 'Question is required'],
      text: String,
      options: [{ text: String }]
    },
    selected_option: {
      type: Object,
      required: [true, 'Selected option is required'],
      text: String
    }
  },
  { _id: false }
);

const test_result_schema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User is required']
    },
    test: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Test',
      required: [true, 'Test is required']
    },
    answers: [answer_schema],
    completed: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

const TestResult = mongoose.model('TestResult', test_result_schema);

module.exports = TestResult;
