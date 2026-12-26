// Database tables. Every statement is idempotent, so this runs safely on each cold start.
// Statements are separated by ";" at the end of a line (the Neon runner splits on that).
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS admins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  name text,
  role text NOT NULL,
  totp_secret_enc text,
  totp_pending_enc text,
  totp_enabled boolean NOT NULL DEFAULT false,
  totp_last_step bigint NOT NULL DEFAULT 0,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  last_login_at timestamptz
);
-- Which email notices each admin wants (see notify-core.ts); nothing saved means everything is on.
ALTER TABLE admins ADD COLUMN IF NOT EXISTS notify jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_role_check;
ALTER TABLE admins ADD CONSTRAINT admins_role_check CHECK (role IN ('platform','owner','admin','planner'));
CREATE TABLE IF NOT EXISTS admin_login_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  used boolean NOT NULL DEFAULT false,
  ip text,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_login_codes_email ON admin_login_codes (email, created_at);
CREATE TABLE IF NOT EXISTS admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  admin_id uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  stage text NOT NULL CHECK (stage IN ('mfa','full')),
  failed int NOT NULL DEFAULT 0,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz
);
CREATE TABLE IF NOT EXISTS audit_log (
  id bigserial PRIMARY KEY,
  admin_id uuid,
  admin_email text,
  action text NOT NULL,
  detail jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_created ON audit_log (created_at DESC);
CREATE TABLE IF NOT EXISTS parties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,
  pw_enc text NOT NULL,
  pw_lookup text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','attending','declined')),
  email text,
  phone text,
  address text,
  relationship text,
  admin_notes text,
  guest_note text,
  sms_ok boolean NOT NULL DEFAULT false,
  rsvp_at timestamptz,
  rsvp_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Texts: when the guest ticked the box on their own reply, and the exact words they agreed to. Nobody else can agree
-- for them, so anyone marked before this record existed is switched off and can agree when they reply.
ALTER TABLE parties ADD COLUMN IF NOT EXISTS sms_agreed_at timestamptz;
ALTER TABLE parties ADD COLUMN IF NOT EXISTS sms_wording text;
UPDATE parties SET sms_ok=false WHERE sms_ok AND sms_agreed_at IS NULL;
-- On the restricted list: invited to the event only some guests attend (Settings > restricted event).
ALTER TABLE parties ADD COLUMN IF NOT EXISTS ceremony boolean NOT NULL DEFAULT false;
-- Printed invitation card: null = not asked yet, true = mail one, false = digital only.
ALTER TABLE parties ADD COLUMN IF NOT EXISTS card_wanted boolean;
ALTER TABLE parties ADD COLUMN IF NOT EXISTS card_mailed_at timestamptz;
ALTER TABLE parties ADD COLUMN IF NOT EXISTS card_general boolean NOT NULL DEFAULT false;
-- RSVP deadline (YYYY-MM-DD, local date): 60 days after their first invitation was sent. Admins can change it.
ALTER TABLE parties ADD COLUMN IF NOT EXISTS rsvp_due text;
-- Days to reply chosen when the invitation was sent: 60 (usual) or 30 (late invitations, 4 reminders instead of 7).
ALTER TABLE parties ADD COLUMN IF NOT EXISTS rsvp_window int NOT NULL DEFAULT 60;
-- How many of the 7 automatic reminders have been scheduled for this guest.
ALTER TABLE parties ADD COLUMN IF NOT EXISTS auto_reminders int NOT NULL DEFAULT 0;
-- When an attending party used its one meal change (null = not yet). See mealChangeWindow in deadline.ts.
ALTER TABLE parties ADD COLUMN IF NOT EXISTS meal_changed_at timestamptz;
CREATE TABLE IF NOT EXISTS party_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  position int NOT NULL DEFAULT 0,
  first_name text NOT NULL,
  last_name text NOT NULL DEFAULT '',
  menu jsonb
);
CREATE INDEX IF NOT EXISTS party_members_party ON party_members (party_id, position);
-- Optional title shown before the first name: Mr., Dr., Chief, Nze, Lolo...
ALTER TABLE party_members ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
-- Titles offered in the admin dropdowns. Starts with the everyday courtesy titles; admins add their own.
CREATE TABLE IF NOT EXISTS name_titles (
  title text PRIMARY KEY,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS name_titles_lower ON name_titles (lower(title));
INSERT INTO name_titles (title, position) SELECT t, i FROM unnest(ARRAY['Mr.','Mrs.','Miss','Ms.','Mx.','Master','Dr.']) WITH ORDINALITY AS x(t, i) WHERE NOT EXISTS (SELECT 1 FROM name_titles);
CREATE TABLE IF NOT EXISTS guest_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS guest_attempts (
  id bigserial PRIMARY KEY,
  ip text,
  ok boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_attempts_ip ON guest_attempts (ip, created_at);
CREATE TABLE IF NOT EXISTS site_content (
  key text PRIMARY KEY,
  data jsonb NOT NULL,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid REFERENCES parties(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('email','sms')),
  kind text NOT NULL CHECK (kind IN ('invite','reminder')),
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','skipped','cancelled')),
  to_addr text,
  provider_id text,
  error text,
  batch text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  attempted_at timestamptz,
  sent_at timestamptz
);
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_kind_check;
ALTER TABLE messages ADD CONSTRAINT messages_kind_check CHECK (kind IN ('invite','reminder','update','pass','passfinal'));
-- Entry-pass messages (QR check-in add-on): which event a 24-hour reminder is for. Each party gets each pass message once per channel.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS event_id text;
CREATE UNIQUE INDEX IF NOT EXISTS messages_pass_once ON messages (party_id, channel, kind, coalesce(event_id, '')) WHERE kind IN ('pass','passfinal');
CREATE TABLE IF NOT EXISTS updates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject text,
  body text,
  sms text,
  include_password boolean NOT NULL DEFAULT false,
  channels text NOT NULL,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE messages ADD COLUMN IF NOT EXISTS update_id uuid REFERENCES updates(id) ON DELETE SET NULL;
-- QR check-in add-on: each party's entry code version (re-issuing a code adds one), whether an update email
-- carries each party's entry pass link, and who was checked in at which event (once per person per event).
ALTER TABLE parties ADD COLUMN IF NOT EXISTS entry_version int NOT NULL DEFAULT 1;
ALTER TABLE updates ADD COLUMN IF NOT EXISTS include_pass boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES party_members(id) ON DELETE CASCADE,
  event_id text NOT NULL,
  checked_in_at timestamptz NOT NULL DEFAULT now(),
  by_email text,
  UNIQUE (member_id, event_id)
);
CREATE INDEX IF NOT EXISTS checkins_event ON checkins (event_id, checked_in_at DESC);
CREATE INDEX IF NOT EXISTS messages_queue ON messages (channel, status, created_at);
CREATE INDEX IF NOT EXISTS messages_party ON messages (party_id, kind, channel);
CREATE TABLE IF NOT EXISTS gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid REFERENCES parties(id) ON DELETE SET NULL,
  from_label text,
  session_id text UNIQUE,
  amount_cents int NOT NULL,
  note text,
  status text NOT NULL DEFAULT 'started' CHECK (status IN ('started','processing','paid','failed','expired')),
  payer_email text,
  thanked boolean NOT NULL DEFAULT false,
  test_mode boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE INDEX IF NOT EXISTS gifts_status ON gifts (status, created_at);
CREATE TABLE IF NOT EXISTS guest_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  admin_id uuid NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  party_id uuid NOT NULL REFERENCES parties(id) ON DELETE CASCADE,
  as_status text NOT NULL CHECK (as_status IN ('pending','attending','declined')),
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS guest_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  party_id uuid REFERENCES parties(id) ON DELETE SET NULL,
  from_label text,
  pathname text NOT NULL UNIQUE,
  content_type text NOT NULL,
  size bigint NOT NULL DEFAULT 0,
  caption text,
  status text NOT NULL DEFAULT 'review' CHECK (status IN ('review','approved','hidden')),
  reviewed_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_uploads_status ON guest_uploads (status, created_at DESC);
`;
