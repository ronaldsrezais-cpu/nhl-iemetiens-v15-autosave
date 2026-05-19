# NHL Iemetiens v14 shared

This version saves the league state in Supabase so both players can use the same website.

## Supabase setup

Run the SQL in `supabase-schema.sql` in Supabase SQL Editor before deploying.

## Vercel settings

Install command:

npm install --legacy-peer-deps --no-audit --no-fund

Build command:

npm run build

Root Directory and Output Directory should be empty.

## Environment variables

The app includes the public Supabase URL and publishable key as fallbacks. You can also add them in Vercel:

NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
