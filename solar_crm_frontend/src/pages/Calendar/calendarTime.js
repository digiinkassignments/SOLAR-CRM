export const DAY = 86400000;
export const dayKey = (value = new Date()) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value])
  );
  return `${p.year}-${p.month}-${p.day}`;
};
export const addDays = (day, count) =>
  new Date(Date.parse(day + 'T12:00:00Z') + count * DAY).toISOString().slice(0, 10);
export const weekStart = (day) =>
  addDays(day, -((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7));
export const localInput = (value) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value])
  );
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
export const toISO = (value) => new Date(value + ':00+05:30').toISOString();
export const clock = (value) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(value));
export const dateLabel = (day, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...options }).format(
    new Date(day + 'T12:00:00Z')
  );
export function range(day, view) {
  const from =
    view === 'month' ? weekStart(day.slice(0, 7) + '-01') : view === 'week' ? weekStart(day) : day;
  return { from, to: addDays(from, view === 'month' ? 42 : view === 'week' ? 7 : 1) };
}
export function step(day, view, amount) {
  if (view !== 'month') return addDays(day, amount * (view === 'week' ? 7 : 1));
  const d = new Date(day.slice(0, 7) + '-01T12:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + amount);
  return d.toISOString().slice(0, 10);
}
export const minutes = (value) => {
  const text = localInput(value).slice(11);
  return Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
};
export const slotValue = (day, minute) =>
  `${day}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
export const itemColor = (item) =>
  item.status === 'Completed'
    ? '#059669'
    : item.kind === 'followup'
      ? '#B45309'
      : item.kind === 'task'
        ? '#7C3AED'
        : item.color || '#2563EB';
export function lanes(entries) {
  const sorted = [...entries].sort((a, b) => a.from - b.from || b.to - a.to);
  let group = [],
    end = -1;
  const finish = () => {
    const ends = [];
    for (const item of group) {
      let lane = ends.findIndex((e) => e <= item.from);
      if (lane < 0) lane = ends.length;
      ends[lane] = item.to;
      item.lane = lane;
    }
    for (const item of group) item.lanes = ends.length;
  };
  for (const item of sorted) {
    if (item.from >= end && group.length) {
      finish();
      group = [];
      end = -1;
    }
    group.push(item);
    end = Math.max(end, item.to);
  }
  finish();
  return sorted;
}
