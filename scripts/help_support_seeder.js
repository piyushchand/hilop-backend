/**
 * Help & Support Demo Data Seeder
 * 
 * This script populates the Help & Support collection with demo topics and FAQs
 * Run with: node scripts/help_support_seeder.js
 */

// Load environment variables
require('dotenv').config();

// Import required modules
const mongoose = require('mongoose');

// Import the model
const HelpTopic = require('../src/api/help_support/help_support.model');

// Connect to MongoDB
const connect_db = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`MongoDB Connected: ${conn.connection.host}`);
    return conn;
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

// Sample demo data
const help_support_data = [
  {
    title: {
      en: 'How to Use',
      hi: 'उपयोग कैसे करें'
    },
    faqs: [
      {
        question: {
          en: 'How do I create an account?',
          hi: 'मैं खाता कैसे बनाऊं?'
        },
        answer: {
          en: 'You can create an account by clicking on the "Sign Up" button on the homepage and filling out the registration form with your details.',
          hi: 'आप होमपेज पर "साइन अप" बटन पर क्लिक करके और अपने विवरण के साथ पंजीकरण फॉर्म भरकर एक खाता बना सकते हैं।'
        }
      },
      {
        question: {
          en: 'How do I reset my password?',
          hi: 'मैं अपना पासवर्ड कैसे रीसेट करूं?'
        },
        answer: {
          en: 'You can reset your password by clicking on the "Forgot Password" link on the login page. Enter your email address, and we will send you a password reset link.',
          hi: 'आप लॉगिन पेज पर "पासवर्ड भूल गए" लिंक पर क्लिक करके अपना पासवर्ड रीसेट कर सकते हैं। अपना ईमेल पता दर्ज करें, और हम आपको पासवर्ड रीसेट लिंक भेजेंगे।'
        }
      }
    ]
  },
  {
    title: {
      en: 'Order Related',
      hi: 'ऑर्डर संबंधित'
    },
    faqs: [
      {
        question: {
          en: 'How do I track my order?',
          hi: 'मैं अपने ऑर्डर को कैसे ट्रैक करूं?'
        },
        answer: {
          en: 'You can track your order by going to "My Orders" section in your account dashboard. Click on the specific order to see its current status and tracking information.',
          hi: 'आप अपने अकाउंट डैशबोर्ड में "मेरे ऑर्डर" अनुभाग में जाकर अपने ऑर्डर को ट्रैक कर सकते हैं। इसकी वर्तमान स्थिति और ट्रैकिंग जानकारी देखने के लिए विशिष्ट ऑर्डर पर क्लिक करें।'
        }
      },
      {
        question: {
          en: 'How can I cancel my order?',
          hi: 'मैं अपना ऑर्डर कैसे रद्द कर सकता हूं?'
        },
        answer: {
          en: 'You can cancel your order within 24 hours of placing it by going to "My Orders" section and clicking on the "Cancel Order" button. For orders older than 24 hours, please contact our customer support.',
          hi: 'आप अपने ऑर्डर को "मेरे ऑर्डर" अनुभाग में जाकर और "ऑर्डर रद्द करें" बटन पर क्लिक करके ऑर्डर देने के 24 घंटे के भीतर रद्द कर सकते हैं। 24 घंटे से पुराने ऑर्डर के लिए, कृपया हमारे ग्राहक सहायता से संपर्क करें।'
        }
      }
    ]
  },
  {
    title: {
      en: 'Payments & Refunds',
      hi: 'भुगतान और रिफंड'
    },
    faqs: [
      {
        question: {
          en: 'What payment methods do you accept?',
          hi: 'आप कौन से भुगतान विधियों को स्वीकार करते हैं?'
        },
        answer: {
          en: 'We accept various payment methods including credit/debit cards, net banking, UPI, and wallet payments. All transactions are securely processed.',
          hi: 'हम क्रेडिट/डेबिट कार्ड, नेट बैंकिंग, UPI और वॉलेट भुगतान सहित विभिन्न भुगतान विधियों को स्वीकार करते हैं। सभी लेनदेन सुरक्षित रूप से प्रोसेस किए जाते हैं।'
        }
      },
      {
        question: {
          en: 'How long does it take to process a refund?',
          hi: 'रिफंड प्रोसेस होने में कितना समय लगता है?'
        },
        answer: {
          en: 'Refunds are typically processed within 5-7 business days. The actual time it takes for the refund to reflect in your account depends on your bank or payment method.',
          hi: 'रिफंड आमतौर पर 5-7 कार्य दिवसों के भीतर प्रोसेस किए जाते हैं। रिफंड को आपके खाते में प्रदर्शित होने में लगने वाला वास्तविक समय आपके बैंक या भुगतान विधि पर निर्भर करता है।'
        }
      }
    ]
  },
  {
    title: {
      en: 'Reward Coins',
      hi: 'रिवॉर्ड कॉइन्स'
    },
    faqs: [
      {
        question: {
          en: 'How do I earn reward coins?',
          hi: 'मैं रिवॉर्ड कॉइन कैसे अर्जित करूं?'
        },
        answer: {
          en: 'You can earn reward coins by completing various activities like placing orders, referring friends, writing reviews, and checking in regularly on the app.',
          hi: 'आप ऑर्डर प्लेस करना, दोस्तों को रेफर करना, रिव्यू लिखना और ऐप पर नियमित रूप से चेक इन करने जैसी विभिन्न गतिविधियों को पूरा करके रिवॉर्ड कॉइन अर्जित कर सकते हैं।'
        }
      },
      {
        question: {
          en: 'How can I redeem my reward coins?',
          hi: 'मैं अपने रिवॉर्ड कॉइन्स कैसे रिडीम करूं?'
        },
        answer: {
          en: 'You can redeem your reward coins during checkout to get discounts on your purchases. Simply select "Use Reward Coins" and choose how many coins you want to redeem.',
          hi: 'आप अपनी खरीदारी पर छूट पाने के लिए चेकआउट के दौरान अपने रिवॉर्ड कॉइन्स रिडीम कर सकते हैं। बस "रिवॉर्ड कॉइन्स का उपयोग करें" चुनें और चुनें कि आप कितने कॉइन्स रिडीम करना चाहते हैं।'
        }
      }
    ]
  }
];

// Function to import data
const import_data = async () => {
  try {
    // Connect to database first
    await connect_db();

    // Clear existing data
    await HelpTopic.deleteMany();
    console.log('Existing help topics cleared...');

    // Insert new data
    await HelpTopic.insertMany(help_support_data);
    console.log('Help & Support demo data imported successfully!');
    
    mongoose.disconnect();
    console.log('Database connection closed.');
    process.exit(0);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

// Execute the import function
import_data();
