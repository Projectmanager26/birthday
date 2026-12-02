# Celestial Wish v4 (Single HTML + Full-Stack API)

## Quick Deploy
1. **Supabase SQL:** Run `supabase/schema.sql` in Supabase Dashboard -> SQL Editor (grants `service_role` access, sets RLS, and seeds your Super Admin account).
2. **Vercel Env Vars:** Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `SESSION_SECRET` in Vercel -> Project Settings -> Environment Variables.
3. **Push & Sign In:** Push to GitHub, deploy on Vercel, and open `/admin` to sign in.
