const ALLOWED_CATEGORIES = new Set(['task', 'event', 'note']);
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_REGEX = /^\d{4}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

let schemaInitialized = false;

async function ensureSchema(db) {
  if (schemaInitialized) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS tasks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        description TEXT DEFAULT '',
        category TEXT NOT NULL DEFAULT 'task' CHECK (category IN ('task', 'event', 'note')),
        task_date TEXT NOT NULL,
        task_time TEXT DEFAULT '',
        is_priority INTEGER NOT NULL DEFAULT 0 CHECK (is_priority IN (0, 1)),
        is_completed INTEGER NOT NULL DEFAULT 0 CHECK (is_completed IN (0, 1)),
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
      )
    `),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(task_date)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(is_priority, task_date)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(is_completed, task_date)'),
  ]);
  schemaInitialized = true;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function errorResponse(message, status = 400) {
  return jsonResponse({ error: message }, status);
}

function normalizeTaskRow(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    category: row.category,
    task_date: row.task_date,
    task_time: row.task_time || '',
    is_priority: Boolean(row.is_priority),
    is_completed: Boolean(row.is_completed),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function validatePayload(body, isPartial = false) {
  if (!body || typeof body !== 'object') {
    return { error: 'Dữ liệu gửi lên không hợp lệ.' };
  }

  const result = {};

  if (!isPartial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      return { error: 'Vui lòng nhập tiêu đề công việc hoặc sự kiện.' };
    }
    if (title.length > 200) {
      return { error: 'Tiêu đề không được vượt quá 200 ký tự.' };
    }
    result.title = title;
  }

  if (!isPartial || body.description !== undefined) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (description.length > 2000) {
      return { error: 'Ghi chú chi tiết không được vượt quá 2000 ký tự.' };
    }
    result.description = description;
  }

  if (!isPartial || body.category !== undefined) {
    const category = body.category ?? 'task';
    if (!ALLOWED_CATEGORIES.has(category)) {
      return { error: 'Loại đầu mục không hợp lệ (task, event, note).' };
    }
    result.category = category;
  }

  if (!isPartial || body.task_date !== undefined) {
    const taskDate = typeof body.task_date === 'string' ? body.task_date.trim() : '';
    if (!DATE_REGEX.test(taskDate)) {
      return { error: 'Ngày tháng phải đúng định dạng YYYY-MM-DD.' };
    }
    result.task_date = taskDate;
  }

  if (!isPartial || body.task_time !== undefined) {
    const taskTime = typeof body.task_time === 'string' ? body.task_time.trim() : '';
    if (taskTime !== '' && !TIME_REGEX.test(taskTime)) {
      return { error: 'Giờ thực hiện phải đúng định dạng HH:mm.' };
    }
    result.task_time = taskTime;
  }

  if (!isPartial || body.is_priority !== undefined) {
    result.is_priority = body.is_priority ? 1 : 0;
  }

  if (!isPartial || body.is_completed !== undefined) {
    result.is_completed = body.is_completed ? 1 : 0;
  }

  return { data: result };
}

async function handleGetTasks(request, env) {
  const url = new URL(request.url);
  const month = url.searchParams.get('month');
  const date = url.searchParams.get('date');
  const status = url.searchParams.get('status');
  const category = url.searchParams.get('category');
  const priority = url.searchParams.get('priority');
  const q = url.searchParams.get('q')?.trim();

  const conditions = [];
  const params = [];

  if (date) {
    if (!DATE_REGEX.test(date)) {
      return errorResponse('Tham số date không hợp lệ.');
    }
    conditions.push('task_date = ?');
    params.push(date);
  } else if (month) {
    if (!MONTH_REGEX.test(month)) {
      return errorResponse('Tham số month phải có định dạng YYYY-MM.');
    }
    conditions.push('task_date LIKE ?');
    params.push(`${month}-%`);
  }

  if (status === 'pending') {
    conditions.push('is_completed = 0');
  } else if (status === 'completed') {
    conditions.push('is_completed = 1');
  }

  if (category && ALLOWED_CATEGORIES.has(category)) {
    conditions.push('category = ?');
    params.push(category);
  }

  if (priority === '1' || priority === 'true') {
    conditions.push('is_priority = 1');
  }

  if (q) {
    conditions.push('(title LIKE ? OR description LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, title, description, category, task_date, task_time, is_priority, is_completed, created_at, updated_at
    FROM tasks
    ${whereClause}
    ORDER BY task_date ASC, is_priority DESC, is_completed ASC, task_time ASC, id DESC
  `;

  const { results } = await env.DB.prepare(sql).bind(...params).all();
  return jsonResponse({ tasks: (results || []).map(normalizeTaskRow) });
}

async function handleGetSummary(request, env) {
  const url = new URL(request.url);
  const month = url.searchParams.get('month');
  if (!month || !MONTH_REGEX.test(month)) {
    return errorResponse('Tham số month (YYYY-MM) là bắt buộc.');
  }

  const { results } = await env.DB.prepare(`
    SELECT id, title, description, category, task_date, task_time, is_priority, is_completed, created_at, updated_at
    FROM tasks
    WHERE task_date LIKE ?
    ORDER BY task_date ASC, is_priority DESC, is_completed ASC, task_time ASC, id DESC
  `)
    .bind(`${month}-%`)
    .all();

  const tasks = (results || []).map(normalizeTaskRow);
  const total = tasks.length;
  const completed = tasks.filter((t) => t.is_completed).length;
  const pending = total - completed;
  const priorityTotal = tasks.filter((t) => t.is_priority).length;
  const priorityPending = tasks.filter((t) => t.is_priority && !t.is_completed).length;

  return jsonResponse({
    month,
    stats: {
      total,
      completed,
      pending,
      priority_total: priorityTotal,
      priority_pending: priorityPending,
    },
    tasks,
  });
}

async function handleCreateTask(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse('JSON không hợp lệ.');
  }

  const { data, error } = validatePayload(body, false);
  if (error) {
    return errorResponse(error);
  }

  const insertResult = await env.DB.prepare(`
    INSERT INTO tasks (title, description, category, task_date, task_time, is_priority, is_completed)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
    .bind(
      data.title,
      data.description,
      data.category,
      data.task_date,
      data.task_time,
      data.is_priority,
      data.is_completed
    )
    .run();

  const newId = insertResult.meta?.last_row_id;
  const created = await env.DB.prepare(`
    SELECT id, title, description, category, task_date, task_time, is_priority, is_completed, created_at, updated_at
    FROM tasks
    WHERE id = ?
  `)
    .bind(newId)
    .first();

  return jsonResponse({ task: normalizeTaskRow(created) }, 201);
}

async function handleUpdateTask(id, request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return errorResponse('JSON không hợp lệ.');
  }

  const { data, error } = validatePayload(body, true);
  if (error) {
    return errorResponse(error);
  }

  const fields = Object.keys(data);
  if (fields.length === 0) {
    return errorResponse('Không có trường nào cần cập nhật.');
  }

  const existing = await env.DB.prepare('SELECT id FROM tasks WHERE id = ?').bind(id).first();
  if (!existing) {
    return errorResponse('Không tìm thấy công việc.', 404);
  }

  const assignments = fields.map((field) => `${field} = ?`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
  const values = fields.map((field) => data[field]);
  values.push(id);

  await env.DB.prepare(`UPDATE tasks SET ${assignments.join(', ')} WHERE id = ?`)
    .bind(...values)
    .run();

  const updated = await env.DB.prepare(`
    SELECT id, title, description, category, task_date, task_time, is_priority, is_completed, created_at, updated_at
    FROM tasks
    WHERE id = ?
  `)
    .bind(id)
    .first();

  return jsonResponse({ task: normalizeTaskRow(updated) });
}

async function handleDeleteTask(id, env) {
  const result = await env.DB.prepare('DELETE FROM tasks WHERE id = ?').bind(id).run();
  if (!result.meta?.changes) {
    return errorResponse('Không tìm thấy công việc để xóa.', 404);
  }
  return jsonResponse({ deleted: true, id });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      if (pathname === '/api/health' && request.method === 'GET') {
        return jsonResponse({
          ok: true,
          database_bound: Boolean(env.DB),
          timestamp: new Date().toISOString(),
        });
      }

      if (!env.DB) {
        return errorResponse(
          'Chưa cấu hình binding D1 database ("DB") trong Cloudflare Worker.',
          500
        );
      }

      try {
        await ensureSchema(env.DB);

        if (pathname === '/api/tasks' && request.method === 'GET') {
          return await handleGetTasks(request, env);
        }

        if (pathname === '/api/tasks' && request.method === 'POST') {
          return await handleCreateTask(request, env);
        }

        if (pathname === '/api/tasks/summary' && request.method === 'GET') {
          return await handleGetSummary(request, env);
        }

        const match = pathname.match(/^\/api\/tasks\/(\d+)$/);
        if (match) {
          const id = Number(match[1]);
          if (request.method === 'PATCH' || request.method === 'PUT') {
            return await handleUpdateTask(id, request, env);
          }
          if (request.method === 'DELETE') {
            return await handleDeleteTask(id, env);
          }
        }

        return errorResponse('API endpoint không tồn tại.', 404);
      } catch (err) {
        console.error('Worker API error:', err);
        return errorResponse(
          `Lỗi máy chủ khi truy vấn dữ liệu D1: ${err?.message || 'Không xác định'}`,
          500
        );
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  },
};
