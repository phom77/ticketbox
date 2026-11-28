import type { DraftLayout } from '../../api/performanceManagement';
import type { Point } from '../../api/performances';
import {
  isSimpleMapPolygon,
  mapPolygonsOverlap,
  pointInMapPolygon,
  polygonBounds,
  type MapCanvasSelection,
} from './layoutGeometry';

export type ObjectRef = { kind: 'section'; id: string } | { kind: 'shape'; index: number };
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };
export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom';

const round = (value: number) => Math.round(value * 100) / 100;
const tolerance = 1e-6;

export function sameRef(a: ObjectRef | null | undefined, b: ObjectRef | null | undefined) {
  if (!a || !b || a.kind !== b.kind) return false;
  return a.kind === 'section' ? a.id === (b as typeof a).id : a.index === (b as typeof a).index;
}

export function selectionRef(selection: MapCanvasSelection): ObjectRef | null {
  if (selection?.kind === 'section' || selection?.kind === 'shape') return selection;
  return null;
}

export function refSelection(ref: ObjectRef): NonNullable<MapCanvasSelection> {
  return ref;
}

export function refPoints(layout: DraftLayout, ref: ObjectRef): Point[] {
  return ref.kind === 'section'
    ? (layout.sections.find(({ id }) => id === ref.id)?.points ?? [])
    : (layout.shapes[ref.index]?.points ?? []);
}

export function allRefs(layout: DraftLayout): ObjectRef[] {
  return [
    ...layout.sections.map(({ id }): ObjectRef => ({ kind: 'section', id })),
    ...layout.shapes.map((_, index): ObjectRef => ({ kind: 'shape', index })),
  ];
}

export function refsBounds(layout: DraftLayout, refs: ObjectRef[]): Bounds | null {
  const points = refs.flatMap((ref) => refPoints(layout, ref));
  return points.length ? polygonBounds(points) : null;
}

/** Objects whose outline touches the box, topmost shapes last. */
export function refsInBox(layout: DraftLayout, box: Bounds): ObjectRef[] {
  return allRefs(layout).filter((ref) => {
    const bounds = refsBounds(layout, [ref]);
    return (
      bounds &&
      bounds.minX <= box.maxX &&
      bounds.maxX >= box.minX &&
      bounds.minY <= box.maxY &&
      bounds.maxY >= box.minY
    );
  });
}

export function toggleRef(refs: ObjectRef[], ref: ObjectRef) {
  return refs.some((entry) => sameRef(entry, ref))
    ? refs.filter((entry) => !sameRef(entry, ref))
    : [...refs, ref];
}

function inside(layout: DraftLayout, points: Point[]) {
  return points.every(
    ({ x, y }) =>
      x >= -tolerance &&
      y >= -tolerance &&
      x <= layout.width + tolerance &&
      y <= layout.height + tolerance,
  );
}

/**
 * Applies a transform to the chosen objects and their seats. The result is the original layout
 * when an object would leave the map or a section would overlap another.
 */
export function transformRefs(
  layout: DraftLayout,
  refs: ObjectRef[],
  transform: (point: Point, ref: ObjectRef, position: number) => Point,
  rigid: boolean,
): DraftLayout {
  if (!refs.length) return layout;
  const sectionAt = new Map<string, number>();
  const shapeAt = new Map<number, number>();
  refs.forEach((ref, position) => {
    if (ref.kind === 'section') sectionAt.set(ref.id, position);
    else shapeAt.set(ref.index, position);
  });
  const move = (point: Point, ref: ObjectRef, position: number) => {
    const result = transform(point, ref, position);
    return { x: round(result.x), y: round(result.y) };
  };
  const sections = layout.sections.map((section) => {
    const position = sectionAt.get(section.id);
    if (position === undefined) return section;
    const ref: ObjectRef = { kind: 'section', id: section.id };
    return {
      ...section,
      points: section.points.map((point) => move(point, ref, position)),
      rows: section.rows.map((row) => ({
        ...row,
        seats: row.seats.map((seat) => ({ ...seat, ...move(seat, ref, position) })),
      })),
    };
  });
  const shapes = layout.shapes.map((shape, index) => {
    const position = shapeAt.get(index);
    if (position === undefined) return shape;
    const ref: ObjectRef = { kind: 'shape', index };
    return { ...shape, points: shape.points.map((point) => move(point, ref, position)) };
  });
  const moved = sections.filter((section) => sectionAt.has(section.id));
  if (
    !moved.every(({ points }) => inside(layout, points)) ||
    !shapes.every((shape, index) => !shapeAt.has(index) || inside(layout, shape.points))
  )
    return layout;
  for (const section of moved) {
    for (const other of sections) {
      if (other === section) continue;
      const otherMoved = sectionAt.has(other.id);
      if (otherMoved && (rigid || other.id < section.id)) continue;
      if (mapPolygonsOverlap(section.points, other.points)) return layout;
    }
  }
  return { ...layout, sections, shapes };
}

export function moveRefs(layout: DraftLayout, refs: ObjectRef[], delta: Point): DraftLayout {
  const bounds = refsBounds(layout, refs);
  if (!bounds || !Number.isFinite(delta.x) || !Number.isFinite(delta.y)) return layout;
  const x = Math.min(layout.width - bounds.maxX, Math.max(-bounds.minX, delta.x));
  const y = Math.min(layout.height - bounds.maxY, Math.max(-bounds.minY, delta.y));
  if (!x && !y) return layout;
  return transformRefs(layout, refs, (point) => ({ x: point.x + x, y: point.y + y }), true);
}

export function clampRefsMove(layout: DraftLayout, refs: ObjectRef[], delta: Point): Point {
  const bounds = refsBounds(layout, refs);
  if (!bounds) return { x: 0, y: 0 };
  return {
    x: Math.min(layout.width - bounds.maxX, Math.max(-bounds.minX, delta.x)),
    y: Math.min(layout.height - bounds.maxY, Math.max(-bounds.minY, delta.y)),
  };
}

/** Rotates the objects clockwise on screen around the centre of their joint bounds. */
export function rotateRefs(layout: DraftLayout, refs: ObjectRef[], degrees: number): DraftLayout {
  const bounds = refsBounds(layout, refs);
  if (!bounds || !Number.isFinite(degrees) || degrees % 360 === 0) return layout;
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = (bounds.minX + bounds.maxX) / 2;
  const cy = (bounds.minY + bounds.maxY) / 2;
  return transformRefs(
    layout,
    refs,
    ({ x, y }) => ({
      x: cx + (x - cx) * cos - (y - cy) * sin,
      y: cy + (x - cx) * sin + (y - cy) * cos,
    }),
    true,
  );
}

export function alignRefs(layout: DraftLayout, refs: ObjectRef[], mode: AlignMode): DraftLayout {
  if (refs.length < 2) return layout;
  const boxes = refs.map((ref) => refsBounds(layout, [ref]));
  if (boxes.some((box) => !box)) return layout;
  const all = refsBounds(layout, refs)!;
  const deltas = (boxes as Bounds[]).map((box) => {
    switch (mode) {
      case 'left':
        return { x: all.minX - box.minX, y: 0 };
      case 'right':
        return { x: all.maxX - box.maxX, y: 0 };
      case 'centerX':
        return { x: (all.minX + all.maxX) / 2 - (box.minX + box.maxX) / 2, y: 0 };
      case 'top':
        return { x: 0, y: all.minY - box.minY };
      case 'bottom':
        return { x: 0, y: all.maxY - box.maxY };
      default:
        return { x: 0, y: (all.minY + all.maxY) / 2 - (box.minY + box.maxY) / 2 };
    }
  });
  if (deltas.every(({ x, y }) => Math.abs(x) < tolerance && Math.abs(y) < tolerance)) return layout;
  return transformRefs(
    layout,
    refs,
    (point, _ref, position) => ({
      x: point.x + deltas[position].x,
      y: point.y + deltas[position].y,
    }),
    false,
  );
}

/** Spaces three or more objects so the gaps between them are equal along one axis. */
export function distributeRefs(
  layout: DraftLayout,
  refs: ObjectRef[],
  axis: 'x' | 'y',
): DraftLayout {
  if (refs.length < 3) return layout;
  const lower = axis === 'x' ? 'minX' : 'minY';
  const upper = axis === 'x' ? 'maxX' : 'maxY';
  const entries = refs.map((ref, position) => ({ position, box: refsBounds(layout, [ref])! }));
  if (entries.some(({ box }) => !box)) return layout;
  entries.sort((a, b) => a.box[lower] - b.box[lower]);
  const start = entries[0].box[lower];
  const end = Math.max(...entries.map(({ box }) => box[upper]));
  const sizes = entries.reduce((total, { box }) => total + box[upper] - box[lower], 0);
  const gap = (end - start - sizes) / (entries.length - 1);
  const deltas = new Array<number>(refs.length).fill(0);
  let cursor = start;
  for (const { position, box } of entries) {
    deltas[position] = cursor - box[lower];
    cursor += box[upper] - box[lower] + gap;
  }
  if (deltas.every((delta) => Math.abs(delta) < tolerance)) return layout;
  return transformRefs(
    layout,
    refs,
    (point, _ref, position) =>
      axis === 'x'
        ? { x: point.x + deltas[position], y: point.y }
        : { x: point.x, y: point.y + deltas[position] },
    false,
  );
}

export function deleteRefs(layout: DraftLayout, refs: ObjectRef[]): DraftLayout {
  const sections = new Set(refs.flatMap((ref) => (ref.kind === 'section' ? [ref.id] : [])));
  const shapes = new Set(refs.flatMap((ref) => (ref.kind === 'shape' ? [ref.index] : [])));
  if (!sections.size && !shapes.size) return layout;
  return {
    ...layout,
    sections: layout.sections.filter(({ id }) => !sections.has(id)),
    shapes: layout.shapes.filter((_, index) => !shapes.has(index)),
  };
}

/**
 * Replaces the outline of a section or shape. Returns the original layout when the outline is not
 * a simple polygon inside the map, overlaps another section or leaves a seat outside.
 */
export function replaceOutline(
  layout: DraftLayout,
  target: ObjectRef,
  points: Point[],
  options: { mapSeat?: (seat: Point) => Point; checkSeats?: boolean } = {},
): DraftLayout {
  if (!isSimpleMapPolygon(points) || !inside(layout, points)) return layout;
  if (target.kind === 'shape') {
    if (!layout.shapes[target.index]) return layout;
    return {
      ...layout,
      shapes: layout.shapes.map((shape, index) =>
        index === target.index ? { ...shape, points } : shape,
      ),
    };
  }
  const section = layout.sections.find(({ id }) => id === target.id);
  if (!section) return layout;
  if (
    layout.sections.some((entry) => entry !== section && mapPolygonsOverlap(points, entry.points))
  )
    return layout;
  const { mapSeat, checkSeats = true } = options;
  const rows = mapSeat
    ? section.rows.map((row) => ({
        ...row,
        seats: row.seats.map((seat) => {
          const moved = mapSeat(seat);
          return { ...seat, x: round(moved.x), y: round(moved.y) };
        }),
      }))
    : section.rows;
  if (checkSeats && rows.some((row) => row.seats.some((seat) => !pointInMapPolygon(seat, points))))
    return layout;
  return {
    ...layout,
    sections: layout.sections.map((entry) =>
      entry === section ? { ...section, points, rows } : entry,
    ),
  };
}
