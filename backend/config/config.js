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
};
