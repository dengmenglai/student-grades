import Chart from 'chart.js/auto';

// ==================== Types ====================

interface Student {
  id: string;
  name: string;
  chinese: number;
  math: number;
  english: number;
  physics: number;
  chemistry: number;
  biology: number;
}

interface ClassStats {
  totalStudents: number;
  avgTotal: number;
  maxTotal: { name: string; score: number };
  minTotal: { name: string; score: number };
  passRate: number;
  excellentRate: number;
  subjectAvgs: Record<string, number>;
}

// ==================== Constants ====================

const STORAGE_KEY = 'class-grades-v2';
const PASS_LINE = 60;
const EXCELLENT_LINE = 85;
const TOTAL_PASS_LINE = 360; // 6科*60

const SUBJECTS: { key: keyof Omit<Student, 'id' | 'name'>; label: string; full: number }[] = [
  { key: 'chinese', label: '语文', full: 150 },
  { key: 'math', label: '数学', full: 150 },
  { key: 'english', label: '英语', full: 150 },
  { key: 'physics', label: '物理', full: 100 },
  { key: 'chemistry', label: '化学', full: 100 },
  { key: 'biology', label: '生物', full: 100 },
];

const TOTAL_FULL = SUBJECTS.reduce((s, sub) => s + sub.full, 0); // 750

// ==================== Data Layer ====================

function loadStudents(): Student[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function insertTestData(): void {
  if (localStorage.getItem(STORAGE_KEY)) return; // 已有数据则不覆盖
  students = [
    { id: genId(), name: '张明远', chinese: 132, math: 145, english: 138, physics: 92, chemistry: 88, biology: 85 },
    { id: genId(), name: '李思涵', chinese: 141, math: 128, english: 143, physics: 78, chemistry: 82, biology: 90 },
    { id: genId(), name: '王子轩', chinese: 118, math: 142, english: 105, physics: 95, chemistry: 91, biology: 79 },
    { id: genId(), name: '赵雨萱', chinese: 138, math: 110, english: 135, physics: 72, chemistry: 68, biology: 75 },
    { id: genId(), name: '刘浩然', chinese: 125, math: 138, english: 122, physics: 88, chemistry: 85, biology: 82 },
    { id: genId(), name: '陈思琪', chinese: 144, math: 95, english: 140, physics: 65, chemistry: 70, biology: 78 },
    { id: genId(), name: '杨子墨', chinese: 108, math: 148, english: 98, physics: 96, chemistry: 93, biology: 88 },
    { id: genId(), name: '吴欣怡', chinese: 135, math: 118, english: 130, physics: 80, chemistry: 76, biology: 72 },
    { id: genId(), name: '周子涵', chinese: 120, math: 130, english: 115, physics: 85, chemistry: 80, biology: 70 },
    { id: genId(), name: '孙梓萱', chinese: 140, math: 105, english: 142, physics: 58, chemistry: 62, biology: 68 },
  ];
  saveStudents(students);
}

function saveStudents(data: Student[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function getTotal(s: Student): number {
  return SUBJECTS.reduce((sum, sub) => sum + s[sub.key], 0);
}

function clampScore(v: number, max: number): number {
  return Math.max(0, Math.min(max, Math.round(v)));
}

// ==================== State ====================

let students: Student[] = loadStudents();
let editingId: string | null = null;
let sortField: string = 'total';
let sortAsc = false; // default descending for scores

// Chart instances
let chartA: Chart | null = null;
let chartB: Chart | null = null;

// ==================== Stats ====================

function calcStats(): ClassStats | null {
  if (students.length === 0) return null;
  const totals = students.map(getTotal);
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const avgTotal = sum(totals) / students.length;

  const maxIdx = totals.indexOf(Math.max(...totals));
  const minIdx = totals.indexOf(Math.min(...totals));

  const passCount = totals.filter(t => t >= TOTAL_PASS_LINE).length;
  const excellentCount = totals.filter(t => t / TOTAL_FULL * 100 >= EXCELLENT_LINE).length;

  const subjectAvgs: Record<string, number> = {};
  for (const sub of SUBJECTS) {
    subjectAvgs[sub.key] = Math.round((sum(students.map(s => s[sub.key])) / students.length) * 10) / 10;
  }

  return {
    totalStudents: students.length,
    avgTotal: Math.round(avgTotal * 10) / 10,
    maxTotal: { name: students[maxIdx].name, score: totals[maxIdx] },
    minTotal: { name: students[minIdx].name, score: totals[minIdx] },
    passRate: Math.round((passCount / students.length) * 1000) / 10,
    excellentRate: Math.round((excellentCount / students.length) * 1000) / 10,
    subjectAvgs,
  };
}

// ==================== Sorting & Ranking ====================

function getRankedStudents(): (Student & { total: number; rank: number })[] {
  const withTotal = students.map(s => ({ ...s, total: getTotal(s), rank: 0 }));
  withTotal.sort((a, b) => b.total - a.total);
  let rank = 1;
  for (let i = 0; i < withTotal.length; i++) {
    if (i > 0 && withTotal[i].total < withTotal[i - 1].total) {
      rank = i + 1;
    }
    withTotal[i].rank = rank;
  }
  // Apply user sort
  withTotal.sort((a, b) => {
    let va: number | string = a.total;
    let vb: number | string = b.total;
    if (sortField === 'name') { va = a.name; vb = b.name; }
    else if (sortField !== 'total' && sortField in a) { va = a[sortField as keyof Student] as number; vb = b[sortField as keyof Student] as number; }
    if (typeof va === 'string' && typeof vb === 'string') return sortAsc ? va.localeCompare(vb) : vb.localeCompare(va);
    return sortAsc ? (va as number) - (vb as number) : (vb as number) - (va as number);
  });
  return withTotal;
}

// ==================== Render Helpers ====================

type AttrVal = string | ((e: Event) => void);

function h(tag: string, attrs: Record<string, AttrVal> = {}, children: (string | HTMLElement)[] = []): HTMLElement {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') e.className = v as string;
    else if (k === 'style') e.setAttribute('style', v as string);
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2).toLowerCase(), v);
    else e.setAttribute(k, v as string);
  }
  for (const c of children) {
    if (typeof c === 'string') e.appendChild(document.createTextNode(c));
    else e.appendChild(c);
  }
  return e;
}

function scoreStyle(score: number, full: number): string {
  const pct = score / full * 100;
  if (pct >= EXCELLENT_LINE) return 'color: var(--success); font-weight: 600;';
  if (pct < PASS_LINE) return 'color: var(--danger); font-weight: 600;';
  return '';
}

// ==================== Render: Header ====================

function renderHeader(): HTMLElement {
  return h('div', { className: 'flex items-center justify-between mb-5' }, [
    h('h1', { className: 'text-xl font-bold tracking-tight' }, ['班级成绩管理']),
    h('div', { className: 'flex gap-2' }, [
      h('button', {
        className: 'px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors',
        style: 'border: 1px solid var(--border); background: var(--card); color: var(--fg);',
        onClick: handleExport,
      }, ['导出']),
      h('button', {
        className: 'px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors',
        style: 'border: 1px solid var(--border); background: var(--card); color: var(--fg);',
        onClick: handleImport,
      }, ['导入']),
    ]),
  ]);
}

// ==================== Render: Form ====================

function renderForm(): HTMLElement {
  const isEdit = editingId !== null;
  const cur = isEdit ? students.find(s => s.id === editingId) : null;

  const card = h('div', { className: 'rounded-xl p-4 mb-5', style: 'background: var(--card); border: 1px solid var(--border);' });
  card.appendChild(h('h2', { className: 'text-sm font-semibold mb-3' }, [isEdit ? '编辑成绩' : '录入成绩']));

  const grid = h('div', { className: 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3 mb-3' });

  // Name
  grid.appendChild(
    h('div', {}, [
      h('label', { className: 'block text-xs mb-1', style: 'color: var(--muted);' }, ['姓名']),
      h('input', {
        type: 'text', id: 'inp-name',
        className: 'w-full px-2.5 py-1.5 rounded-lg text-sm outline-none',
        style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
        placeholder: '学生姓名',
        value: cur?.name ?? '',
      }),
    ])
  );

  // Subjects
  for (const sub of SUBJECTS) {
    grid.appendChild(
      h('div', {}, [
        h('label', { className: 'block text-xs mb-1', style: 'color: var(--muted);' }, [`${sub.label}(${sub.full})`]),
        h('input', {
          type: 'number', id: `inp-${sub.key}`,
          className: 'w-full px-2.5 py-1.5 rounded-lg text-sm outline-none',
          style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
          placeholder: `0-${sub.full}`, min: '0', max: String(sub.full),
          value: cur ? String(cur[sub.key]) : '',
        }),
      ])
    );
  }

  card.appendChild(grid);

  const btnRow = h('div', { className: 'flex gap-2' });
  btnRow.appendChild(
    h('button', {
      className: 'px-4 py-1.5 text-sm rounded-lg text-white cursor-pointer',
      style: 'background: var(--accent);',
      onClick: handleSubmit,
    }, [isEdit ? '保存' : '录入'])
  );
  if (isEdit) {
    btnRow.appendChild(
      h('button', {
        className: 'px-4 py-1.5 text-sm rounded-lg cursor-pointer',
        style: 'background: var(--bg); border: 1px solid var(--border); color: var(--fg);',
        onClick: handleCancelEdit,
      }, ['取消'])
    );
  }
  card.appendChild(btnRow);
  return card;
}

// ==================== Render: Stats ====================

function renderStats(stats: ClassStats): HTMLElement {
  const card = h('div', { className: 'rounded-xl p-4 mb-5', style: 'background: var(--card); border: 1px solid var(--border);' });
  card.appendChild(h('h2', { className: 'text-sm font-semibold mb-3' }, ['班级概况']));

  const grid = h('div', { className: 'grid grid-cols-2 sm:grid-cols-4 gap-3' });

  const items: { label: string; value: string; sub?: string }[] = [
    { label: '总人数', value: String(stats.totalStudents) },
    { label: '平均总分', value: String(stats.avgTotal), sub: `满分 ${TOTAL_FULL}` },
    { label: '及格率', value: `${stats.passRate}%`, sub: `总分 >= ${TOTAL_PASS_LINE}` },
    { label: '优秀率', value: `${stats.excellentRate}%`, sub: `总分率 >= ${EXCELLENT_LINE}%` },
    { label: '最高分', value: String(stats.maxTotal.score), sub: stats.maxTotal.name },
    { label: '最低分', value: String(stats.minTotal.score), sub: stats.minTotal.name },
  ];

  for (const item of items) {
    grid.appendChild(
      h('div', { className: 'rounded-lg p-3', style: 'background: var(--bg);' }, [
        h('div', { className: 'text-xs mb-0.5', style: 'color: var(--muted);' }, [item.label]),
        h('div', { className: 'text-lg font-bold' }, [item.value]),
        ...(item.sub ? [h('div', { className: 'text-xs', style: 'color: var(--muted);' }, [item.sub])] : []),
      ])
    );
  }

  card.appendChild(grid);
  return card;
}

// ==================== Render: Table ====================

function renderTable(): HTMLElement {
  const card = h('div', { className: 'rounded-xl mb-5 overflow-hidden', style: 'background: var(--card); border: 1px solid var(--border);' });

  const header = h('div', { className: 'flex items-center justify-between p-4' }, [
    h('h2', { className: 'text-sm font-semibold' }, ['成绩总表']),
    students.length > 0
      ? h('button', {
          className: 'px-2.5 py-1 text-xs rounded-lg cursor-pointer',
          style: 'background: var(--bg); border: 1px solid var(--border); color: var(--danger);',
          onClick: handleClearAll,
        }, ['清空'])
      : h('span'),
  ]);
  card.appendChild(header);

  if (students.length === 0) {
    card.appendChild(h('div', { className: 'py-10 text-center text-sm', style: 'color: var(--muted);' }, ['暂无数据，请录入学生成绩']));
    return card;
  }

  const ranked = getRankedStudents();

  const wrap = h('div', { className: 'overflow-x-auto' });
  const tbl = h('table', { className: 'w-full text-sm' });
  const thead = h('thead', { style: 'background: var(--bg);' });
  const tr = h('tr');

  const cols: { field: string; label: string }[] = [
    { field: 'rank', label: '名次' },
    { field: 'name', label: '姓名' },
    ...SUBJECTS.map(sub => ({ field: sub.key, label: sub.label })),
    { field: 'total', label: '总分' },
    { field: 'totalRate', label: '总分率' },
    { field: 'weak', label: '偏科' },
    { field: 'actions', label: '操作' },
  ];

  for (const col of cols) {
    const sortable = ['name', ...SUBJECTS.map(s => s.key), 'total'].includes(col.field);
    const arrow = sortable && sortField === col.field ? (sortAsc ? ' ↑' : ' ↓') : '';
    const th = h('th', {
      className: `px-3 py-2.5 text-left text-xs font-medium select-none ${sortable ? 'cursor-pointer' : ''}`,
      style: 'color: var(--muted); white-space: nowrap;',
    }, [col.label + arrow]);
    if (sortable) {
      th.addEventListener('click', () => {
        if (sortField === col.field) sortAsc = !sortAsc;
        else { sortField = col.field; sortAsc = col.field === 'name'; }
        render();
      });
    }
    tr.appendChild(th);
  }
  thead.appendChild(tr);
  tbl.appendChild(thead);

  const tbody = h('tbody');
  for (const s of ranked) {
    const row = h('tr', { style: 'border-top: 1px solid var(--border);' });

    // Rank
    const rankStyle = s.rank <= 3 ? 'color: var(--accent); font-weight: 700;' : '';
    row.appendChild(h('td', { className: 'px-3 py-2.5', style: rankStyle }, [String(s.rank)]));

    // Name
    row.appendChild(h('td', { className: 'px-3 py-2.5 font-medium' }, [s.name]));

    // Subjects
    for (const sub of SUBJECTS) {
      row.appendChild(h('td', { className: 'px-3 py-2.5', style: scoreStyle(s[sub.key], sub.full) }, [String(s[sub.key])]));
    }

    // Total
    row.appendChild(h('td', { className: 'px-3 py-2.5 font-semibold', style: scoreStyle(s.total, TOTAL_FULL) }, [String(s.total)]));

    // Total rate
    const totalRate = Math.round(s.total / TOTAL_FULL * 1000) / 10;
    row.appendChild(h('td', { className: 'px-3 py-2.5', style: scoreStyle(totalRate, 100) }, [`${totalRate}%`]));

    // Weak subject detection (score rate < 60%)
    const weakSubs = SUBJECTS.filter(sub => s[sub.key] / sub.full * 100 < PASS_LINE).map(sub => sub.label);
    row.appendChild(
      h('td', { className: 'px-3 py-2.5 text-xs', style: weakSubs.length ? 'color: var(--danger);' : 'color: var(--muted);' },
        [weakSubs.length ? weakSubs.join('、') : '—'])
    );

    // Actions
    const actTd = h('td', { className: 'px-3 py-2.5' });
    const actWrap = h('div', { className: 'flex gap-2' });
    actWrap.appendChild(h('button', { className: 'text-xs cursor-pointer', style: 'color: var(--accent);', onClick: () => handleEdit(s.id) }, ['编辑']));
    actWrap.appendChild(h('button', { className: 'text-xs cursor-pointer', style: 'color: var(--danger);', onClick: () => handleDelete(s.id) }, ['删除']));
    actTd.appendChild(actWrap);
    row.appendChild(actTd);

    tbody.appendChild(row);
  }
  tbl.appendChild(tbody);
  wrap.appendChild(tbl);
  card.appendChild(wrap);
  return card;
}

// ==================== Render: Charts ====================

function renderCharts(): HTMLElement | null {
  if (students.length === 0) return null;

  const card = h('div', { className: 'rounded-xl p-4 mb-5', style: 'background: var(--card); border: 1px solid var(--border);' });
  card.appendChild(h('h2', { className: 'text-sm font-semibold mb-3' }, ['成绩图表']));

  // Tab buttons
  const tabRow = h('div', { className: 'flex gap-2 mb-4 flex-wrap' });
  const tabs = [
    { id: 'compare', label: '各科均分' },
    { id: 'rank', label: '总分排名' },
    { id: 'dist', label: '分数段分布' },
    { id: 'radar', label: '能力雷达' },
  ];
  let activeTab = 'compare';

  const chartWrap = h('div', { style: 'position: relative; height: 340px;' });
  const canvas = h('canvas', { id: 'main-chart' }) as HTMLCanvasElement;
  chartWrap.appendChild(canvas);

  function setTabStyle(btn: HTMLElement, active: boolean): void {
    btn.style.background = active ? 'var(--accent)' : 'var(--bg)';
    btn.style.color = active ? '#fff' : 'var(--fg)';
    btn.style.border = active ? 'none' : '1px solid var(--border)';
  }

  function drawChart(tabId: string): void {
    destroyCharts();

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const gridColor = isDark ? 'rgba(148,163,184,0.15)' : 'rgba(0,0,0,0.06)';
    const textColor = isDark ? '#94a3b8' : '#64748b';

    const stats = calcStats();
    if (!stats) return;

    if (tabId === 'compare') {
      chartA = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: SUBJECTS.map(s => s.label),
          datasets: [{
            label: '班级均分',
            data: SUBJECTS.map(sub => stats.subjectAvgs[sub.key]),
            backgroundColor: SUBJECTS.map((_, i) => [
              'rgba(59,130,246,0.7)', 'rgba(34,197,94,0.7)', 'rgba(245,158,11,0.7)',
              'rgba(168,85,247,0.7)', 'rgba(236,72,153,0.7)', 'rgba(20,184,166,0.7)',
            ][i]),
            borderRadius: 4,
          }, {
            label: '满分',
            data: SUBJECTS.map(s => s.full),
            backgroundColor: 'rgba(148,163,184,0.15)',
            borderRadius: 4,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: textColor, usePointStyle: true, padding: 12 } } },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor }, grid: { color: gridColor }, beginAtZero: true },
          },
        },
      });
    } else if (tabId === 'rank') {
      const ranked = [...students].map(s => ({ name: s.name, total: getTotal(s) })).sort((a, b) => b.total - a.total);
      chartA = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ranked.map(r => r.name),
          datasets: [{
            label: '总分',
            data: ranked.map(r => r.total),
            backgroundColor: ranked.map((_, i) => {
              if (i === 0) return 'rgba(245,158,11,0.8)'; // gold
              if (i === 1) return 'rgba(148,163,184,0.7)'; // silver
              if (i === 2) return 'rgba(180,130,80,0.6)'; // bronze
              return 'rgba(59,130,246,0.5)';
            }),
            borderRadius: 4,
          }],
        },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor }, grid: { color: gridColor }, beginAtZero: true, max: TOTAL_FULL },
            y: { ticks: { color: textColor }, grid: { display: false } },
          },
        },
      });
    } else if (tabId === 'dist') {
      const ranges = ['< 360', '360-449', '450-539', '540-629', '630-710', '710+'];
      const counts = ranges.map(() => 0);
      for (const s of students) {
        const t = getTotal(s);
        if (t < 360) counts[0]++;
        else if (t < 450) counts[1]++;
        else if (t < 540) counts[2]++;
        else if (t < 630) counts[3]++;
        else if (t < 710) counts[4]++;
        else counts[5]++;
      }
      chartA = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ranges,
          datasets: [{
            label: '人数',
            data: counts,
            backgroundColor: [
              'rgba(239,68,68,0.7)', 'rgba(245,158,11,0.7)', 'rgba(234,179,8,0.7)',
              'rgba(59,130,246,0.7)', 'rgba(34,197,94,0.7)', 'rgba(168,85,247,0.7)',
            ],
            borderRadius: 6,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: textColor }, grid: { display: false } },
            y: { ticks: { color: textColor, stepSize: 1 }, grid: { color: gridColor }, beginAtZero: true },
          },
        },
      });
    } else if (tabId === 'radar') {
      chartA = new Chart(ctx, {
        type: 'radar',
        data: {
          labels: SUBJECTS.map(s => s.label),
          datasets: [{
            label: '班级得分率(%)',
            data: SUBJECTS.map(sub => Math.round(stats.subjectAvgs[sub.key] / (SUBJECTS.find(s => s.key === sub.key)?.full ?? 1) * 1000) / 10),
            backgroundColor: 'rgba(59,130,246,0.15)',
            borderColor: 'rgba(59,130,246,0.8)',
            pointBackgroundColor: 'rgba(59,130,246,1)',
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { labels: { color: textColor } } },
          scales: {
            r: {
              min: 0, max: 100,
              ticks: { color: textColor, backdropColor: 'transparent', stepSize: 20 },
              grid: { color: gridColor },
              pointLabels: { color: textColor, font: { size: 12 } },
            },
          },
        },
      });
    }
  }

  for (const tab of tabs) {
    const btn = h('button', {
      className: 'px-3 py-1.5 text-xs rounded-lg cursor-pointer transition-colors',
      id: `tab-${tab.id}`,
      onClick: () => {
        activeTab = tab.id;
        for (const t of tabs) {
          const b = document.getElementById(`tab-${t.id}`);
          if (b) setTabStyle(b, t.id === activeTab);
        }
        drawChart(tab.id);
      },
    }, [tab.label]);
    setTabStyle(btn, tab.id === activeTab);
    tabRow.appendChild(btn);
  }

  card.appendChild(tabRow);
  card.appendChild(chartWrap);
  setTimeout(() => drawChart(activeTab), 50);

  return card;
}

function destroyCharts(): void {
  if (chartA) { chartA.destroy(); chartA = null; }
  if (chartB) { chartB.destroy(); chartB = null; }
}

// ==================== Event Handlers ====================

function handleSubmit(): void {
  const nameInput = document.getElementById('inp-name') as HTMLInputElement | null;
  const name = nameInput?.value.trim() ?? '';
  if (!name) { nameInput?.focus(); return; }

  const scores: Record<string, number> = {};
  for (const sub of SUBJECTS) {
    const input = document.getElementById(`inp-${sub.key}`) as HTMLInputElement | null;
    const val = input?.value.trim() ?? '';
    if (val === '') { input?.focus(); return; }
    const num = Number(val);
    if (isNaN(num) || num < 0 || num > sub.full) { input?.focus(); return; }
    scores[sub.key] = clampScore(num, sub.full);
  }

  if (editingId) {
    const idx = students.findIndex(s => s.id === editingId);
    if (idx !== -1) {
      students[idx] = { id: editingId, name, ...scores } as Student;
    }
    editingId = null;
  } else {
    students.push({ id: genId(), name, ...scores } as Student);
  }

  saveStudents(students);
  render();
}

function handleEdit(id: string): void {
  editingId = id;
  render();
  setTimeout(() => { (document.getElementById('inp-name') as HTMLInputElement | null)?.focus(); }, 50);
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
  const blob = new Blob([JSON.stringify(students, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `班级成绩-${new Date().toISOString().slice(0, 10)}.json`;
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
        const parsed = JSON.parse(reader.result as string) as Student[];
        if (!Array.isArray(parsed)) return;
        const valid = parsed.every(s =>
          s.id && s.name
          && typeof s.chinese === 'number' && typeof s.math === 'number'
          && typeof s.english === 'number' && typeof s.physics === 'number'
          && typeof s.chemistry === 'number' && typeof s.biology === 'number'
        );
        if (!valid) return;
        students = parsed.map(s => ({
          id: s.id || genId(),
          name: s.name,
          chinese: clampScore(s.chinese, 150),
          math: clampScore(s.math, 150),
          english: clampScore(s.english, 150),
          physics: clampScore(s.physics, 100),
          chemistry: clampScore(s.chemistry, 100),
          biology: clampScore(s.biology, 100),
        }));
        saveStudents(students);
        editingId = null;
        render();
      } catch { /* invalid JSON, ignore */ }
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
  destroyCharts();

  app.appendChild(renderHeader());
  app.appendChild(renderForm());

  const stats = calcStats();
  if (stats) app.appendChild(renderStats(stats));

  app.appendChild(renderTable());

  const charts = renderCharts();
  if (charts) app.appendChild(charts);
}

// ==================== Init ====================

export function initApp(): void {
  insertTestData();
  render();
}
