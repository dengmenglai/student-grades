import Chart from 'chart.js/auto';

// ==================== Types ====================

interface Student {
  id: string;
  name: string;
  listening: number;
  reading: number;
  writing: number;
  speaking: number;
}

interface ClassStats {
  totalStudents: number;
  avgTotal: number;
  avgListening: number;
  avgReading: number;
  avgWriting: number;
  avgSpeaking: number;
  highestTotal: { name: string; score: number };
  lowestTotal: { name: string; score: number };
  passRate: number;
  excellentRate: number;
}

// ==================== Constants ====================

const STORAGE_KEY = 'english-grades-data';
const PASS_LINE = 60;
const EXCELLENT_LINE = 90;
const MAX_SCORE = 100;

const SUBJECTS: { key: keyof Pick<Student, 'listening' | 'reading' | 'writing' | 'speaking'>; label: string }[] = [
  { key: 'listening', label: '听力' },
  { key: 'reading', label: '阅读' },
  { key: 'writing', label: '写作' },
  { key: 'speaking', label: '口语' },
];

// ==================== Data Layer ====================

function loadStudents(): Student[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStudents(students: Student[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(students));
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function getTotal(s: Student): number {
  return s.listening + s.reading + s.writing + s.speaking;
}

function clampScore(v: number): number {
  return Math.max(0, Math.min(MAX_SCORE, Math.round(v)));
}

// ==================== State ====================

let students: Student[] = loadStudents();
let editingId: string | null = null;
let sortField: keyof Student | 'total' = 'name';
let sortAsc = true;
let barChart: Chart | null = null;
let distChart: Chart | null = null;
let radarChart: Chart | null = null;

// ==================== Stats ====================

function calcStats(): ClassStats | null {
  if (students.length === 0) return null;

  const totals = students.map(getTotal);
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

  const avgTotal = sum(totals) / students.length;
  const maxIdx = totals.indexOf(Math.max(...totals));
  const minIdx = totals.indexOf(Math.min(...totals));
  const passCount = totals.filter(t => t / 4 >= PASS_LINE).length;
  const excellentCount = totals.filter(t => t / 4 >= EXCELLENT_LINE).length;

  return {
    totalStudents: students.length,
    avgTotal: Math.round(avgTotal * 10) / 10,
    avgListening: Math.round((sum(students.map(s => s.listening)) / students.length) * 10) / 10,
    avgReading: Math.round((sum(students.map(s => s.reading)) / students.length) * 10) / 10,
    avgWriting: Math.round((sum(students.map(s => s.writing)) / students.length) * 10) / 10,
    avgSpeaking: Math.round((sum(students.map(s => s.speaking)) / students.length) * 10) / 10,
    highestTotal: { name: students[maxIdx].name, score: totals[maxIdx] },
    lowestTotal: { name: students[minIdx].name, score: totals[minIdx] },
    passRate: Math.round((passCount / students.length) * 1000) / 10,
    excellentRate: Math.round((excellentCount / students.length) * 1000) / 10,
  };
}

// ==================== Sorting ====================

function getSortedStudents(): Student[] {
  const sorted = [...students];
  sorted.sort((a, b) => {
    let va: number | string;
    let vb: number | string;
    if (sortField === 'total') {
      va = getTotal(a);
      vb = getTotal(b);
    } else {
      va = a[sortField];
      vb = b[sortField];
    }
    if (typeof va === 'string' && typeof vb === 'string') {
      return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    }
    return sortAsc ? (va as number) - (vb as number) : (vb as number) - (va as number);
  });
  return sorted;
}

// ==================== Render Helpers ====================

type Attrs = Record<string, string | (() => void) | ((e: Event) => void)>;

function el(tag: string, attrs: Attrs = {}, children: (string | HTMLElement)[] = []): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') {
      e.className = v as string;
    } else if (k.startsWith('on') && typeof v === 'function') {
      e.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    } else {
      e.setAttribute(k, v as string);
    }
  }
  for (const c of children) {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else e.appendChild(c);
  }
  return e;
}

function getScoreClass(score: number): string {
  if (score >= EXCELLENT_LINE) return 'color: var(--success); font-weight: 600;';
  if (score < PASS_LINE) return 'color: var(--danger); font-weight: 600;';
  return '';
}

// ==================== Render: Header ====================

function renderHeader(): HTMLElement {
  return el('div', { className: 'flex items-center justify-between mb-6' }, [
    el('h1', { className: 'text-2xl font-bold tracking-tight' }, ['学生成绩管理']),
    el('div', { className: 'flex gap-2' }, [
      el('button', {
        className: 'px-3 py-1.5 text-sm rounded-lg border transition-colors cursor-pointer',
        style: 'border-color: var(--border); background: var(--card); color: var(--fg);',
        onClick: handleExport,
      }, ['导出数据']),
      el('button', {
        className: 'px-3 py-1.5 text-sm rounded-lg border transition-colors cursor-pointer',
        style: 'border-color: var(--border); background: var(--card); color: var(--fg);',
        onClick: handleImport,
      }, ['导入数据']),
    ]),
  ]);
}

// ==================== Render: Form ====================

function renderForm(): HTMLElement {
  const isEditing = editingId !== null;
  const current = isEditing ? students.find(s => s.id === editingId) : null;

  const card = el('div', {
    className: 'rounded-xl p-5 mb-6',
    style: 'background: var(--card); border: 1px solid var(--border);',
  });

  const title = el('h2', { className: 'text-base font-semibold mb-4' }, [
    isEditing ? '编辑学生成绩' : '添加学生成绩',
  ]);
  card.appendChild(title);

  const grid = el('div', { className: 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mb-4' });

  // Name input
  const nameWrap = el('div', {}, [
    el('label', { className: 'block text-xs mb-1', style: 'color: var(--muted);' }, ['姓名']),
    el('input', {
      type: 'text',
      id: 'input-name',
      className: 'w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors',
      style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
      placeholder: '学生姓名',
      value: current?.name ?? '',
    }),
  ]);
  grid.appendChild(nameWrap);

  // Score inputs
  for (const sub of SUBJECTS) {
    const wrap = el('div', {}, [
      el('label', { className: 'block text-xs mb-1', style: 'color: var(--muted);' }, [sub.label]),
      el('input', {
        type: 'number',
        id: `input-${sub.key}`,
        className: 'w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors',
        style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
        placeholder: '0-100',
        min: '0',
        max: '100',
        value: current ? String(current[sub.key]) : '',
      }),
    ]);
    grid.appendChild(wrap);
  }

  card.appendChild(grid);

  // Buttons
  const btnRow = el('div', { className: 'flex gap-2' });
  const submitBtn = el('button', {
    className: 'px-4 py-2 text-sm rounded-lg text-white cursor-pointer transition-opacity',
    style: 'background: var(--accent);',
    onClick: handleSubmit,
  }, [isEditing ? '保存修改' : '添加学生']);
  btnRow.appendChild(submitBtn);

  if (isEditing) {
    const cancelBtn = el('button', {
      className: 'px-4 py-2 text-sm rounded-lg cursor-pointer transition-colors',
      style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
      onClick: handleCancelEdit,
    }, ['取消']);
    btnRow.appendChild(cancelBtn);
  }

  card.appendChild(btnRow);
  return card;
}

// ==================== Render: Stats ====================

function renderStats(stats: ClassStats): HTMLElement {
  const card = el('div', {
    className: 'rounded-xl p-5 mb-6',
    style: 'background: var(--card); border: 1px solid var(--border);',
  });

  card.appendChild(el('h2', { className: 'text-base font-semibold mb-4' }, ['班级概况']));

  const grid = el('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-4' });

  const items: { label: string; value: string; sub?: string }[] = [
    { label: '人数', value: String(stats.totalStudents) },
    { label: '平均总分', value: String(stats.avgTotal), sub: `满分 400` },
    { label: '及格率', value: `${stats.passRate}%`, sub: `>= ${PASS_LINE} 分` },
    { label: '优秀率', value: `${stats.excellentRate}%`, sub: `>= ${EXCELLENT_LINE} 分` },
    { label: '最高总分', value: String(stats.highestTotal.score), sub: stats.highestTotal.name },
    { label: '最低总分', value: String(stats.lowestTotal.score), sub: stats.lowestTotal.name },
    { label: '均分-听力', value: String(stats.avgListening) },
    { label: '均分-阅读', value: String(stats.avgReading) },
  ];

  for (const item of items) {
    const cell = el('div', {
      className: 'rounded-lg p-3',
      style: 'background: var(--bg);',
    }, [
      el('div', { className: 'text-xs mb-1', style: 'color: var(--muted);' }, [item.label]),
      el('div', { className: 'text-lg font-bold' }, [item.value]),
      ...(item.sub ? [el('div', { className: 'text-xs', style: 'color: var(--muted);' }, [item.sub])] : []),
    ]);
    grid.appendChild(cell);
  }

  card.appendChild(grid);
  return card;
}

// ==================== Render: Table ====================

function renderTable(): HTMLElement {
  const card = el('div', {
    className: 'rounded-xl mb-6 overflow-hidden',
    style: 'background: var(--card); border: 1px solid var(--border);',
  });

  const header = el('div', {
    className: 'flex items-center justify-between p-5',
  }, [
    el('h2', { className: 'text-base font-semibold' }, ['成绩列表']),
    students.length > 0
      ? el('button', {
          className: 'px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors',
          style: 'background: var(--bg); border: 1px solid var(--border); color: var(--danger);',
          onClick: handleClearAll,
        }, ['清空全部'])
      : el('span'),
  ]);
  card.appendChild(header);

  if (students.length === 0) {
    const empty = el('div', {
      className: 'py-12 text-center text-sm',
      style: 'color: var(--muted);',
    }, ['暂无学生数据，请添加学生成绩']);
    card.appendChild(empty);
    return card;
  }

  // Table
  const table = el('div', { className: 'overflow-x-auto' });
  const tbl = el('table', { className: 'w-full text-sm' });

  // Thead
  const thead = el('thead', { style: 'background: var(--bg);' });
  const tr = el('tr');

  const columns: { field: string; label: string; width?: string }[] = [
    { field: 'name', label: '姓名' },
    { field: 'listening', label: '听力', width: '70px' },
    { field: 'reading', label: '阅读', width: '70px' },
    { field: 'writing', label: '写作', width: '70px' },
    { field: 'speaking', label: '口语', width: '70px' },
    { field: 'total', label: '总分', width: '80px' },
    { field: 'avg', label: '均分', width: '70px' },
    { field: 'actions', label: '操作', width: '100px' },
  ];

  for (const col of columns) {
    const th = el('th', {
      className: 'px-4 py-3 text-left text-xs font-medium cursor-pointer select-none',
      style: 'color: var(--muted);' + (col.width ? ` width: ${col.width};` : ''),
    }, [col.label]);

    if (['name', 'listening', 'reading', 'writing', 'speaking', 'total'].includes(col.field)) {
      const arrow = sortField === col.field
        ? (sortAsc ? ' ↑' : ' ↓')
        : '';
      th.textContent = col.label + arrow;
      th.addEventListener('click', () => {
        const field = col.field as keyof Student | 'total';
        if (sortField === field) {
          sortAsc = !sortAsc;
        } else {
          sortField = field;
          sortAsc = true;
        }
        render();
      });
    }

    tr.appendChild(th);
  }
  thead.appendChild(tr);
  tbl.appendChild(thead);

  // Tbody
  const tbody = el('tbody');
  const sorted = getSortedStudents();

  for (const s of sorted) {
    const row = el('tr', {
      className: 'transition-colors',
      style: 'border-top: 1px solid var(--border);',
    });

    const total = getTotal(s);
    const avg = Math.round(total / 4 * 10) / 10;

    const nameTd = el('td', { className: 'px-4 py-3 font-medium' }, [s.name]);
    row.appendChild(nameTd);

    for (const sub of SUBJECTS) {
      const td = el('td', {
        className: 'px-4 py-3',
        style: getScoreClass(s[sub.key]),
      }, [String(s[sub.key])]);
      row.appendChild(td);
    }

    const totalTd = el('td', {
      className: 'px-4 py-3 font-semibold',
      style: getScoreClass(avg),
    }, [String(total)]);
    row.appendChild(totalTd);

    const avgTd = el('td', {
      className: 'px-4 py-3',
      style: getScoreClass(avg),
    }, [String(avg)]);
    row.appendChild(avgTd);

    // Actions
    const actionsTd = el('td', { className: 'px-4 py-3' });
    const actionWrap = el('div', { className: 'flex gap-2' });

    const editBtn = el('button', {
      className: 'text-xs cursor-pointer transition-colors',
      style: 'color: var(--accent);',
      onClick: () => handleEdit(s.id),
    }, ['编辑']);
    actionWrap.appendChild(editBtn);

    const delBtn = el('button', {
      className: 'text-xs cursor-pointer transition-colors',
      style: 'color: var(--danger);',
      onClick: () => handleDelete(s.id),
    }, ['删除']);
    actionWrap.appendChild(delBtn);

    actionsTd.appendChild(actionWrap);
    row.appendChild(actionsTd);
    tbody.appendChild(row);
  }

  tbl.appendChild(tbody);
  table.appendChild(tbl);
  card.appendChild(table);
  return card;
}

// ==================== Render: Charts ====================

function renderCharts(): HTMLElement | null {
  if (students.length === 0) return null;

  const card = el('div', {
    className: 'rounded-xl p-5 mb-6',
    style: 'background: var(--card); border: 1px solid var(--border);',
  });

  card.appendChild(el('h2', { className: 'text-base font-semibold mb-4' }, ['成绩图表']));

  // Chart tabs
  const tabRow = el('div', { className: 'flex gap-2 mb-4' });
  const tabs = [
    { id: 'bar', label: '各科成绩对比' },
    { id: 'dist', label: '分数段分布' },
    { id: 'radar', label: '能力雷达图' },
  ];
  let activeTab = 'bar';

  const chartContainer = el('div', {
    className: 'relative',
    style: 'height: 360px;',
  });

  const canvas = el('canvas', { id: 'grade-chart' }) as HTMLCanvasElement;
  chartContainer.appendChild(canvas);

  function drawChart(tabId: string): void {
    if (barChart) { barChart.destroy(); barChart = null; }
    if (distChart) { distChart.destroy(); distChart = null; }
    if (radarChart) { radarChart.destroy(); radarChart = null; }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const gridColor = isDark ? 'rgba(148,163,184,0.15)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#94a3b8' : '#64748b';

    if (tabId === 'bar') {
      barChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: students.map(s => s.name),
          datasets: SUBJECTS.map((sub, i) => ({
            label: sub.label,
            data: students.map(s => s[sub.key]),
            backgroundColor: [
              'rgba(59,130,246,0.7)',
              'rgba(34,197,94,0.7)',
              'rgba(245,158,11,0.7)',
              'rgba(168,85,247,0.7)',
            ][i],
            borderRadius: 4,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: textColor, usePointStyle: true, padding: 16 } } },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor }, grid: { color: gridColor }, max: 100, beginAtZero: true },
          },
        },
      });
    } else if (tabId === 'dist') {
      const ranges = ['0-59', '60-69', '70-79', '80-89', '90-100'];
      const rangeCounts = ranges.map(() => 0);
      for (const s of students) {
        const avg = getTotal(s) / 4;
        if (avg < 60) rangeCounts[0]++;
        else if (avg < 70) rangeCounts[1]++;
        else if (avg < 80) rangeCounts[2]++;
        else if (avg < 90) rangeCounts[3]++;
        else rangeCounts[4]++;
      }
      distChart = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ranges,
          datasets: [{
            label: '人数',
            data: rangeCounts,
            backgroundColor: [
              'rgba(239,68,68,0.7)',
              'rgba(245,158,11,0.7)',
              'rgba(59,130,246,0.7)',
              'rgba(34,197,94,0.7)',
              'rgba(168,85,247,0.7)',
            ],
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor, stepSize: 1 }, grid: { color: gridColor }, beginAtZero: true },
          },
        },
      });
    } else if (tabId === 'radar') {
      const stats = calcStats();
      if (!stats) return;
      radarChart = new Chart(ctx, {
        type: 'radar',
        data: {
          labels: SUBJECTS.map(s => s.label),
          datasets: [{
            label: '班级均分',
            data: [stats.avgListening, stats.avgReading, stats.avgWriting, stats.avgSpeaking],
            backgroundColor: 'rgba(59,130,246,0.15)',
            borderColor: 'rgba(59,130,246,0.8)',
            pointBackgroundColor: 'rgba(59,130,246,1)',
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { labels: { color: textColor } } },
          scales: {
            r: {
              min: 0,
              max: 100,
              ticks: { color: textColor, backdropColor: 'transparent', stepSize: 20 },
              grid: { color: gridColor },
              pointLabels: { color: textColor, font: { size: 13 } },
            },
          },
        },
      });
    }
  }

  for (const tab of tabs) {
    const btn = el('button', {
      className: 'px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors',
      id: `tab-${tab.id}`,
    }, [tab.label]);
    updateTabStyle(btn, tab.id === activeTab);
    btn.addEventListener('click', () => {
      activeTab = tab.id;
      for (const t of tabs) {
        const b = document.getElementById(`tab-${t.id}`);
        if (b) updateTabStyle(b as HTMLElement, t.id === activeTab);
      }
      drawChart(tab.id);
    });
    tabRow.appendChild(btn);
  }

  card.appendChild(tabRow);
  card.appendChild(chartContainer);

  // Delay chart drawing to ensure canvas is mounted
  setTimeout(() => drawChart(activeTab), 50);

  return card;
}

function updateTabStyle(btn: HTMLElement, isActive: boolean): void {
  if (isActive) {
    btn.style.background = 'var(--accent)';
    btn.style.color = '#fff';
    btn.style.border = 'none';
  } else {
    btn.style.background = 'var(--bg)';
    btn.style.color = 'var(--fg)';
    btn.style.border = '1px solid var(--border)';
  }
}

// ==================== Event Handlers ====================

function handleSubmit(): void {
  const nameInput = document.getElementById('input-name') as HTMLInputElement | null;
  const name = nameInput?.value.trim() ?? '';
  if (!name) {
    nameInput?.focus();
    return;
  }

  const scores: Record<string, number> = {};
  for (const sub of SUBJECTS) {
    const input = document.getElementById(`input-${sub.key}`) as HTMLInputElement | null;
    const val = input?.value.trim() ?? '';
    if (val === '') {
      input?.focus();
      return;
    }
    const num = Number(val);
    if (isNaN(num) || num < 0 || num > 100) {
      input?.focus();
      return;
    }
    scores[sub.key] = clampScore(num);
  }

  if (editingId) {
    const idx = students.findIndex(s => s.id === editingId);
    if (idx !== -1) {
      students[idx] = {
        id: editingId,
        name,
        listening: scores['listening'],
        reading: scores['reading'],
        writing: scores['writing'],
        speaking: scores['speaking'],
      };
    }
    editingId = null;
  } else {
    students.push({
      id: generateId(),
      name,
      listening: scores['listening'],
      reading: scores['reading'],
      writing: scores['writing'],
      speaking: scores['speaking'],
    });
  }

  saveStudents(students);
  render();
}

function handleEdit(id: string): void {
  editingId = id;
  render();
  // Focus name input
  setTimeout(() => {
    const nameInput = document.getElementById('input-name') as HTMLInputElement | null;
    nameInput?.focus();
  }, 50);
}

function handleCancelEdit(): void {
  editingId = null;
  render();
}

function handleDelete(id: string): void {
  students = students.filter(s => s.id !== id);
  saveStudents(students);
  if (editingId === id) editingId = null;
  render();
}

function handleClearAll(): void {
  if (students.length === 0) return;
  students = [];
  saveStudents(students);
  editingId = null;
  render();
}

function handleExport(): void {
  const data = JSON.stringify(students, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grades-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function handleImport(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      try {
        const imported = JSON.parse(reader.result as string) as Student[];
        if (!Array.isArray(imported)) return;
        // Validate structure
        const valid = imported.every(
          s => s.id && s.name && typeof s.listening === 'number' && typeof s.reading === 'number' && typeof s.writing === 'number' && typeof s.speaking === 'number'
        );
        if (!valid) return;
        students = imported.map(s => ({
          id: s.id || generateId(),
          name: s.name,
          listening: clampScore(s.listening),
          reading: clampScore(s.reading),
          writing: clampScore(s.writing),
          speaking: clampScore(s.speaking),
        }));
        saveStudents(students);
        editingId = null;
        render();
      } catch {
        // Invalid JSON, ignore
      }
    });
    reader.readAsText(file);
  });
  input.click();
}

// ==================== Main Render ====================

function render(): void {
  const app = document.getElementById('app');
  if (!app) return;

  app.innerHTML = '';
  app.appendChild(renderHeader());
  app.appendChild(renderForm());

  const stats = calcStats();
  if (stats) {
    app.appendChild(renderStats(stats));
  }

  app.appendChild(renderTable());

  const charts = renderCharts();
  if (charts) {
    app.appendChild(charts);
  }
}

// ==================== Init ====================

export function initApp(): void {
  render();
}
