# Birunda Farm Data Input App

A simple React app for recording Birunda Farm activity in Kitale: category, item,
type, activity, quantity, rate, automatic total cost, vendor, remarks, notes,
pictures, videos, import/export, and basic cost analytics.

## Run locally

```bash
npm install
npm run dev
```

The app works in local computer mode even before Supabase is configured.

## Supabase setup

1. Create a Supabase project.
2. Run the SQL in `supabase/migrations/20260507120000_create_birunda_farm_schema.sql`.
3. Copy `.env.example` to `.env` and fill in:

```bash
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

4. Restart the dev server.
5. Create or sign in with a Supabase Auth user from the app.

The migration creates:

- `farm_entries` for farm records.
- `farm_entry_media` for file metadata.
- A private `farm-media` storage bucket for pictures and videos.
- Row level security policies so signed-in users only read and manage their own
  records and media.

## Import and export

Use the buttons in the Entries section to export CSV or JSON. The app can import
CSV or JSON files that follow the same column names it exports.
