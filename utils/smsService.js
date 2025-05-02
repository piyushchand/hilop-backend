/**
 * SMS Service utility
 * Handles sending SMS messages including OTP verification using Twilio Verify
 */

const twilio = require('twilio');

/**
 * Send OTP to user's mobile number using Twilio Verify
 * @param {String} mobile_number - User's mobile number (without country code '+' prefix)
 * @returns {Promise<Object>} Response object with success status and message
 */
const sendOTP = async (mobile_number) => {
  try {
    // Configure Twilio client for OTP service
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const TWILIO_VERIFY_SERVICE_SID = process.env.TWILIO_VERIFY_SERVICE_SID;

    // Format phone number (ensure it has + prefix)
    // We assume mobile_number does not have '+' as we removed it in the controller
    const formattedNumber = `+${mobile_number}`;

    // Send the OTP via Twilio Verify API
    const verification = await client.verify.v2
      .services(TWILIO_VERIFY_SERVICE_SID)
      .verifications.create({
        to: formattedNumber,
        channel: 'sms'
      });

    console.log(`Verification status: ${verification.status}`);
    
    // Return success response
    return {
      success: true,
      message: `OTP sent successfully to ${mobile_number}`,
      status: verification.status
    };
  } catch (error) {
    console.error('Error sending OTP:', error);
    return {
      success: false,
      message: `Failed to send OTP: ${error.message}`
    };
  }
};

/**
 * Verify OTP entered by user using Twilio Verify
 * @param {String} mobile_number - User's mobile number (without country code '+' prefix)
 * @param {String} otp_code - OTP code entered by user
 * @returns {Promise<Object>} Response with verification result
 */
const verifyOTP = async (mobile_number, otp_code) => {
  try {
    // Configure Twilio client for OTP service
    const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
    const TWILIO_VERIFY_SERVICE_SID = process.env.TWILIO_VERIFY_SERVICE_SID;

    // Format phone number (ensure it has + prefix)
    // We assume mobile_number does not have '+' as we removed it in the controller
    const formattedNumber = `+${mobile_number}`;

    // Verify the OTP code
    const verification_check = await client.verify.v2
      .services(TWILIO_VERIFY_SERVICE_SID)
      .verificationChecks.create({
        to: formattedNumber,
        code: otp_code
      });

    console.log(`Verification check status: ${verification_check.status}`);
    
    // Return verification result
    return {
      success: verification_check.status === 'approved',
      message: verification_check.status === 'approved' 
        ? 'OTP verified successfully' 
        : 'Invalid or expired OTP',
      status: verification_check.status
    };
  } catch (error) {
    console.error('Error verifying OTP:', error);
    return {
      success: false,
      message: `Failed to verify OTP: ${error.message}`
    };
  }
};

module.exports = {
  sendOTP,
  verifyOTP
};