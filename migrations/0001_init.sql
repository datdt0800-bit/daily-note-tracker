-- Khởi tạo bảng lưu trữ công việc, sự kiện và ghi chú hằng ngày trên Cloudflare D1
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'task' CHECK (category IN ('task', 'event', 'note')),
  task_date TEXT NOT NULL, -- Định dạng YYYY-MM-DD
  task_time TEXT DEFAULT '', -- Định dạng HH:mm (tùy chọn)
  is_priority INTEGER NOT NULL DEFAULT 0 CHECK (is_priority IN (0, 1)),
  is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(task_date);
CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(is_priority, task_date);
CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(is_completed, task_date);
