/**
 * Product model schema
 * Defines the structure for product data in the database
 */
const mongoose = require('mongoose');

// Translatable string and array schemas
const TranslatedString = new mongoose.Schema({
  en: { type: String, trim: true },
  hi: { type: String, trim: true }
}, { _id: false });

const TranslatedArray = new mongoose.Schema({
  en: { type: [String], default: [] },
  hi: { type: [String], default: [] }
}, { _id: false });

// FAQ Schema
const FAQSchema = new mongoose.Schema({
  question: TranslatedString,
  answer: TranslatedString
}, { _id: false });

// Price Schema
const PriceSchema = new mongoose.Schema({
  base_price: {
    type: Number,
    required: [true, 'Base price is required'],
    min: [0, 'Base price cannot be negative']
  },
  final_price: {
    type: Number,
    required: [true, 'Final price is required'],
    min: [0, 'Final price cannot be negative']
  },
  discount: {
    type: Number,
    default: 0,
    min: [0, 'Discount cannot be negative']
  },
  discount_type: {
    type: String,
    enum: ['percentage', 'fixed'],
    default: 'percentage'
  }
}, { _id: false });

// Why Choose Us Schema
const WhyChooseUsSchema = new mongoose.Schema({
  title: TranslatedString,
  description: TranslatedString
}, { _id: false });

// Key Ingredient Schema
const KeyIngredientSchema = new mongoose.Schema({
  image: {
    type: String,
  },
  title: TranslatedString,
  description: TranslatedString
}, { _id: false });


const ProductSchema = new mongoose.Schema({
  images: {
    type: [String]
  },
  name: {
    type: TranslatedString,
    required: true
  },
  label: {
    type: TranslatedString
  },
  for: {
    type: TranslatedString
  },
  description: {
    type: TranslatedString,
    required: true
  },
  description_tags: {
    type: TranslatedArray,
    default: () => ({ en: [], hi: [] })
  },
  how_to_use: TranslatedString,
  why_choose_us: {
    type: [WhyChooseUsSchema],
    default: []
  },
  key_ingredients: {
    type: [KeyIngredientSchema],
    default: []
  },
  how_it_works: TranslatedString,
  dosage_instruction: {
    type: TranslatedString,
    default: () => ({ en: '', hi: '' })
  },
  price: {
    type: PriceSchema,
    required: [true, 'Price information is required']
  },
  category: {
    type: String,
    trim: true,
    index: true
  },
  faqs: {
    type: [FAQSchema],
    default: []
  },
  is_active: {
    type: Boolean,
    default: true
  },
  prescription: {
    type: Boolean,
    default: false
  },
  supports_progress_tracking: {
    type: Boolean,
    default: false
  },
  // Reminder settings
  enable_dosage_reminders: {
    type: Boolean,
    default: false
  },
  enable_diet_reminders: {
    type: Boolean,
    default: false
  },
  // Medication timing fields
  take_in_morning: {
    type: Boolean,
    default: false
  },
  default_morning_time: {
    type: String,
    default: "08:00",  // 8:00 AM in 24-hour format
    validate: {
      validator: function(v) {
        return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
      },
      message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
    }
  },
  take_in_afternoon: {
    type: Boolean,
    default: false
  },
  default_afternoon_time: {
    type: String,
    default: "13:00",  // 1:00 PM in 24-hour format
    validate: {
      validator: function(v) {
        return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
      },
      message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
    }
  },
  take_in_night: {
    type: Boolean,
    default: false
  },
  default_night_time: {
    type: String,
    default: "20:00",  // 8:00 PM in 24-hour format
    validate: {
      validator: function(v) {
        return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
      },
      message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
    }
  },
  duration_days: {
    type: Number,
    min: [1, 'Duration must be at least 1 day'],
    default: 30,
    description: 'Number of days the medicine in this product lasts'
  },
  // Shipping dimensions and weight
  weight: {
    type: Number,
    min: [0, 'Weight cannot be negative'],
    default: 0.5, // Default weight in kg
    description: 'Product weight in kilograms'
  },
  dimensions: {
    length: {
      type: Number,
      min: [0, 'Length cannot be negative'],
      default: 10, // Default length in cm
      description: 'Product length in centimeters'
    },
    width: {
      type: Number,
      min: [0, 'Width cannot be negative'],
      default: 10, // Default width in cm
      description: 'Product width in centimeters'
    },
    height: {
      type: Number,
      min: [0, 'Height cannot be negative'],
      default: 10, // Default height in cm
      description: 'Product height in centimeters'
    }
  },
  test_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Test',
    default: null
  },
  bmi_recommendations: {
    type: [{
      min: {
        type: Number,
        required: [true, 'Minimum BMI value is required'],
        min: 0
      },
      max: {
        type: Number,
        required: [true, 'Maximum BMI value is required'],
        min: 0
      },
      count: {
        type: Number,
        required: [true, 'Product count is required'],
        min: 1,
        default: 1
      }
    }],
    default: []
  }
}, {
  timestamps: true
});


// Add index for efficient querying
ProductSchema.index({ name: 'text', description: 'text', category: 1 });

module.exports = mongoose.model('Product', ProductSchema);
