const IST_OFFSET_MIN = 330; // Asia/Kolkata, same as backend
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// today in IST as YYYY-MM-DD
export const todayIST = () =>
  new Date(Date.now() + IST_OFFSET_MIN * 60000).toISOString().slice(0, 10);

export const addDays = (dateStr, n) => {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const prettyDate = (dateStr) =>
  new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

// add "Dr." only if the name does not already have it
export const doctorName = (doc) => {
  const n = doc?.user?.name || 'Doctor';
  return /^dr\.?\s/i.test(n) ? n : `Dr. ${n}`;
};

// "Mon 09:00-13:00 · Wed 09:00-13:00"
export const scheduleSummary = (availability = []) =>
  [...availability]
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime))
    .map((a) => `${a.day} ${a.startTime}-${a.endTime}`)
    .join(' · ');

    // "Dr." prefix for a plain name string (appointments list gives name only)
export const drName = (name) => {
  if (!name) return 'Doctor';
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
};