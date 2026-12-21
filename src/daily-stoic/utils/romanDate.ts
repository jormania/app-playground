// The date as Seneca would have headed a letter with it. Romans counted forward to
// three fixed points in the month, both ends included: the Kalends (1st), the Nones
// (5th or 7th) and the Ides (13th or 15th). So 21 December is the twelfth day before
// the Kalends of January: a.d. XII Kal. Ian.

const MONTHS = ['Ian.', 'Feb.', 'Mart.', 'Apr.', 'Mai.', 'Iun.', 'Iul.', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
const LATE_IDES = [2, 4, 6, 9]; // March, May, July, October

export function toRoman(n: number): string {
  const table: [number, string][] = [
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let rest = Math.floor(n);
  let out = '';
  for (const [value, glyph] of table) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

function before(count: number, point: string): string {
  if (count === 1) return point;
  if (count === 2) return `prid. ${point}`;
  return `a.d. ${toRoman(count)} ${point}`;
}

export function romanDate(date: Date): string {
  const day = date.getDate();
  const month = date.getMonth();
  const name = MONTHS[month]!;
  const ides = LATE_IDES.includes(month) ? 15 : 13;
  const nones = ides - 8;

  if (day === 1) return `Kal. ${name}`;
  if (day <= nones) return before(nones - day + 1, `Non. ${name}`);
  if (day <= ides) return before(ides - day + 1, `Id. ${name}`);

  const length = new Date(date.getFullYear(), month + 1, 0).getDate();
  const next = `Kal. ${MONTHS[(month + 1) % 12]!}`;
  if (month === 1 && length === 29) {
    // The leap day doubled the sixth before the Kalends of March (24 February);
    // it wasn't added at the month's end.
    if (day === 25) return `a.d. bis VI ${next}`;
    return before((day < 25 ? 28 : 29) - day + 2, next);
  }
  return before(length - day + 2, next);
}
