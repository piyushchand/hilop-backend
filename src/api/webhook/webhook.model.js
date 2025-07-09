/**
 * Webhook Model
 * Stores logs of incoming webhooks for tracking and debugging
 */
const mongoose = require('mongoose');

// Webhook Log Schema
const WebhookLogSchema = new mongoose.Schema({
  source: {
    type: String,
    required: [true, 'Webhook source is required'],
    enum: ['delhivery', 'razorpay', 'other'],
    default: 'other'
  },
  event_type: {
    type: String,
    required: [true, 'Event type is required']
  },
  payload: {
    type: mongoose.Schema.Types.Mixed,
    required: [true, 'Webhook payload is required']
  },
  waybill: {
    type: String,
    index: true
  },
  order_reference: {
    type: String,
    index: true
  },
  status_code: {
    type: String
  },
  status: {
    type: String
  },
  processed: {
    type: Boolean,
    default: false
  },
  processing_errors: [{
    message: String,
    timestamp: {
      type: Date,
      default: Date.now
    }
  }],
  headers: {
    type: mongoose.Schema.Types.Mixed
  },
  ip_address: {
    type: String
  }
}, {
  timestamps: true
});

// Create indexes for efficient querying
WebhookLogSchema.index({ createdAt: -1 });
WebhookLogSchema.index({ source: 1, event_type: 1 });
WebhookLogSchema.index({ processed: 1 });

module.exports = mongoose.model('WebhookLog', WebhookLogSchema);
