import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { OAuth2Client } from 'google-auth-library';
import User from '../models/User.js';
import Settings from '../models/Settings.js';
import { sendVerificationEmail, sendOTPEmail, sendPasswordChangeEmail } from '../utils/mailer.js';

dotenv.config();

const signToken = (user) => jwt.sign(
  { id: user._id, role: user.role },
  process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
  { expiresIn: '7d' }
);

// Google OAuth client for login / One Tap
const googleClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

export const register = async (req, res) => {
  try {
  const { name, email, phone, password } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!name || !emailNorm || !password) return res.status(400).json({ message: 'Missing fields' });
  const existing = await User.findOne({ email: emailNorm });
    if (existing) {
      // If the email exists but not yet verified, refresh credentials and resend verification
      if (!existing.verified) {
        existing.name = name;
        if (phone) existing.phoneNumber = phone;
        await existing.setPassword(password);
        existing.verificationToken = crypto.randomBytes(20).toString('hex');
        // Generate OTP
        const otpCode = String(Math.floor(100000 + Math.random() * 900000));
        existing.otpCode = otpCode;
        existing.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
        await existing.save();
        
        // Try to send OTP email with error handling
        let emailResult = { success: false, error: 'Unknown error' };
        try {
          emailResult = await sendOTPEmail(existing.email, otpCode);
        } catch (emailErr) {
          try { console.error('[auth] Email send error:', emailErr) } catch {}
          emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
        }
        
        // Also send verification link email (fallback) with OTP included
        try {
          await sendVerificationEmail(existing.email, existing.verificationToken, otpCode);
        } catch {}
        
        return res.json({ 
          message: emailResult.success 
            ? 'We refreshed your signup and sent a verification code to your email.' 
            : `We refreshed your signup. ${emailResult.error ? 'Email service unavailable. ' : ''}Your verification code is: ${otpCode}`,
          otpCode: emailResult.success ? undefined : otpCode, // Only send OTP in dev if email failed
          emailSent: emailResult.success
        });
      }
      return res.status(400).json({ message: 'Email already registered' });
    }
    // Validate phone (optional but must be 11 digits if provided)
    if (phone && !/^\d{11}$/.test(String(phone))) {
      return res.status(400).json({ message: 'Phone must be exactly 11 digits' })
    }
    const user = new User({ name, email: emailNorm, phoneNumber: phone ?? undefined });
    await user.setPassword(password);
    user.verificationToken = crypto.randomBytes(20).toString('hex');
    
    // Generate OTP (6 digits)
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    
    // Save user first (even if email fails)
    await user.save();
    
    // Try to send OTP email with comprehensive error handling
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Email send error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    // Also send verification link email (fallback) with OTP included
    try {
      await sendVerificationEmail(user.email, user.verificationToken, otpCode);
    } catch {}
    
    res.json({ 
      message: emailResult.success 
        ? 'Registered! Please check your email for the verification code.' 
        : `Registered! ${emailResult.error ? 'Email service unavailable. ' : ''}Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode, // Only send OTP in response if email failed
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] register failed:', err) } catch {}
    if (err?.code === 11000) {
      return res.status(409).json({ message: 'Duplicate key', details: err.keyValue });
    }
    // Mongoose validation
    if (err?.name === 'ValidationError') {
      return res.status(400).json({ message: 'Validation failed', details: err.errors });
    }
    res.status(500).json({ message: 'Registration failed' });
  }
};

export const verify = async (req, res) => {
  const { token } = req.query;
  const user = await User.findOne({ verificationToken: token });
  if (!user) return res.status(400).json({ message: 'Invalid token' });
  user.verified = true;
  user.verificationToken = undefined;
  user.otpCode = undefined;
  user.otpExpires = undefined;
  await user.save();
  res.json({ message: 'Verified. You can now login.' });
};

export const verifyOTP = async (req, res) => {
  try {
    const { email, otpCode } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm || !otpCode) {
      return res.status(400).json({ message: 'Email and OTP code required' });
    }
    
    const user = await User.findOne({ email: emailNorm });
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    
    if (user.verified) {
      return res.json({ message: 'Account already verified' });
    }
    
    // Check if OTP matches and is not expired
    if (!user.otpCode || user.otpCode !== String(otpCode)) {
      return res.status(400).json({ message: 'Invalid OTP code' });
    }
    
    if (!user.otpExpires || new Date() > user.otpExpires) {
      return res.status(400).json({ message: 'OTP code has expired. Please request a new one.' });
    }
    
    // Verify the user
    user.verified = true;
    user.verificationToken = undefined;
    user.otpCode = undefined;
    user.otpExpires = undefined;
    await user.save();
    
    res.json({ message: 'Account verified successfully. You can now login.' });
  } catch (err) {
    try { console.error('[auth] verifyOTP failed:', err) } catch {}
    res.status(500).json({ message: 'Verification failed' });
  }
};

export const resendOTP = async (req, res) => {
  try {
    const { email } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ message: 'Email required' });
    
    const user = await User.findOne({ email: emailNorm });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.verified) return res.json({ message: 'Already verified' });
    
    // Generate new OTP
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();
    
    // Try to send OTP email with error handling
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Resend OTP email error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    res.json({ 
      message: emailResult.success 
        ? 'Verification code sent to your email.' 
        : `Email service unavailable. Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode,
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] resendOTP failed:', err) } catch {}
    res.status(500).json({ message: 'Failed to resend OTP' });
  }
};

// Check if email exists (for better UX in login form)
export const checkEmail = async (req, res) => {
  try {
    const { email } = req.body;
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ exists: false });
    const user = await User.findOne({ email: emailNorm });
    res.json({ exists: !!user });
  } catch (err) {
    res.status(500).json({ exists: false });
  }
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();
  const user = await User.findOne({ email: emailNorm });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });
  if (!user.verified) return res.status(403).json({ message: 'Please verify your email' });
  const ok = await user.comparePassword(password);
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });
  const token = signToken(user);
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role, phoneNumber: user.phoneNumber || null, photo: user.photo || null } });
};

export const adminLogin = async (req, res) => {
  // adminBasicAuth middleware validates; issue JWT with role=admin and adminRole scope
  const adminRole = (req.admin && req.admin.adminRole) || String(req.body?.role || 'admin');
  const adminId = req.admin?.id || `admin:${adminRole}`;
  const token = jwt.sign(
    { id: adminId, role: 'admin', adminRole },
    process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
    { expiresIn: '7d' }
  );
  const settings = await Settings.getSingleton();
  let username, name;
  if (adminRole === 'cashier') {
    username = settings.cashierUsername;
  } else if (adminRole === 'delivery') {
    // If it's an individual rider (has riderId), fetch their details
    if (req.admin?.riderId) {
      const DeliveryRider = (await import('../models/DeliveryRider.js')).default;
      const rider = await DeliveryRider.findById(req.admin.riderId).lean();
      if (rider) {
        username = rider.username;
        name = rider.name;
      } else {
        username = settings.deliveryUsername;
      }
    } else {
      username = settings.deliveryUsername;
    }
  } else {
    username = settings.adminUsername;
  }
  res.json({ token, admin: { username, name, role: adminRole, id: adminId } });
};

// DEV/Recovery: Reset admin username/password with a bootstrap token
export const adminBootstrap = async (req, res) => {
  try {
    const { token, username, password } = req.body || {};
    const expected = process.env.ADMIN_BOOTSTRAP_TOKEN || 'dev_bootstrap';
    if (!token || token !== expected) return res.status(403).json({ message: 'Forbidden' });
    if (!password) return res.status(400).json({ message: 'Missing password' });
    const settings = await Settings.getSingleton();
    if (username) settings.adminUsername = username;
    await settings.setAdminPassword(password);
    await settings.save();
    res.json({ message: 'Admin credentials reset', admin: { username: settings.adminUsername } });
  } catch (e) {
    res.status(500).json({ message: 'Bootstrap failed' });
  }
};

export const resendVerification = async (req, res) => {
  try {
    const { email } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ message: 'Email required' });
    const user = await User.findOne({ email: emailNorm });
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.verified) return res.json({ message: 'Already verified' });
    
    // Generate new verification token and OTP
    user.verificationToken = crypto.randomBytes(20).toString('hex');
    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();
    
    // Try to send OTP email
    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Resend verification email error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }
    
    // Also send verification link email (fallback) with OTP included
    try {
      await sendVerificationEmail(user.email, user.verificationToken, otpCode);
    } catch {}
    
    res.json({ 
      message: emailResult.success 
        ? 'Verification code sent to your email.' 
        : `Email service unavailable. Your verification code is: ${otpCode}`,
      otpCode: emailResult.success ? undefined : otpCode,
      emailSent: emailResult.success
    });
  } catch (err) {
    try { console.error('[auth] resendVerification failed:', err) } catch {}
    res.status(500).json({ message: 'Failed to resend verification' });
  }
};

// Legacy Facebook login endpoint removed – keep empty handler to avoid route errors if still called.
export const facebookLogin = async (req, res) => {
  return res.status(410).json({ message: 'Facebook login is no longer supported' });
};

// Google login / One Tap: accepts ID token from client and returns our JWT + user
export const googleLogin = async (req, res) => {
  try {
    if (!googleClient) {
      return res.status(500).json({ message: 'Google login is not configured on the server' });
    }

    const { idToken } = req.body || {};
    if (!idToken) {
      return res.status(400).json({ message: 'Missing Google ID token' });
    }

    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID
    });

    const payload = ticket.getPayload();
    if (!payload) {
      return res.status(400).json({ message: 'Invalid Google token' });
    }

    const email = (payload.email || '').trim().toLowerCase();
    const name = payload.name || email || 'Google User';
    const phone = payload.phone_number || req.body.phoneNumber || req.body.phone || null; // fallback to body-provided phone

    if (!email) {
      return res.status(400).json({ message: 'Email is required from Google account' });
    }

    let user = await User.findOne({ email });

    if (!user) {
      user = new User({
        name,
        email,
        role: 'customer',
        phoneNumber: phone || undefined,
        verified: true
      });
      // Set a random password so schema requirement is satisfied
      const randomPwd = crypto.randomBytes(16).toString('hex');
      await user.setPassword(randomPwd);
      await user.save();
    } else {
      let updated = false;
      if (!user.verified) {
        user.verified = true;
        updated = true;
      }
      if (!user.phoneNumber && phone) {
        user.phoneNumber = phone;
        updated = true;
      }
      if (updated) await user.save();
    }

    const token = signToken(user);
    return res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phoneNumber: user.phoneNumber || null,
        photo: user.photo || null
      }
    });
  } catch (err) {
    try { console.error('[auth] googleLogin failed:', err); } catch {}
    return res.status(500).json({ message: 'Google login failed' });
  }
};

// Customer forgot password: send OTP to email
export const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm) return res.status(400).json({ message: 'Email required' });

    const user = await User.findOne({ email: emailNorm, role: 'customer' });
    if (!user || !user.verified) {
      // Do not leak which emails exist; respond with generic message
      return res.json({ message: 'If this email exists, a verification code has been sent.' });
    }

    const otpCode = String(Math.floor(100000 + Math.random() * 900000));
    user.otpCode = otpCode;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();

    let emailResult = { success: false, error: 'Unknown error' };
    try {
      emailResult = await sendOTPEmail(user.email, otpCode);
    } catch (emailErr) {
      try { console.error('[auth] Forgot password OTP email error:', emailErr) } catch {}
      emailResult = { success: false, error: emailErr?.message || 'Email service error', otpCode };
    }

    return res.json({
      message: emailResult.success
        ? 'Verification code sent to your email.'
        : `Email service unavailable. Your verification code is: ${otpCode}`,
      emailSent: emailResult.success,
      otpCode: emailResult.success ? undefined : otpCode
    });
  } catch (err) {
    try { console.error('[auth] forgotPassword failed:', err) } catch {}
    return res.status(500).json({ message: 'Failed to start password reset' });
  }
};

// Customer password reset using OTP (no login required)
export const resetPassword = async (req, res) => {
  try {
    const { email, otpCode, newPassword, confirmPassword } = req.body || {};
    const emailNorm = (email || '').trim().toLowerCase();
    if (!emailNorm || !otpCode || !newPassword || !confirmPassword) {
      return res.status(400).json({ message: 'Missing fields' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'New password and confirmation do not match' });
    }

    const user = await User.findOne({ email: emailNorm, role: 'customer' });
    if (!user || !user.verified) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Verify OTP
    if (!user.otpCode || user.otpCode !== String(otpCode)) {
      return res.status(400).json({ message: 'Invalid OTP code' });
    }
    if (!user.otpExpires || new Date() > user.otpExpires) {
      return res.status(400).json({ message: 'OTP code has expired. Please request a new one.' });
    }

    // Update password
    await user.setPassword(newPassword);
    user.otpCode = undefined;
    user.otpExpires = undefined;
    await user.save();

    try {
      await sendPasswordChangeEmail(user.email, user.name);
    } catch (emailErr) {
      try { console.error('[auth] resetPassword change-email failed:', emailErr) } catch {}
    }

    return res.json({ message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    try { console.error('[auth] resetPassword failed:', err) } catch {}
    return res.status(500).json({ message: 'Failed to reset password' });
  }
};
