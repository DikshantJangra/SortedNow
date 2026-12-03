import 'dotenv/config';

// Fail fast in production instead of falling back to public or local defaults.
export function missingEnv(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV !== 'production') return [];
  return ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'FRONTEND_URL', 'CORS_ORIGIN'].filter((k) => !env[k]);
}

const missing = missingEnv();
if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
