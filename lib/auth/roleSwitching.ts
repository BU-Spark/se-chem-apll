// Check deployment identity separately from NODE_ENV: staging also runs a production build.
export function roleSwitchingEnabled() {
  const environment = process.env.APP_ENV;
  if (process.env.VERCEL_ENV === 'production' || process.env.VERCEL_TARGET_ENV === 'production') return false;
  return (
    process.env.ENABLE_ROLE_SWITCHING === 'true' &&
    (environment === 'staging' || (environment === 'development' && process.env.NODE_ENV === 'development'))
  );
}
