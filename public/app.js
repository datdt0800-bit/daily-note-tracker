const CATEGORY_LABELS = {
  task: 'Công việc',
  event: 'Sự kiện',
  note: 'Ghi chú',
};

const LOCAL_STORAGE_KEY = 'daily_note_local_tasks_v1';

const state = {
  activeTab: 'entry',
  useLocalFallback: false,
  allTasks: [],
  overviewMonth: toLocalMonthStr(new Date()),
  calendarMonth: toLocalMonthStr(new Date()),
  selectedDate: toLocalDateStr(new Date()),
};

// ---------- Date Helpers ----------
function pad2(n) {
  return String(n).padStart(2, '0');
}

function toLocalDateStr(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toLocalMonthStr(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return toLocalMonthStr(d);
}

function formatDateVN(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatMonthVN(monthStr) {
  if (!monthStr || !/^\d{4}-\d{2}$/.test(monthStr)) return monthStr || '';
  const [y, m] = monthStr.split('-');
  return `Tháng ${Number(m)} / ${y}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---------- Toast ----------
function showToast(message, type = 'default') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3200);
}

// ---------- API / Storage Layer ----------
function loadLocalTasks() {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalTasks(tasks) {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(tasks));
}

function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    if (a.task_date !== b.task_date) return a.task_date.localeCompare(b.task_date);
    if (a.is_priority !== b.is_priority) return Number(b.is_priority) - Number(a.is_priority);
    if (a.is_completed !== b.is_completed) return Number(a.is_completed) - Number(b.is_completed);
    if ((a.task_time || '') !== (b.task_time || '')) {
      return (a.task_time || '').localeCompare(b.task_time || '');
    }
    return Number(b.id) - Number(a.id);
  });
}

async function detectBackend() {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) throw new Error('Health check failed');
    const data = await res.json();
    if (!data.database_bound) {
      throw new Error('D1 not bound');
    }
    state.useLocalFallback = false;
  } catch {
    state.useLocalFallback = true;
  }
  updateStorageBadges();
}

function updateStorageBadges() {
  const desktopBadge = document.getElementById('storageModeBadge');
  const mobileBadge = document.getElementById('mobileStorageBadge');
  if (state.useLocalFallback) {
    desktopBadge.textContent = 'Local Preview';
    desktopBadge.classList.add('local');
    mobileBadge.textContent = 'Local';
    mobileBadge.classList.add('local');
  } else {
    desktopBadge.textContent = 'Cloudflare D1';
    desktopBadge.classList.remove('local');
    mobileBadge.textContent = 'D1';
    mobileBadge.classList.remove('local');
  }
}

async function apiFetchAllTasks() {
  if (state.useLocalFallback) {
    return sortTasks(loadLocalTasks());
  }
  const res = await fetch('/api/tasks', { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể tải danh sách công việc');
  return data.tasks || [];
}

async function apiCreateTask(payload) {
  if (state.useLocalFallback) {
    const tasks = loadLocalTasks();
    const nextId = tasks.reduce((max, t) => Math.max(max, Number(t.id) || 0), 0) + 1;
    const now = new Date().toISOString();
    const newTask = {
      id: nextId,
      title: payload.title,
      description: payload.description || '',
      category: payload.category || 'task',
      task_date: payload.task_date,
      task_time: payload.task_time || '',
      is_priority: Boolean(payload.is_priority),
      is_completed: Boolean(payload.is_completed),
      created_at: now,
      updated_at: now,
    };
    tasks.push(newTask);
    saveLocalTasks(tasks);
    return newTask;
  }

  const res = await fetch('/api/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể lưu công việc');
  return data.task;
}

async function apiUpdateTask(id, payload) {
  if (state.useLocalFallback) {
    const tasks = loadLocalTasks();
    const idx = tasks.findIndex((t) => Number(t.id) === Number(id));
    if (idx === -1) throw new Error('Không tìm thấy công việc');
    tasks[idx] = {
      ...tasks[idx],
      ...payload,
      updated_at: new Date().toISOString(),
    };
    saveLocalTasks(tasks);
    return tasks[idx];
  }

  const res = await fetch(`/api/tasks/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể cập nhật công việc');
  return data.task;
}

async function apiDeleteTask(id) {
  if (state.useLocalFallback) {
    const tasks = loadLocalTasks().filter((t) => Number(t.id) !== Number(id));
    saveLocalTasks(tasks);
    return;
  }

  const res = await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Không thể xóa công việc');
}

// ---------- Data Refresh & Rendering ----------
async function refreshData() {
  try {
    state.allTasks = await apiFetchAllTasks();
    renderAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAll() {
  renderSidebarStats();
  renderRecentTasks();
  renderTrackingList();
  renderMonthlyOverview();
  renderCalendar();
}

function renderSidebarStats() {
  const todayStr = toLocalDateStr(new Date());
  const currentMonth = toLocalMonthStr(new Date());

  document.getElementById('sidebarTodayDate').textContent = formatDateVN(todayStr);

  const todayTasks = state.allTasks.filter((t) => t.task_date === todayStr);
  const todayPending = todayTasks.filter((t) => !t.is_completed).length;
  document.getElementById('sidebarTodaySummary').textContent =
    todayTasks.length === 0
      ? 'Chưa có đầu mục nào hôm nay'
      : `${todayPending} chưa xong / ${todayTasks.length} đầu mục`;

  const totalPending = state.allTasks.filter((t) => !t.is_completed).length;
  const monthPriorityPending = state.allTasks.filter(
    (t) => t.task_date.startsWith(currentMonth) && t.is_priority && !t.is_completed
  ).length;

  document.getElementById('navPendingCount').textContent = String(totalPending);
  document.getElementById('navPriorityCount').textContent = String(monthPriorityPending);
}

function buildTaskCardHtml(task, { compact = false } = {}) {
  const priorityBadge = task.is_priority
    ? '<span class="badge badge-red">Ưu tiên</span>'
    : '';
  const categoryBadge = `<span class="badge badge-blue">${escapeHtml(
    CATEGORY_LABELS[task.category] || 'Công việc'
  )}</span>`;
  const timeText = task.task_time ? ` • ${escapeHtml(task.task_time)}` : '';
  const titleClass = task.is_priority ? 'task-title priority-text' : 'task-title';

  return `
    <div class="task-item ${task.is_priority ? 'is-priority' : ''} ${
    task.is_completed ? 'is-completed' : ''
  }" data-id="${task.id}">
      <input
        type="checkbox"
        class="task-check"
        data-action="toggle"
        data-id="${task.id}"
        ${task.is_completed ? 'checked' : ''}
        aria-label="Đánh dấu hoàn thành"
      />
      <div class="task-body">
        <div class="task-top">
          <span class="${titleClass}">${escapeHtml(task.title)}</span>
          ${priorityBadge}
          ${categoryBadge}
        </div>
        ${
          !compact && task.description
            ? `<p class="task-desc">${escapeHtml(task.description)}</p>`
            : ''
        }
        <div class="task-meta">
          <span>📅 ${formatDateVN(task.task_date)}${timeText}</span>
          ${task.is_completed ? '<span class="badge badge-green">Đã xong</span>' : ''}
        </div>
      </div>
      <div class="task-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-action="edit" data-id="${task.id}">
          Sửa
        </button>
        <button type="button" class="btn btn-danger-ghost" data-action="delete" data-id="${task.id}">
          Xóa
        </button>
      </div>
    </div>
  `;
}

function renderRecentTasks() {
  const container = document.getElementById('recentTasksList');
  const recent = [...state.allTasks]
    .sort((a, b) => Number(b.id) - Number(a.id))
    .slice(0, 6);

  if (recent.length === 0) {
    container.innerHTML = '<div class="empty-state-sm">Chưa có công việc nào được nhập.</div>';
    return;
  }

  container.innerHTML = recent.map((t) => buildTaskCardHtml(t, { compact: true })).join('');
}

function renderTrackingList() {
  const container = document.getElementById('trackingListContainer');
  const search = document.getElementById('listSearch').value.trim().toLowerCase();
  const dateFilter = document.getElementById('listDateFilter').value;
  const statusFilter = document.getElementById('listStatusFilter').value;
  const categoryFilter = document.getElementById('listCategoryFilter').value;
  const priorityOnly = document.getElementById('listPriorityOnly').checked;

  const filtered = state.allTasks.filter((t) => {
    if (dateFilter && t.task_date !== dateFilter) return false;
    if (statusFilter === 'pending' && t.is_completed) return false;
    if (statusFilter === 'completed' && !t.is_completed) return false;
    if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
    if (priorityOnly && !t.is_priority) return false;
    if (search) {
      const hay = `${t.title} ${t.description}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML =
      '<div class="empty-state">Không tìm thấy công việc nào phù hợp với bộ lọc hiện tại.</div>';
    return;
  }

  container.innerHTML = filtered.map((t) => buildTaskCardHtml(t)).join('');
}

function renderMonthlyOverview() {
  const month = state.overviewMonth;
  document.getElementById('overviewMonthPicker').value = month;
  document.getElementById('overviewMonthLabel').textContent = formatMonthVN(month);

  const monthTasks = state.allTasks.filter((t) => t.task_date.startsWith(`${month}-`));
  const total = monthTasks.length;
  const completed = monthTasks.filter((t) => t.is_completed).length;
  const pending = total - completed;
  const priorityTasks = monthTasks.filter((t) => t.is_priority);

  document.getElementById('statTotal').textContent = String(total);
  document.getElementById('statCompleted').textContent = String(completed);
  document.getElementById('statPending').textContent = String(pending);
  document.getElementById('statPriority').textContent = String(priorityTasks.length);

  const pct = total === 0 ? 0 : Math.round((completed / total) * 100);
  document.getElementById('overviewProgressPercent').textContent = `${pct}%`;
  document.getElementById('overviewProgressBar').style.width = `${pct}%`;

  document.getElementById('overviewPriorityBadge').textContent = `${priorityTasks.length} mục`;

  const priorityContainer = document.getElementById('overviewPriorityList');
  if (priorityTasks.length === 0) {
    priorityContainer.innerHTML =
      '<div class="empty-state-sm">Không có công việc ưu tiên nào trong tháng này.</div>';
  } else {
    priorityContainer.innerHTML = priorityTasks.map((t) => buildTaskCardHtml(t)).join('');
  }

  const allContainer = document.getElementById('overviewAllList');
  if (monthTasks.length === 0) {
    allContainer.innerHTML =
      '<div class="empty-state-sm">Chưa có công việc hoặc sự kiện nào trong tháng này.</div>';
  } else {
    allContainer.innerHTML = monthTasks.map((t) => buildTaskCardHtml(t)).join('');
  }
}

function renderCalendar() {
  const month = state.calendarMonth;
  document.getElementById('calMonthPicker').value = month;
  document.getElementById('calendarMonthTitle').textContent = formatMonthVN(month);

  const [year, mon] = month.split('-').map(Number);
  const firstDay = new Date(year, mon - 1, 1);
  // Convert Sunday=0..Saturday=6 to Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(year, mon - 1, 1 - startOffset);

  const todayStr = toLocalDateStr(new Date());
  const tasksByDate = new Map();
  for (const t of state.allTasks) {
    if (!tasksByDate.has(t.task_date)) {
      tasksByDate.set(t.task_date, []);
    }
    tasksByDate.get(t.task_date).push(t);
  }

  const cells = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateStr = toLocalDateStr(cellDate);
    const isCurrentMonth = cellDate.getMonth() === mon - 1;
    const isToday = dateStr === todayStr;
    const isSelected = dateStr === state.selectedDate;
    const dayTasks = tasksByDate.get(dateStr) || [];

    const maxVisible = 3;
    const visibleItems = dayTasks.slice(0, maxVisible);
    const extraCount = dayTasks.length - visibleItems.length;

    const pillsHtml = visibleItems
      .map((t) => {
        const cls = t.is_completed
          ? 'calendar-pill completed'
          : t.is_priority
          ? 'calendar-pill priority'
          : 'calendar-pill';
        const prefix = t.task_time ? `${t.task_time} ` : '';
        return `<div class="${cls}" title="${escapeHtml(t.title)}">${escapeHtml(
          prefix + t.title
        )}</div>`;
      })
      .join('');

    cells.push(`
      <button
        type="button"
        class="calendar-cell ${isCurrentMonth ? '' : 'other-month'} ${isToday ? 'is-today' : ''} ${
      isSelected ? 'is-selected' : ''
    }"
        data-date="${dateStr}"
      >
        <div class="cell-header">
          <span class="cell-day-num">${cellDate.getDate()}</span>
          ${dayTasks.length > 0 ? `<span class="cell-count">${dayTasks.length} việc</span>` : ''}
        </div>
        <div class="cell-items">
          ${pillsHtml}
          ${extraCount > 0 ? `<div class="cell-more">+${extraCount} mục khác</div>` : ''}
        </div>
      </button>
    `);
  }

  document.getElementById('calendarGrid').innerHTML = cells.join('');
  renderSelectedDayDetail();
}

function renderSelectedDayDetail() {
  const dateStr = state.selectedDate;
  document.getElementById('selectedDayTitle').textContent = `Ngày ${formatDateVN(dateStr)}`;

  const dayTasks = state.allTasks.filter((t) => t.task_date === dateStr);
  const container = document.getElementById('selectedDayList');

  if (dayTasks.length === 0) {
    container.innerHTML =
      '<div class="empty-state-sm">Không có công việc hoặc sự kiện nào trong ngày này.</div>';
    return;
  }

  container.innerHTML = dayTasks.map((t) => buildTaskCardHtml(t)).join('');
}

// ---------- Navigation & Modals ----------
function switchTab(tabName) {
  state.activeTab = tabName;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('active', panel.id === `tab-${tabName}`);
  });
  closeMobileSidebar();
}

function openMobileSidebar() {
  document.getElementById('sidebar').classList.add('open');
  document.getElementById('sidebarOverlay').classList.add('open');
}

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

function openEditModal(taskId) {
  const task = state.allTasks.find((t) => Number(t.id) === Number(taskId));
  if (!task) return;

  document.getElementById('editTaskId').value = task.id;
  document.getElementById('editTitle').value = task.title;
  document.getElementById('editCategory').value = task.category;
  document.getElementById('editDate').value = task.task_date;
  document.getElementById('editTime').value = task.task_time || '';
  document.getElementById('editDescription').value = task.description || '';
  document.getElementById('editPriority').checked = Boolean(task.is_priority);
  document.getElementById('editCompleted').checked = Boolean(task.is_completed);

  document.getElementById('editModal').classList.remove('hidden');
}

function closeEditModal() {
  document.getElementById('editModal').classList.add('hidden');
}

// ---------- Event Handlers ----------
async function handleTaskAction(e) {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;
  const id = Number(target.dataset.id);

  if (action === 'toggle') {
    const isCompleted = target.checked;
    try {
      await apiUpdateTask(id, { is_completed: isCompleted });
      await refreshData();
      showToast(isCompleted ? 'Đã đánh dấu hoàn thành!' : 'Đã chuyển lại chưa hoàn thành.');
    } catch (err) {
      target.checked = !isCompleted;
      showToast(err.message, 'error');
    }
  } else if (action === 'edit') {
    openEditModal(id);
  } else if (action === 'delete') {
    if (!confirm('Bạn có chắc muốn xóa đầu mục này không?')) return;
    try {
      await apiDeleteTask(id);
      await refreshData();
      showToast('Đã xóa đầu mục.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
}

function bindEvents() {
  // Sidebar navigation
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.gotoTab));
  });

  document.getElementById('mobileMenuBtn').addEventListener('click', openMobileSidebar);
  document.getElementById('sidebarOverlay').addEventListener('click', closeMobileSidebar);

  // Entry form
  const entryForm = document.getElementById('taskEntryForm');
  entryForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('entrySubmitBtn');
    submitBtn.disabled = true;

    const payload = {
      title: document.getElementById('entryTitle').value.trim(),
      category: document.getElementById('entryCategory').value,
      task_date: document.getElementById('entryDate').value,
      task_time: document.getElementById('entryTime').value,
      description: document.getElementById('entryDescription').value.trim(),
      is_priority: document.getElementById('entryPriority').checked,
      is_completed: false,
    };

    try {
      await apiCreateTask(payload);
      entryForm.reset();
      document.getElementById('entryDate').value = payload.task_date;
      state.selectedDate = payload.task_date;
      state.overviewMonth = payload.task_date.slice(0, 7);
      state.calendarMonth = payload.task_date.slice(0, 7);
      await refreshData();
      showToast('Đã lưu công việc vào danh sách theo dõi!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });

  // Filters on tracking list
  ['listSearch', 'listDateFilter', 'listStatusFilter', 'listCategoryFilter', 'listPriorityOnly'].forEach(
    (id) => {
      document.getElementById(id).addEventListener('input', renderTrackingList);
      document.getElementById(id).addEventListener('change', renderTrackingList);
    }
  );

  document.getElementById('clearDateFilterBtn').addEventListener('click', () => {
    document.getElementById('listDateFilter').value = '';
    renderTrackingList();
  });

  // Month navigators (Overview)
  document.getElementById('overviewPrevMonth').addEventListener('click', () => {
    state.overviewMonth = shiftMonth(state.overviewMonth, -1);
    renderMonthlyOverview();
  });
  document.getElementById('overviewNextMonth').addEventListener('click', () => {
    state.overviewMonth = shiftMonth(state.overviewMonth, 1);
    renderMonthlyOverview();
  });
  document.getElementById('overviewMonthPicker').addEventListener('change', (e) => {
    if (e.target.value) {
      state.overviewMonth = e.target.value;
      renderMonthlyOverview();
    }
  });

  // Month navigators (Calendar)
  document.getElementById('calPrevMonth').addEventListener('click', () => {
    state.calendarMonth = shiftMonth(state.calendarMonth, -1);
    renderCalendar();
  });
  document.getElementById('calNextMonth').addEventListener('click', () => {
    state.calendarMonth = shiftMonth(state.calendarMonth, 1);
    renderCalendar();
  });
  document.getElementById('calMonthPicker').addEventListener('change', (e) => {
    if (e.target.value) {
      state.calendarMonth = e.target.value;
      renderCalendar();
    }
  });
  document.getElementById('calTodayBtn').addEventListener('click', () => {
    const today = new Date();
    state.calendarMonth = toLocalMonthStr(today);
    state.selectedDate = toLocalDateStr(today);
    renderCalendar();
  });

  // Calendar day selection
  document.getElementById('calendarGrid').addEventListener('click', (e) => {
    const cell = e.target.closest('.calendar-cell');
    if (!cell) return;
    const dateStr = cell.dataset.date;
    state.selectedDate = dateStr;
    const clickedMonth = dateStr.slice(0, 7);
    if (clickedMonth !== state.calendarMonth) {
      state.calendarMonth = clickedMonth;
    }
    renderCalendar();
  });

  // Add on selected day button
  document.getElementById('addOnSelectedDayBtn').addEventListener('click', () => {
    document.getElementById('entryDate').value = state.selectedDate;
    switchTab('entry');
    document.getElementById('entryTitle').focus();
  });

  // Delegated task actions (toggle, edit, delete) across all lists
  ['recentTasksList', 'trackingListContainer', 'overviewPriorityList', 'overviewAllList', 'selectedDayList'].forEach(
    (id) => {
      const el = document.getElementById(id);
      el.addEventListener('click', (e) => {
        if (e.target.matches('input[type="checkbox"][data-action="toggle"]')) return;
        handleTaskAction(e);
      });
      el.addEventListener('change', (e) => {
        if (e.target.matches('input[type="checkbox"][data-action="toggle"]')) {
          handleTaskAction(e);
        }
      });
    }
  );

  // Edit modal
  document.getElementById('closeEditModalBtn').addEventListener('click', closeEditModal);
  document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);
  document.getElementById('editModalBackdrop').addEventListener('click', closeEditModal);

  document.getElementById('editTaskForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = Number(document.getElementById('editTaskId').value);
    const payload = {
      title: document.getElementById('editTitle').value.trim(),
      category: document.getElementById('editCategory').value,
      task_date: document.getElementById('editDate').value,
      task_time: document.getElementById('editTime').value,
      description: document.getElementById('editDescription').value.trim(),
      is_priority: document.getElementById('editPriority').checked,
      is_completed: document.getElementById('editCompleted').checked,
    };

    try {
      await apiUpdateTask(id, payload);
      closeEditModal();
      await refreshData();
      showToast('Đã cập nhật đầu mục!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// ---------- Init ----------
async function init() {
  const todayStr = toLocalDateStr(new Date());
  document.getElementById('entryDate').value = todayStr;
  document.getElementById('overviewMonthPicker').value = state.overviewMonth;
  document.getElementById('calMonthPicker').value = state.calendarMonth;

  bindEvents();
  await detectBackend();
  await refreshData();
}

init();
