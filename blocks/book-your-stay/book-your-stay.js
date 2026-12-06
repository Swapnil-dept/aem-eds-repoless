import { createOptimizedPicture } from '../../scripts/aem.js';
import { moveInstrumentation } from '../../scripts/scripts.js';

const MAX_ROOMS = 4;
const MAX_PER_ROOM = 4;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const ICONS = {
  tower: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V5l7-2 7 2v16M9 8h2M13 8h2M9 12h2M13 12h2M9 16h2M13 16h2"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  guests: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

/**
 * Tiny element helper, takes one spec object:
 * { tag, children, text, html (static icons only), on<Event>, any other attribute }
 */
function h(spec) {
  const {
    tag,
    children = [],
    text,
    html,
    ...attrs
  } = spec;
  const el = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === undefined || v === null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  });
  if (text !== undefined) el.textContent = text;
  if (html !== undefined) el.innerHTML = html;
  children.flat().forEach((c) => {
    if (c === null || c === undefined || c === false) return;
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  });
  return el;
}

const sameDay = (a, b) => !!a && !!b && a.toDateString() === b.toDateString();
const dayLabel = (d) => `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;

function dateLabel(range, today) {
  const part = (d) => (sameDay(d, today) ? 'Today' : dayLabel(d));
  if (!range.start) return 'Select dates';
  if (!range.end) return part(range.start);
  return `${part(range.start)} - ${dayLabel(range.end)}`;
}

/** refocus an element that was re-rendered with the same data-key */
function refocus(root, key) {
  if (!key) return;
  const el = root.querySelector(`[data-key="${key}"]`);
  if (el && !el.disabled) el.focus();
}

export default function decorate(block) {
  const [titleRow, ctaRow, ...towerRows] = [...block.children];
  const titleCell = titleRow?.firstElementChild;
  const ctaCell = ctaRow?.firstElementChild;
  const ctaAnchor = ctaCell?.querySelector('a');

  const title = titleCell?.textContent.trim() || 'Book Your Stay in Las Vegas';
  const ctaLabel = ctaAnchor?.textContent.trim() || ctaCell?.textContent.trim() || 'View Rates';
  const ctaHref = ctaAnchor?.getAttribute('href') || '#';

  // optional cells may be empty: fall back to placeholders
  const towers = towerRows.map((row, i) => {
    const [imgCell, nameCell, descCell] = [...row.children];
    return {
      row,
      img: imgCell?.querySelector('img') || null,
      name: nameCell?.textContent.trim() || `Tower ${i + 1}`,
      desc: descCell?.textContent.trim() || '',
      checked: i < 2,
    };
  });
  if (towers.length && !towers.some((t) => t.checked)) towers[0].checked = true;

  const uid = Math.random().toString(36).slice(2, 7);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);

  const s = {
    open: null,
    range: {
      start: today,
      end: tomorrow,
    },
    view: {
      year: today.getFullYear(),
      month: today.getMonth(),
    },
    rooms: [{ adults: 2, children: 0 }],
  };

  // ---------- summary values ----------
  const values = {};
  const updateSummary = () => {
    const picked = towers.filter((t) => t.checked).map((t) => t.name).join(', ');
    values.tower.textContent = picked || 'Select a tower';
    values.dates.textContent = dateLabel(s.range, today);
    const guests = s.rooms.reduce((n, r) => n + r.adults + r.children, 0);
    const roomWord = s.rooms.length > 1 ? 'rooms' : 'room';
    const guestWord = guests === 1 ? 'guest' : 'guests';
    values.rooms.textContent = `${s.rooms.length} ${roomWord}, ${guests} ${guestWord}`;
  };

  // ---------- towers ----------
  const towerList = h({ tag: 'ul', class: 'byc-towers' });

  const renderTowers = (key) => {
    const checkedCount = towers.filter((x) => x.checked).length;
    const items = towers.map((t, i) => {
      const input = h({
        tag: 'input',
        type: 'checkbox',
        class: 'byc-check',
        'data-key': `t-${i}`,
        checked: t.checked,
        disabled: t.checked && checkedCount === 1,
        onchange: (e) => {
          t.checked = e.target.checked;
          updateSummary();
          renderTowers(`t-${i}`);
        },
      });
      const picture = t.img ? createOptimizedPicture(t.img.src, t.img.alt, false, [{ width: '120' }]) : null;
      if (picture) moveInstrumentation(t.img, picture.querySelector('img'));
      const media = picture
        ? h({ tag: 'span', class: 'byc-tower-img', children: [picture] })
        : h({ tag: 'span', class: 'byc-tower-img is-empty', 'aria-hidden': 'true' });
      const info = h({
        tag: 'span',
        class: 'byc-info',
        'aria-hidden': 'true',
        text: 'i',
      });
      const name = h({ tag: 'span', class: 'byc-tower-name', children: [t.name, info] });
      const desc = t.desc ? h({ tag: 'span', class: 'byc-tower-desc', text: t.desc }) : null;
      const body = h({ tag: 'span', class: 'byc-tower-body', children: [name, desc] });
      const label = h({
        tag: 'label',
        class: 'byc-tower',
        children: [media, body, input],
      });
      const li = h({ tag: 'li', children: [label] });
      moveInstrumentation(t.row, li);
      return li;
    });
    towerList.replaceChildren(...items);
    refocus(towerList, key);
  };

  // ---------- dates ----------
  const datesPanel = h({ tag: 'div', class: 'byc-dates' });

  const renderDates = (key) => {
    const { range, view } = s;
    const first = new Date(view.year, view.month, 1);
    const daysInMonth = new Date(view.year, view.month + 1, 0).getDate();
    const isCurrentMonth = view.year === today.getFullYear() && view.month === today.getMonth();

    const shift = (delta) => {
      const d = new Date(view.year, view.month + delta, 1);
      view.year = d.getFullYear();
      view.month = d.getMonth();
      renderDates(delta > 0 ? 'next' : 'prev');
    };

    const pick = (date) => {
      if (!range.start || range.end || date < range.start) {
        range.start = date;
        range.end = null;
      } else if (sameDay(date, range.start)) {
        range.end = null;
      } else {
        range.end = date;
      }
      updateSummary();
      renderDates(`d-${date.getDate()}`);
    };

    const cells = [];
    for (let i = 0; i < first.getDay(); i += 1) {
      cells.push(h({ tag: 'span', class: 'byc-empty', 'aria-hidden': 'true' }));
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const date = new Date(view.year, view.month, d);
      const isStart = sameDay(date, range.start);
      const isEnd = sameDay(date, range.end);
      const inRange = !!range.start && !!range.end && date > range.start && date < range.end;
      const selected = isStart || isEnd;
      const classes = ['byc-day'];
      if (selected) classes.push('is-selected');
      if (inRange) classes.push('is-range');
      cells.push(h({
        tag: 'button',
        type: 'button',
        class: classes.join(' '),
        'data-key': `d-${d}`,
        'aria-pressed': selected ? 'true' : 'false',
        'aria-label': `${dayLabel(date)}, ${MONTHS[view.month]} ${d}`,
        disabled: date < today,
        onclick: () => pick(date),
        text: String(d),
      }));
    }

    const prev = h({
      tag: 'button',
      type: 'button',
      class: 'byc-nav',
      'aria-label': 'Previous month',
      'data-key': 'prev',
      disabled: isCurrentMonth,
      onclick: () => shift(-1),
      html: ICONS.prev,
    });
    const next = h({
      tag: 'button',
      type: 'button',
      class: 'byc-nav',
      'aria-label': 'Next month',
      'data-key': 'next',
      onclick: () => shift(1),
      html: ICONS.next,
    });
    const month = h({
      tag: 'span',
      class: 'byc-month',
      'aria-live': 'polite',
      text: `${MONTHS[view.month]} ${view.year}`,
    });
    const head = h({ tag: 'div', class: 'byc-cal-head', children: [prev, month, next] });

    const weekdays = WEEKDAYS.map((d) => h({
      tag: 'span',
      class: 'byc-wd',
      'aria-hidden': 'true',
      text: d[0],
    }));
    const grid = h({
      tag: 'div',
      class: 'byc-grid',
      role: 'group',
      'aria-label': 'Choose check-in and check-out dates',
      children: [weekdays, cells],
    });

    datesPanel.replaceChildren(head, grid);
    refocus(datesPanel, key);
  };

  // ---------- rooms & guests ----------
  const roomsPanel = h({ tag: 'div', class: 'byc-rooms' });

  const renderRooms = (key) => {
    const total = (r) => r.adults + r.children;

    const stepper = (r, i, type, label, min) => {
      const val = r[type];
      const full = total(r) >= MAX_PER_ROOM;
      const who = `${label.toLowerCase()} in room ${i + 1}`;
      const minus = h({
        tag: 'button',
        type: 'button',
        class: 'byc-btn is-minus',
        'data-key': `${type}-${i}-dec`,
        'aria-label': `Decrease ${who}`,
        disabled: val <= min,
        onclick: () => {
          r[type] -= 1;
          updateSummary();
          renderRooms(`${type}-${i}-dec`);
        },
        text: '\u2212',
      });
      const plus = h({
        tag: 'button',
        type: 'button',
        class: 'byc-btn is-plus',
        'data-key': `${type}-${i}-inc`,
        'aria-label': `Increase ${who}`,
        disabled: full,
        onclick: () => {
          r[type] += 1;
          updateSummary();
          renderRooms(`${type}-${i}-inc`);
        },
        text: '+',
      });
      const count = h({
        tag: 'span',
        class: 'byc-count',
        'aria-live': 'polite',
        text: String(val),
      });
      const ctrl = h({ tag: 'span', class: 'byc-ctrl', children: [minus, count, plus] });
      const names = h({
        tag: 'span',
        class: 'byc-step-text',
        children: [
          h({ tag: 'span', class: 'byc-step-title', text: label }),
          h({ tag: 'span', class: 'byc-step-sub', text: type === 'adults' ? 'Ages 18+' : 'Ages 0-17' }),
        ],
      });
      return h({ tag: 'div', class: 'byc-stepper', children: [names, ctrl] });
    };

    const rooms = s.rooms.map((r, i) => {
      const remove = i > 0 ? h({
        tag: 'button',
        type: 'button',
        class: 'byc-remove',
        'data-key': `rm-${i}`,
        onclick: () => {
          s.rooms.splice(i, 1);
          updateSummary();
          renderRooms(`rm-${i}`);
        },
        text: 'Remove',
      }) : null;
      const roomHead = h({
        tag: 'div',
        class: 'byc-room-head',
        children: [
          h({ tag: 'span', class: 'byc-room-title', text: `Room #${i + 1}` }),
          h({ tag: 'span', class: 'byc-max', text: `Max: ${MAX_PER_ROOM}` }),
          remove,
        ],
      });
      return h({
        tag: 'div',
        class: 'byc-room',
        children: [
          roomHead,
          stepper(r, i, 'adults', 'Adults', 1),
          stepper(r, i, 'children', 'Children', 0),
        ],
      });
    });

    const add = h({
      tag: 'button',
      type: 'button',
      class: 'byc-add',
      'data-key': 'add',
      disabled: s.rooms.length >= MAX_ROOMS,
      onclick: () => {
        s.rooms.push({ adults: 1, children: 0 });
        updateSummary();
        renderRooms('add');
      },
      text: '+ Add Room',
    });

    roomsPanel.replaceChildren(...rooms, add);
    refocus(roomsPanel, key);
  };

  // ---------- accordion steps ----------
  const steps = [];

  const toggleStep = (key) => {
    s.open = s.open === key ? null : key;
    steps.forEach((st) => {
      const on = st.key === s.open;
      st.head.setAttribute('aria-expanded', String(on));
      st.wrap.classList.toggle('is-open', on);
      st.panel.hidden = !on;
    });
  };

  const makeStep = (key, label, icon, panelBody, valueKey) => {
    const id = `byc-${uid}-${key}`;
    const value = h({ tag: 'span', class: 'byc-value' });
    values[valueKey] = value;
    const panel = h({
      tag: 'div',
      class: 'byc-panel',
      id,
      hidden: true,
      children: [panelBody],
    });
    const head = h({
      tag: 'button',
      type: 'button',
      class: 'byc-head',
      'aria-expanded': 'false',
      'aria-controls': id,
      onclick: () => toggleStep(key),
      children: [
        h({ tag: 'span', class: 'byc-icon', html: icon }),
        h({ tag: 'span', class: 'byc-text', children: [h({ tag: 'span', class: 'byc-label', text: label }), value] }),
        h({ tag: 'span', class: 'byc-chev', html: ICONS.chevron }),
      ],
    });
    const wrap = h({
      tag: 'div',
      class: 'byc-step',
      'data-step': key,
      children: [head, panel],
    });
    steps.push({
      key,
      head,
      panel,
      wrap,
    });
    return wrap;
  };

  // ---------- assemble ----------
  const heading = h({ tag: 'h2', class: 'byc-title', text: title });
  const cta = h({
    tag: 'a',
    class: 'byc-cta',
    href: ctaHref,
    text: ctaLabel,
  });
  const card = h({
    tag: 'div',
    class: 'byc-card',
    children: [
      heading,
      makeStep('tower', 'Tower', ICONS.tower, towerList, 'tower'),
      makeStep('dates', 'Dates', ICONS.calendar, datesPanel, 'dates'),
      makeStep('rooms', 'Rooms & Guests', ICONS.guests, roomsPanel, 'rooms'),
      h({ tag: 'div', class: 'byc-foot', children: [cta] }),
    ],
  });

  if (titleCell) moveInstrumentation(titleCell, heading);

  renderTowers();
  renderDates();
  renderRooms();
  updateSummary();

  block.textContent = '';
  block.append(card);
}
