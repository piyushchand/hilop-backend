/**
 * Test Model
 * Defines the schema for tests with topics and questions in multiple languages
 */
const mongoose = require('mongoose');

const option_schema = new mongoose.Schema(
  {
    text: {
      en: {
        type: String,
        required: [true, 'Option text in English is required'],
        trim: true
      },
      hi: {
        type: String,
        required: [true, 'Option text in Hindi is required'],
        trim: true
      }
    }
  },
  { _id: false }
);

const question_schema = new mongoose.Schema(
  {
    text: {
      en: {
        type: String,
        required: [true, 'Question text in English is required'],
        trim: true
      },
      hi: {
        type: String,
        required: [true, 'Question text in Hindi is required'],
        trim: true
      }
    },
    options: {
      type: [option_schema],
      validate: {
        validator: function(options) {
          return options && options.length >= 2; // At least 2 options required
        },
        message: 'At least 2 options are required for each question'
      }
    },
    order: {
      type: Number,
      default: 0
    },
    is_active: {
      type: Boolean,
      default: true
    }
  },
  { _id: false }
);

const test_schema = new mongoose.Schema(
  {
    name: {
      en: {
        type: String,
        required: [true, 'Test name in English is required'],
        trim: true
      },
      hi: {
        type: String,
        required: [true, 'Test name in Hindi is required'],
        trim: true
      }
    },
    description: {
      en: {
        type: String,
        trim: true
      },
      hi: {
        type: String,
        trim: true
      }
    },
    questions: [question_schema],
    is_active: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    versionKey: false
  }
);

// Create text index for search on both languages
test_schema.index({ 'name.en': 'text', 'name.hi': 'text', 'description.en': 'text', 'description.hi': 'text' });

const Test = mongoose.model('Test', test_schema);

module.exports = Test;
