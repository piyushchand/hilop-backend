const mongoose = require('mongoose');

/**
 * Company Model Schema
 * Stores brand configuration that can be managed dynamically by admin
 */
const company_schema = new mongoose.Schema({
  // Company details
  name: {
    type: String,
    required: [true, 'Company name is required'],
    trim: true
  },
  tagline: {
    type: String,
    trim: true
  },
  
  // Contact information
  email: {
    type: String,
    trim: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please provide a valid email'
    ]
  },
  phone: {
    type: String,
    trim: true
  },
  website: {
    type: String,
    trim: true
  },
  
  // Doctor information for prescriptions
  doctor: {
    name: {
      type: String,
      trim: true
    },
    degree: {
      type: String,
      trim: true
    },
    registration_number: {
      type: String,
      trim: true
    },
    signature_image: {
      type: String,
      trim: true
    }
  },
  
  // Address information
  address: {
    line1: {
      type: String,
      trim: true
    },
    line2: {
      type: String,
      trim: true
    },
    city: {
      type: String,
      trim: true
    },
    state: {
      type: String,
      trim: true
    },
    zipcode: {
      type: String,
      trim: true
    },
    country: {
      type: String,
      trim: true,
      default: 'India'
    }
  },
  
  // Social media
  social: {
    facebook: {
      type: String,
      trim: true
    },
    instagram: {
      type: String,
      trim: true
    },
    twitter: {
      type: String,
      trim: true
    }
  },
  
  // Logo and branding
  logo: {
    url: {
      type: String,
      trim: true
    },
    width: {
      type: Number,
      default: 150
    },
    height: {
      type: Number,
      default: 50
    }
  },
  
  // Legal information
  legal: {
    company_registration: {
      type: String,
      trim: true
    },
    gst: {
      type: String,
      trim: true
    },
    terms: {
      type: String,
      trim: true
    },
    privacy: {
      type: String,
      trim: true
    }
  },
  
  // Product settings
  product: {
    auto_add_threshold_days: {
      type: Number,
      default: 15
    }
  },

  // Diet notification settings
  diet_notifications: {
    morning_reminder: {
      time: {
        type: String,
        default: '08:00',
        validate: {
          validator: function(v) {
            return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
          },
          message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
        }
      },
      enabled: {
        type: Boolean,
        default: true
      }
    },
    noon_reminder: {
      time: {
        type: String,
        default: '13:00',
        validate: {
          validator: function(v) {
            return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
          },
          message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
        }
      },
      enabled: {
        type: Boolean,
        default: true
      }
    },
    night_reminder: {
      time: {
        type: String,
        default: '19:00',
        validate: {
          validator: function(v) {
            return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
          },
          message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
        }
      },
      enabled: {
        type: Boolean,
        default: true
      }
    },
    final_reminder: {
      time: {
        type: String,
        default: '22:00',
        validate: {
          validator: function(v) {
            return /^([01]\d|2[0-3]):([0-5]\d)$/.test(v);
          },
          message: props => `${props.value} is not a valid time format! Use HH:MM in 24-hour format.`
        }
      },
      enabled: {
        type: Boolean,
        default: true
      }
    }
  },

  coins: {
    daily_check_in_reward: {
      type: Number,
      default: 5,
      min: [0, 'Daily check-in reward cannot be negative']
    },
    max_balance: {
      type: Number,
      default: 1000,
      min: [0, 'Maximum coin balance cannot be negative']
    },
    referral_coin_reward: {
      type: Number,
      default: 0,
      min: [0, 'Referral coin reward cannot be negative']
    }
  },
  
  invoice: {
    prefix: {
      type: String,
      default: 'INV-',
      trim: true
    },
    footer: {
      text: {
        type: String,
        trim: true
      },
      subtext: {
        type: String,
        trim: true
      }
    },
    terms: [{
      type: String,
      trim: true
    }]
  },
  
  // Timestamps
  created_at: {
    type: Date,
    default: Date.now
  },
  updated_at: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: {
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  }
});

module.exports = mongoose.model('Company', company_schema);
