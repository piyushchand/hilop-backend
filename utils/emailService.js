/**
 * Email Service utility
 * Handles sending emails including OTP verification
 */

const nodemailer = require('nodemailer');

// Configure nodemailer transporter
const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST,
  port: process.env.EMAIL_PORT,
  secure: process.env.EMAIL_SECURE === 'true',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD
  }
});

/**
 * Generate a random 6-digit OTP
 * @returns {String} 6-digit OTP
 */
const generate_otp = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Store OTPs with expiry (in-memory store, consider using Redis in production)
const otp_store = new Map();

/**
 * Send OTP to user's email
 * @param {String} email - User's email address
 * @returns {Promise<Object>} Response object with success status and message
 */
const send_email_otp = async (email) => {
  try {
    // Generate OTP
    const otp = generate_otp();
    
    // Store OTP with 10-minute expiry
    otp_store.set(email, {
      otp,
      expiry: Date.now() + 10 * 60 * 1000 // 10 minutes
    });
    
    // Email content
    const mail_options = {
      from: `"Hilop Support" <${process.env.EMAIL_FROM || process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Login OTP for Hilop Admin',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 5px;">
          <h2 style="color: #333;">Hilop Admin Login</h2>
          <p>Your one-time password (OTP) for logging into the Hilop admin panel is:</p>
          <div style="background-color: #f5f5f5; padding: 15px; border-radius: 5px; text-align: center; font-size: 24px; font-weight: bold; letter-spacing: 5px; margin: 20px 0;">
            ${otp}
          </div>
          <p>This OTP is valid for 10 minutes and can only be used once.</p>
          <p>If you did not request this OTP, please ignore this email or contact support.</p>
          <p style="margin-top: 30px; font-size: 12px; color: #777;">
            This is an automated message, please do not reply to this email.
          </p>
        </div>
      `
    };
    
    // Send email
    await transporter.sendMail(mail_options);
    
    console.log(`Email OTP sent to: ${email}`);
    
    // Return success response
    return {
      success: true,
      message: `OTP sent successfully to ${email}`
    };
  } catch (error) {
    console.error('Error sending email OTP:', error);
    return {
      success: false,
      message: `Failed to send OTP: ${error.message}`
    };
  }
};

/**
 * Verify OTP entered by user
 * @param {String} email - User's email
 * @param {String} otp_code - OTP code entered by user
 * @returns {Promise<Object>} Response with verification result
 */
const verify_email_otp = async (email, otp_code) => {
  try {
    // Check if OTP exists for this email
    if (!otp_store.has(email)) {
      return {
        success: false,
        message: 'No OTP found for this email or OTP expired'
      };
    }
    
    const { otp, expiry } = otp_store.get(email);
    
    // Check if OTP has expired
    if (Date.now() > expiry) {
      otp_store.delete(email); // Clean up expired OTP
      return {
        success: false,
        message: 'OTP has expired'
      };
    }
    
    // Verify OTP
    if (otp !== otp_code) {
      return {
        success: false,
        message: 'Invalid OTP'
      };
    }
    
    // OTP is valid, remove it to prevent reuse
    otp_store.delete(email);
    
    // Return verification result
    return {
      success: true,
      message: 'OTP verified successfully'
    };
  } catch (error) {
    console.error('Error verifying email OTP:', error);
    return {
      success: false,
      message: `Failed to verify OTP: ${error.message}`
    };
  }
};

module.exports = {
  send_email_otp,
  verify_email_otp
};
