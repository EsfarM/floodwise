CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  address TEXT NOT NULL,
  zip_code TEXT,
  state_code TEXT,
  county_name TEXT,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  flood_zone TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  sfha BOOLEAN NOT NULL DEFAULT FALSE,
  bfe_ft DOUBLE PRECISION,
  ground_elevation_ft DOUBLE PRECISION,
  freeboard_ft DOUBLE PRECISION,
  notes TEXT NOT NULL DEFAULT '',
  insurance_inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
  checklist_state JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_properties_user_id ON properties(user_id);

CREATE TABLE IF NOT EXISTS risk_cache (
  cache_key TEXT PRIMARY KEY,
  source TEXT NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_risk_cache_expires_at ON risk_cache(expires_at);
