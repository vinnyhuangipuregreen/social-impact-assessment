/** 所有資料表一律以 sia_ 為前綴 */
export const TABLES = [
  'sia_regions', 'sia_branches', 'sia_branch_contacts', 'sia_templates', 'sia_events',
  'sia_participants', 'sia_responses', 'sia_notifications', 'sia_parameters', 'sia_settings', 'sia_audit_logs', 'sia_line_bindings', 'sia_lifecycle_history', 'sia_lifecycle_events', 'sia_event_archive', 'sia_question_sets',
] as const;

export const SCHEMA_VERSION = 12;

export const DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS sia_regions (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_branches (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    region_id TEXT NOT NULL REFERENCES sia_regions(id),
    contact_name TEXT NOT NULL DEFAULT '', contact_phone_masked TEXT NOT NULL DEFAULT '',
    contact_phone_hash TEXT NOT NULL DEFAULT '', pin_hash TEXT NOT NULL DEFAULT '',
    verify_status TEXT NOT NULL DEFAULT '原有資料', discrepancy TEXT NOT NULL DEFAULT '',
    alt_name TEXT NOT NULL DEFAULT '', basis TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '', ref_urls TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS sia_idx_branches_region ON sia_branches(region_id)`,
  `CREATE TABLE IF NOT EXISTS sia_branch_contacts (
    id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES sia_branches(id),
    contact_name TEXT NOT NULL, contact_phone_masked TEXT NOT NULL,
    started_at TEXT NOT NULL, ended_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sia_templates (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, year INTEGER NOT NULL, description TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1, schema_json TEXT NOT NULL, event_type TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_events (
    id TEXT PRIMARY KEY, branch_id TEXT NOT NULL REFERENCES sia_branches(id),
    name TEXT NOT NULL, type TEXT NOT NULL, event_date TEXT NOT NULL,
    expected_count INTEGER NOT NULL DEFAULT 0, budget INTEGER NOT NULL DEFAULT 0, location TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT '', district TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
    lifecycle_version INTEGER NOT NULL DEFAULT 0, legacy_id TEXT,
    template_id TEXT NOT NULL REFERENCES sia_templates(id),
    template_snapshot TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS sia_idx_events_branch ON sia_events(branch_id)`,
  `CREATE TABLE IF NOT EXISTS sia_participants (
    id TEXT PRIMARY KEY, phone_hash TEXT NOT NULL UNIQUE, phone_masked TEXT NOT NULL,
    name TEXT NOT NULL DEFAULT '', is_fgs INTEGER NOT NULL DEFAULT 0,
    supervisor_area TEXT NOT NULL DEFAULT '', fgs_branch TEXT NOT NULL DEFAULT '',
    line_user_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_responses (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES sia_events(id),
    participant_id TEXT NOT NULL REFERENCES sia_participants(id),
    stage TEXT NOT NULL CHECK (stage IN ('T0','T1','T2','T3')),
    role TEXT NOT NULL CHECK (role IN ('general','cadre')),
    answers_json TEXT NOT NULL, dim_scores_json TEXT NOT NULL DEFAULT '{}',
    submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_id, participant_id, stage)
  )`,
  `CREATE INDEX IF NOT EXISTS sia_idx_responses_event ON sia_responses(event_id, stage)`,
  `CREATE TABLE IF NOT EXISTS sia_notifications (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL REFERENCES sia_events(id),
    participant_id TEXT NOT NULL REFERENCES sia_participants(id),
    stage TEXT NOT NULL, channel TEXT NOT NULL DEFAULT 'mock',
    status TEXT NOT NULL DEFAULT 'pending', scheduled_at TEXT NOT NULL, sent_at TEXT,
    payload TEXT NOT NULL DEFAULT '', error TEXT, send_count INTEGER NOT NULL DEFAULT 0,
    UNIQUE (event_id, participant_id, stage)
  )`,
  `CREATE INDEX IF NOT EXISTS sia_idx_notifications_due ON sia_notifications(status, scheduled_at)`,
  `CREATE TABLE IF NOT EXISTS sia_parameters (
    key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_settings (
    key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_lifecycle_history (
    version INTEGER PRIMARY KEY, config_json TEXT NOT NULL, locked INTEGER NOT NULL DEFAULT 1,
    actor TEXT NOT NULL DEFAULT 'admin', summary TEXT NOT NULL DEFAULT '', applied_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sia_lifecycle_events (
    version INTEGER NOT NULL, event_id TEXT NOT NULL REFERENCES sia_events(id),
    prev_version INTEGER NOT NULL DEFAULT 0, phase_before TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (version, event_id)
  )`,
  `CREATE TABLE IF NOT EXISTS sia_event_archive (
    id TEXT PRIMARY KEY, event_id TEXT NOT NULL, event_name TEXT NOT NULL, branch_code TEXT NOT NULL DEFAULT '',
    payload_json TEXT NOT NULL, responses INTEGER NOT NULL DEFAULT 0, reason TEXT NOT NULL DEFAULT '',
    deleted_by TEXT NOT NULL DEFAULT 'admin', deleted_at TEXT NOT NULL DEFAULT (datetime('now')),
    restored_at TEXT, restored_by TEXT, restored_event_id TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sia_question_sets (
    id TEXT PRIMARY KEY, event_type TEXT NOT NULL, stage TEXT NOT NULL, role TEXT NOT NULL,
    name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', questions_json TEXT NOT NULL,
    updated_by TEXT NOT NULL DEFAULT 'system', updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (event_type, stage, role)
  )`,
  `CREATE TABLE IF NOT EXISTS sia_line_bindings (
    code TEXT PRIMARY KEY, participant_id TEXT NOT NULL REFERENCES sia_participants(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL, used_at TEXT
  )`,
  `CREATE TABLE IF NOT EXISTS sia_audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];
