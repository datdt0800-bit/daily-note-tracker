-- Nâng cấp bảng tasks thêm deadline, thời gian hoàn thành và lặp lại
ALTER TABLE tasks ADD COLUMN deadline_date TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN completed_at TEXT DEFAULT '';
ALTER TABLE tasks ADD COLUMN recurrence TEXT NOT NULL DEFAULT 'none';

-- Bảng quản lý Nhà cung cấp
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT DEFAULT '',
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  website TEXT DEFAULT '',
  address TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Bảng lưu Link Video & Web hay
CREATE TABLE IF NOT EXISTS bookmarks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'web' CHECK (media_type IN ('video', 'web', 'tool', 'doc')),
  topic TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Bảng Sinh nhật bạn bè, Ma chay, Hiếu hỉ
CREATE TABLE IF NOT EXISTS life_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  person_name TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT 'birthday' CHECK (event_type IN ('birthday', 'wedding', 'funeral', 'anniversary')),
  event_date TEXT NOT NULL,
  calendar_type TEXT NOT NULL DEFAULT 'solar' CHECK (calendar_type IN ('solar', 'lunar')),
  recur_yearly INTEGER NOT NULL DEFAULT 1 CHECK (recur_yearly IN (0, 1)),
  phone TEXT DEFAULT '',
  gift_note TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Bảng Kho mật khẩu ứng dụng (lưu ciphertext AES-GCM mã hóa ở client)
CREATE TABLE IF NOT EXISTS vault_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app_name TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  password_enc TEXT NOT NULL,
  url TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'other',
  notes TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Bảng cấu hình chung (lưu hash PIN + gợi ý PIN cho Kho mật khẩu)
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
