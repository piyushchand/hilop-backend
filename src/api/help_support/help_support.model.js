/**
 * Help & Support Model
 * Defines the structure for help topics and FAQs
 */
const mongoose = require('mongoose');

// Translatable string schema for multi-language support
const TranslatedString = new mongoose.Schema({
  en: { type: String, trim: true },
  hi: { type: String, trim: true }
}, { _id: false });

// Question & Answer Schema
const FAQSchema = new mongoose.Schema({
  question: {
    type: TranslatedString,
    required: [true, 'Question is required']
  },
  answer: {
    type: TranslatedString,
    required: [true, 'Answer is required']
  }
}, { timestamps: true });

// Help Topic Schema
const HelpTopicSchema = new mongoose.Schema({
  title: {
    type: TranslatedString,
    required: [true, 'Topic title is required']
  },
  faqs: [FAQSchema]
}, { timestamps: true });

// Add text index for search functionality
HelpTopicSchema.index({
  'title.en': 'text',
  'title.hi': 'text',
  'faqs.question.en': 'text',
  'faqs.question.hi': 'text',
  'faqs.answer.en': 'text',
  'faqs.answer.hi': 'text'
});

module.exports = mongoose.model('HelpTopic', HelpTopicSchema);
