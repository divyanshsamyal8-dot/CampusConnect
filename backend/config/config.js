import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: process.env.PORT || 5000,
  env: process.env.NODE_ENV || 'development',
  corsOrigin: process.env.CORS_ORIGIN || '*',

  supabaseUrl: process.env.SUPABASE_URL,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY,

  // Canteen UPI Payment Configuration (never expose/hardcode in frontend)
  canteenUpiId: (process.env.CANTEEN_UPI_ID || '').trim(),
  canteenUpiName: (process.env.CANTEEN_UPI_NAME || '').trim(),

  // Admin notification email settings (Render env)
  canteenAdminEmail: (process.env.CANTEEN_ADMIN_EMAIL || '').trim(),
  resendApiKey: (process.env.RESEND_API_KEY || '').trim(),
  resendFromEmail: (process.env.RESEND_FROM_EMAIL || '').trim(),
  smtp: {
    host: (process.env.SMTP_HOST || '').trim(),
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    user: (process.env.SMTP_USER || '').trim(),
    pass: (process.env.SMTP_PASS || '').trim(),
    from: (process.env.SMTP_FROM || process.env.SMTP_USER || '').trim(),
  },
};