/*
  ⚡ js/app.js — TaskFlow v2
  Enhanced task manager with:
  - Confirm-before-delete modal
  - Priority pill selector
  - Animated progress ring
  - Time-ago timestamps
  - Empty state management
  - Smooth drag & drop
*/

/* ============================================================
  SECTION 1: DATA & STATE
============================================================ */

// Load from localStorage or use demo tasks
let tasks = JSON.parse(localStorage.getItem('taskflow-v2')) || [];

let activeFilter  = 'all';
let draggingId    = null;
let deleteTargetId = null;     // which task the delete modal is for
let selectedPriority = 'medium';

/* ============================================================
  SECTION 2: DOM REFERENCES
============================================================ */
const taskInput     = document.getElementById('task-input');
const addBtn        = document.getElementById('add-btn');
const priorityValue = document.getElementById('priority-value');
const toastEl       = document.getElementById('toast');
const toastMsg      = document.getElementById('toast-msg');
const toastIcon     = document.getElementById('toast-icon');
const ringFill      = document.getElementById('ring-fill');
const ringPct       = document.getElementById('ring-pct');
const dateDisplay   = document.getElementById('date-display');
const taskCounter   = document.getElementById('task-counter');
const modalOverlay  = document.getElementById('modal-overlay');
const modalConfirm  = document.getElementById('modal-confirm');
const modalCancel   = document.getElementById('modal-cancel');

const listTodo      = document.getElementById('list-todo');
const listInProgress= document.getElementById('list-inprogress');
const listDone      = document.getElementById('list-done');

/* ============================================================
  SECTION 3: UTILITIES
============================================================ */

function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
}

function saveTasks() {
  localStorage.setItem('taskflow-v2', JSON.stringify(tasks));
}

// Escape HTML to prevent XSS attacks (never trust user input!)
function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text;
  return d.innerHTML;
}

/**
 * timeAgo(timestamp)
 * Converts a Unix timestamp to a human-readable "time ago" string.
 * e.g. "just now", "5m ago", "2h ago", "3d ago"
 */
function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60)   return 'just now';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
  return Math.floor(seconds / 86400) + 'd ago';
}

/**
 * showToast(message, icon)
 * Shows a brief pill notification at the bottom of the screen.
 */
let toastTimer = null;
function showToast(message, icon = '✦') {
  toastMsg.textContent = message;
  toastIcon.textContent = icon;
  toastEl.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(function() {
    toastEl.classList.remove('show');
  }, 2800);
}

/* ============================================================
  SECTION 4: PRIORITY PILL SELECTOR
  Clicking a pill updates selectedPriority
============================================================ */

document.querySelectorAll('.pill').forEach(function(pill) {
  pill.addEventListener('click', function() {
    // Remove active from all pills
    document.querySelectorAll('.pill').forEach(function(p) {
      p.classList.remove('pill--active');
    });
    // Set active on clicked pill
    pill.classList.add('pill--active');
    selectedPriority = pill.dataset.priority;
  });
});

/* ============================================================
  SECTION 5: RENDERING
============================================================ */

/**
 * createTaskCard(task)
 * Builds one task card DOM element and attaches all its events.
 */
function createTaskCard(task) {
  const card = document.createElement('div');
  card.className = `task-card priority-${task.priority}${task.status === 'done' ? ' is-done' : ''}`;
  card.dataset.id = task.id;
  card.draggable  = true;

  card.innerHTML = `
    <div class="card-top">
      <span class="task-text">${escapeHtml(task.text)}</span>
      <div class="card-actions">
        <button class="action-btn done"   title="${task.status === 'done' ? 'Reopen' : 'Mark done'}">
          ${task.status === 'done' ? '↩' : '✓'}
        </button>
        <button class="action-btn delete" title="Delete task">✕</button>
      </div>
    </div>
    <div class="card-footer">
      <span class="priority-badge ${task.priority}">${task.priority}</span>
      <span class="card-time">${timeAgo(task.created)}</span>
    </div>
  `;

  // ✓ Mark done / reopen
  card.querySelector('.done').addEventListener('click', function(e) {
    e.stopPropagation();
    toggleDone(task.id);
  });

  // ✕ Delete — show confirm modal
  card.querySelector('.delete').addEventListener('click', function(e) {
    e.stopPropagation();
    openDeleteModal(task.id);
  });

  // --- Drag & Drop Events ---
  card.addEventListener('dragstart', function() {
    draggingId = task.id;
    setTimeout(function() { card.classList.add('dragging'); }, 0);
  });

  card.addEventListener('dragend', function() {
    card.classList.remove('dragging');
    draggingId = null;
    document.querySelectorAll('.task-list').forEach(function(l) {
      l.classList.remove('drag-over');
    });
    // Remove any placeholder
    document.querySelectorAll('.drop-placeholder').forEach(function(p) {
      p.remove();
    });
  });

  return card;
}

/**
 * renderBoard()
 * Clears and redraws the whole board from the tasks array.
 * Also updates all counters, the ring, and empty states.
 */
function renderBoard() {
  // Split tasks by status
  const todoTasks     = tasks.filter(function(t) { return t.status === 'todo'; });
  const progressTasks = tasks.filter(function(t) { return t.status === 'inprogress'; });
  const doneTasks     = tasks.filter(function(t) { return t.status === 'done'; });

  // Apply sidebar filter
  function filtered(list) {
    if (activeFilter === 'all')  return list;
    if (activeFilter === 'done') return list.filter(function(t) { return t.status === 'done'; });
    return list.filter(function(t) { return t.priority === activeFilter; });
  }

  // Clear columns (keep empty-state elements)
  [listTodo, listInProgress, listDone].forEach(function(list) {
    Array.from(list.children).forEach(function(child) {
      if (!child.classList.contains('empty-state')) child.remove();
    });
  });

  // Render filtered tasks into each column
  filtered(todoTasks).forEach(function(task) {
    listTodo.insertBefore(createTaskCard(task), listTodo.querySelector('.empty-state'));
  });

  filtered(progressTasks).forEach(function(task) {
    listInProgress.insertBefore(createTaskCard(task), listInProgress.querySelector('.empty-state'));
  });

  filtered(doneTasks).forEach(function(task) {
    listDone.insertBefore(createTaskCard(task), listDone.querySelector('.empty-state'));
  });

  // Show/hide empty states
  toggleEmptyState('empty-todo',       filtered(todoTasks).length === 0);
  toggleEmptyState('empty-inprogress', filtered(progressTasks).length === 0);
  toggleEmptyState('empty-done',       filtered(doneTasks).length === 0);

  // Update column badges
  document.getElementById('col-todo-count').textContent       = todoTasks.length;
  document.getElementById('col-inprogress-count').textContent = progressTasks.length;
  document.getElementById('col-done-count').textContent       = doneTasks.length;

  // Update sidebar counts
  document.getElementById('count-all').textContent     = tasks.length;
  document.getElementById('count-pending').textContent = todoTasks.length + progressTasks.length;
  document.getElementById('count-done').textContent    = doneTasks.length;

  // Animate stat numbers
  document.querySelectorAll('.stat-num').forEach(function(el) {
    el.classList.remove('pop');
    void el.offsetWidth; // force reflow to restart animation
    el.classList.add('pop');
  });

  // Top bar counter
  const total = tasks.length;
  taskCounter.textContent = total + (total === 1 ? ' task' : ' tasks');

  // Update progress ring
  updateRing(doneTasks.length, total);
}

function toggleEmptyState(id, show) {
  const el = document.getElementById(id);
  if (el) el.style.display = show ? 'flex' : 'none';
}

/**
 * updateRing(done, total)
 * Animates the circular SVG progress ring.
 * The circumference of the circle = 2 * π * r = 2 * 3.14 * 50 ≈ 314
 * stroke-dashoffset controls how much of the circle is "filled".
 */
function updateRing(done, total) {
  const circumference = 314;
  const pct = total > 0 ? done / total : 0;
  const offset = circumference - (pct * circumference);

  ringFill.style.strokeDashoffset = offset;
  ringPct.textContent = Math.round(pct * 100) + '%';

  // Change ring colour when all done
  if (pct === 1 && total > 0) {
    ringFill.style.stroke = '#10b981';
    ringPct.style.color   = '#10b981';
  } else {
    ringFill.style.stroke = '#6366f1';
    ringPct.style.color   = '';
  }
}

/* ============================================================
  SECTION 6: TASK ACTIONS
============================================================ */

function addTask() {
  const text = taskInput.value.trim();
  if (!text) {
    // Shake the input to signal the error
    taskInput.style.animation = 'none';
    void taskInput.offsetWidth;
    taskInput.style.animation = '';
    showToast('Type a task first!', '⚠️');
    taskInput.focus();
    return;
  }

  const newTask = {
    id:       generateId(),
    text:     text,
    priority: selectedPriority,
    status:   'todo',
    created:  Date.now()
  };

  tasks.unshift(newTask);   // add to front of array
  saveTasks();
  renderBoard();

  taskInput.value = '';
  taskInput.focus();
  showToast('Task added!', '✅');
}

function toggleDone(id) {
  const task = tasks.find(function(t) { return t.id === id; });
  if (!task) return;

  if (task.status === 'done') {
    task.status = 'todo';
    showToast('Task reopened', '↩️');
  } else {
    task.status = 'done';
    showToast('Task complete! 🎉', '✓');
  }

  saveTasks();
  renderBoard();
}

function deleteTask(id) {
  tasks = tasks.filter(function(t) { return t.id !== id; });
  saveTasks();
  renderBoard();
  showToast('Task deleted', '🗑️');
}

function moveTask(id, newStatus) {
  const task = tasks.find(function(t) { return t.id === id; });
  if (!task || task.status === newStatus) return;
  task.status = newStatus;
  saveTasks();
  renderBoard();

  const labels = { todo: 'To Do', inprogress: 'In Progress', done: 'Done' };
  showToast('Moved to ' + labels[newStatus], '→');
}

function clearDoneTasks() {
  const count = tasks.filter(function(t) { return t.status === 'done'; }).length;
  if (count === 0) { showToast('No completed tasks to clear', 'ℹ️'); return; }
  tasks = tasks.filter(function(t) { return t.status !== 'done'; });
  saveTasks();
  renderBoard();
  showToast('Cleared ' + count + ' completed task' + (count > 1 ? 's' : ''), '🧹');
}

/* ============================================================
  SECTION 7: DELETE CONFIRM MODAL
============================================================ */

function openDeleteModal(id) {
  deleteTargetId = id;
  modalOverlay.classList.add('show');
}

function closeDeleteModal() {
  deleteTargetId = null;
  modalOverlay.classList.remove('show');
}

modalConfirm.addEventListener('click', function() {
  if (deleteTargetId) deleteTask(deleteTargetId);
  closeDeleteModal();
});

modalCancel.addEventListener('click', closeDeleteModal);

// Close modal if clicking outside the card
modalOverlay.addEventListener('click', function(e) {
  if (e.target === modalOverlay) closeDeleteModal();
});

/* ============================================================
  SECTION 8: DRAG & DROP
============================================================ */

function setupDropZone(listEl) {

  listEl.addEventListener('dragover', function(e) {
    e.preventDefault();
    listEl.classList.add('drag-over');
  });

  listEl.addEventListener('dragleave', function(e) {
    // Only remove if leaving the list itself (not its children)
    if (!listEl.contains(e.relatedTarget)) {
      listEl.classList.remove('drag-over');
    }
  });

  listEl.addEventListener('drop', function(e) {
    e.preventDefault();
    listEl.classList.remove('drag-over');

    const newStatus = listEl.dataset.status;
    if (draggingId && newStatus) {
      moveTask(draggingId, newStatus);
    }
  });
}

setupDropZone(listTodo);
setupDropZone(listInProgress);
setupDropZone(listDone);

/* ============================================================
  SECTION 9: EVENT LISTENERS
============================================================ */

// Add task
addBtn.addEventListener('click', addTask);

taskInput.addEventListener('keydown', function(e) {
  if (e.key === 'Enter') addTask();
});

// Sidebar filters
document.querySelectorAll('.filter-btn').forEach(function(btn) {
  btn.addEventListener('click', function() {
    activeFilter = btn.dataset.filter;
    document.querySelectorAll('.filter-btn').forEach(function(b) {
      b.classList.remove('active');
    });
    btn.classList.add('active');
    renderBoard();
  });
});

// Clear completed
document.getElementById('clear-done-btn').addEventListener('click', clearDoneTasks);

// Keyboard shortcut: Escape closes modal
document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') closeDeleteModal();
});

/* ============================================================
  SECTION 10: INIT
============================================================ */

function init() {
  // Show date in sidebar
  dateDisplay.textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'short', day: 'numeric'
  }).toUpperCase();

  // Seed demo tasks if none saved
  if (tasks.length === 0) {
    const now = Date.now();
    tasks = [
      { id: generateId(), text: 'Review project requirements and scope',  priority: 'high',   status: 'todo',       created: now - 3600000 },
      { id: generateId(), text: 'Set up development environment',         priority: 'high',   status: 'inprogress', created: now - 7200000 },
      { id: generateId(), text: 'Design database schema',                 priority: 'medium', status: 'inprogress', created: now - 1800000 },
      { id: generateId(), text: 'Write unit tests for auth module',       priority: 'medium', status: 'todo',       created: now - 900000  },
      { id: generateId(), text: 'Update README documentation',            priority: 'low',    status: 'done',       created: now - 86400000},
      { id: generateId(), text: 'Fix mobile navigation responsiveness',   priority: 'medium', status: 'todo',       created: now - 500000  },
    ];
    saveTasks();
  }

  renderBoard();
}

init();
