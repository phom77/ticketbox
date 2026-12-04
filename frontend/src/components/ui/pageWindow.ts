/** Pages shown around the current one; gaps become an ellipsis. */
export function pageWindow(page: number, pages: number): Array<number | 'gap'> {
  const wanted = new Set([0, pages - 1, page - 1, page, page + 1]);
  const list = [...wanted].filter((value) => value >= 0 && value < pages).sort((a, b) => a - b);
  return list.flatMap((value, index) =>
    index > 0 && value - list[index - 1] > 1 ? (['gap', value] as const) : [value],
  );
}
