import type { RecurrenceKind, ReportPeriodPreset } from '../types/work';

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function todayIso(reference: Date = new Date()): string {
  return toIsoDate(reference);
}

export function parseIsoDate(iso: string): Date | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

export function addMonths(iso: string, months: number): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  const targetDay = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(targetDay, lastDay));
  return toIsoDate(date);
}

export function diffCalendarDays(fromIso: string, toIsoValue: string): number | null {
  const from = parseIsoDate(fromIso);
  const to = parseIsoDate(toIsoValue);
  if (!from || !to) return null;
  const utcFrom = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate());
  const utcTo = Date.UTC(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((utcTo - utcFrom) / 86400000);
}

export function formatKoreanDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return '미정';
  const month = d.getMonth() + 1;
  const day = d.getDate();
  return `${month}월 ${day}일`;
}

export function formatFullKoreanDate(iso: string): string {
  const d = parseIsoDate(iso);
  if (!d) return '미정';
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')} (${weekdays[d.getDay()]})`;
}

export function formatDday(dueDate: string, today: string = todayIso()): { label: string; diff: number | null } {
  const diff = diffCalendarDays(today, dueDate);
  if (diff === null) return { label: '기한 미정', diff: null };
  if (diff === 0) return { label: 'D-Day', diff: 0 };
  if (diff > 0) return { label: `D-${diff}`, diff };
  return { label: `D+${Math.abs(diff)}`, diff };
}

export function getMondayOfWeek(reference: Date = new Date()): Date {
  const d = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate());
  const day = d.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + offset);
  return d;
}

export function getPeriodRange(
  preset: ReportPeriodPreset,
  customStart: string,
  customEnd: string,
  reference: Date = new Date(),
): { start: string; end: string; nextStart: string; nextEnd: string; label: string } {
  if (preset === 'this_week') {
    const mon = getMondayOfWeek(reference);
    const start = toIsoDate(mon);
    const end = addDays(start, 6);
    const nextStart = addDays(start, 7);
    const nextEnd = addDays(start, 13);
    return {
      start,
      end,
      nextStart,
      nextEnd,
      label: `이번 주 (${formatKoreanDate(start)} ~ ${formatKoreanDate(end)})`,
    };
  }
  if (preset === 'last_week') {
    const mon = getMondayOfWeek(reference);
    const start = addDays(toIsoDate(mon), -7);
    const end = addDays(start, 6);
    const nextStart = addDays(start, 7);
    const nextEnd = addDays(start, 13);
    return {
      start,
      end,
      nextStart,
      nextEnd,
      label: `지난 주 (${formatKoreanDate(start)} ~ ${formatKoreanDate(end)})`,
    };
  }
  if (preset === 'this_month') {
    const start = toIsoDate(new Date(reference.getFullYear(), reference.getMonth(), 1));
    const end = toIsoDate(new Date(reference.getFullYear(), reference.getMonth() + 1, 0));
    const nextStart = toIsoDate(new Date(reference.getFullYear(), reference.getMonth() + 1, 1));
    const nextEnd = toIsoDate(new Date(reference.getFullYear(), reference.getMonth() + 2, 0));
    return {
      start,
      end,
      nextStart,
      nextEnd,
      label: `${reference.getFullYear()}년 ${reference.getMonth() + 1}월 월간`,
    };
  }

  const safeStart = customStart || todayIso(reference);
  const safeEnd = customEnd && customEnd >= safeStart ? customEnd : safeStart;
  const span = Math.max(1, (diffCalendarDays(safeStart, safeEnd) ?? 6) + 1);
  const nextStart = addDays(safeEnd, 1);
  const nextEnd = addDays(nextStart, span - 1);
  return {
    start: safeStart,
    end: safeEnd,
    nextStart,
    nextEnd,
    label: `지정 기간 (${formatKoreanDate(safeStart)} ~ ${formatKoreanDate(safeEnd)})`,
  };
}

export function getNextRecurrenceDates(
  startDate: string,
  dueDate: string,
  recurrence: RecurrenceKind,
  today: string = todayIso(),
): { startDate: string; dueDate: string } {
  const baseStart = startDate || today;
  const baseDue = dueDate || addDays(baseStart, 4);
  if (recurrence === 'monthly') {
    return {
      startDate: addMonths(baseStart, 1),
      dueDate: addMonths(baseDue, 1),
    };
  }
  return {
    startDate: addDays(baseStart, 7),
    dueDate: addDays(baseDue, 7),
  };
}

export interface CalendarCell {
  iso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function getMonthGrid(year: number, monthIndex: number, today: string = todayIso()): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1);
  const startWeekday = firstDay.getDay(); // 0 = Sun
  const gridStart = new Date(year, monthIndex, 1 - startWeekday);
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const iso = toIsoDate(d);
    cells.push({
      iso,
      dayNumber: d.getDate(),
      inCurrentMonth: d.getMonth() === monthIndex,
      isToday: iso === today,
    });
  }
  return cells;
}

export function isIsoInRange(iso: string, start: string, end: string): boolean {
  if (!iso) return false;
  return iso >= start && iso <= end;
}
