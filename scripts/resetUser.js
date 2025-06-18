
const resetUser = async (options = {}) => {
  try {
    const userId = "abcs"
    
    const updateFields = {};    
    

      const user = await User.findById(userId);
        user.purchased_product = [];
        user.save();
     
    
    
    // Reset diet logs if requested
    await DietLog.deleteMany({ user: userId });
    await Order.deleteMany({user: userId});
    await Prescriptions.deleteMany({user: userId});
    await DosageChecking.deleteMany({user: userId});


    return {
      success: true,
      message: 'User data reset successfully',
      resetOptions: options
    };
  } catch (error) {
    console.error('Error resetting user:', error);
    throw new Error(`Failed to reset user: ${error.message}`);
  }
};
