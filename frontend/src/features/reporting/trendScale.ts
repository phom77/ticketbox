/** Round tick values covering [min, max]; the last tick is at or above max and the first at or below min. */
export function niceTicks(min: number, max: number, integers: boolean, target = 4) {
  const span = Math.max(max - min, integers ? 1 : Number.EPSILON);
  const raw = span / target;
  const power = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / power;
  let step = (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10) * power;
  if (integers) step = Math.max(1, step);
  const first = Math.floor(min / step) * step;
  const last = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let value = first; value <= last + step / 2; value += step) ticks.push(value);
  return ticks;
}
