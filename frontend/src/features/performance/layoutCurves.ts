import type { DraftLayout } from '../../api/performanceManagement';
import type { Point } from '../../api/performances';
import { pointInMapPolygon } from './layoutGeometry';
import { refPoints, replaceOutline, type ObjectRef } from './layoutObjects';

/** An annular sector. Angles are radians measured clockwise on screen (y grows downwards). */
export type ArcSpec = {
  center: Point;
  innerRadius: number;
  outerRadius: number;
  startAngle: number;
  sweep: number;
};

export type ArcHandle = 'arc-start' | 'arc-end' | 'arc-inner' | 'arc-outer';
export const arcHandles: ArcHandle[] = ['arc-start', 'arc-end', 'arc-inner', 'arc-outer'];

const TAU = Math.PI * 2;
const maxPoints = 128;
export const minArcSweep = (5 * Math.PI) / 180;
export const maxArcSweep = (330 * Math.PI) / 180;
const round = (value: number) => Math.round(value * 100) / 100;
const polar = (center: Point, radius: number, angle: number): Point => ({
  x: round(center.x + radius * Math.cos(angle)),
  y: round(center.y + radius * Math.sin(angle)),
});
const clamp = (value: number, lower: number, upper: number) =>
  Math.min(upper, Math.max(lower, value));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const turn = (angle: number) => ((angle % TAU) + TAU) % TAU;

function segmentsFor(sweep: number) {
  return clamp(Math.ceil(sweep / (Math.PI / 30)), 4, 60);
}

/** The outline of an arc section as a plain point list (at most 122 points). */
export function arcSectionPolygon(spec: ArcSpec): Point[] {
  const { center, innerRadius, outerRadius, startAngle, sweep } = spec;
  if (
    ![center.x, center.y, innerRadius, outerRadius, startAngle, sweep].every(Number.isFinite) ||
    innerRadius < 0 ||
    outerRadius <= innerRadius ||
    sweep < minArcSweep / 2 ||
    sweep > maxArcSweep + 1e-9
  )
    throw new RangeError('Invalid arc');
  const segments = segmentsFor(sweep);
  const angles = Array.from(
    { length: segments + 1 },
    (_, index) => startAngle + (sweep * index) / segments,
  );
  const outer = angles.map((angle) => polar(center, outerRadius, angle));
  if (innerRadius < 1) return [...outer, { x: round(center.x), y: round(center.y) }];
  const inner = angles.map((angle) => polar(center, innerRadius, angle)).reverse();
  return [...outer, ...inner];
}

export function arcFitsMap(spec: ArcSpec, width: number, height: number) {
  try {
    return arcSectionPolygon(spec).every(
      ({ x, y }) => x >= 0 && y >= 0 && x <= width && y <= height,
    );
  } catch {
    return false;
  }
}

/** The default fan created by dragging from the centre to a point: a quarter turn, half thickness. */
export function arcFromDrag(center: Point, end: Point): ArcSpec {
  const outerRadius = Math.max(distance(center, end), 2);
  return {
    center,
    outerRadius: round(outerRadius),
    innerRadius: round(outerRadius * 0.5),
    startAngle: Math.atan2(end.y - center.y, end.x - center.x),
    sweep: Math.PI / 2,
  };
}

/** Shrinks an arc until it fits the map, or returns null when even a small one does not. */
export function fitArcToMap(spec: ArcSpec, width: number, height: number): ArcSpec | null {
  let candidate = spec;
  for (let attempt = 0; attempt < 40; attempt++) {
    if (arcFitsMap(candidate, width, height)) return candidate;
    const factor = 0.92;
    candidate = {
      ...candidate,
      outerRadius: round(candidate.outerRadius * factor),
      innerRadius: round(candidate.innerRadius * factor),
    };
    if (candidate.outerRadius < 4) return null;
  }
  return null;
}

function circumcenter(a: Point, b: Point, c: Point): Point | null {
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a.x * a.x + a.y * a.y;
  const b2 = b.x * b.x + b.y * b.y;
  const c2 = c.x * c.x + c.y * c.y;
  return {
    x: (a2 * (b.y - c.y) + b2 * (c.y - a.y) + c2 * (a.y - b.y)) / d,
    y: (a2 * (c.x - b.x) + b2 * (a.x - c.x) + c2 * (b.x - a.x)) / d,
  };
}

function arcFromOutline(points: Point[], wedge: boolean): ArcSpec | null {
  const count = points.length;
  const outer = wedge ? points.slice(0, count - 1) : points.slice(0, count / 2);
  const inner = wedge ? [] : points.slice(count / 2).reverse();
  if (outer.length < 5) return null;
  const center = wedge
    ? points[count - 1]
    : circumcenter(outer[0], outer[Math.floor(outer.length / 2)], outer[outer.length - 1]);
  if (!center) return null;
  const outerRadius = distance(center, outer[0]);
  const innerRadius = inner.length ? distance(center, inner[0]) : 0;
  const slack = 0.1 + outerRadius * 0.004;
  if (
    !(outerRadius > innerRadius) ||
    outer.some((point) => Math.abs(distance(center, point) - outerRadius) > slack) ||
    inner.some((point) => Math.abs(distance(center, point) - innerRadius) > slack)
  )
    return null;
  const angles = outer.map((point) => Math.atan2(point.y - center.y, point.x - center.x));
  const steps = angles.slice(1).map((angle, index) => turn(angle - angles[index]));
  const step = steps.reduce((total, value) => total + value, 0) / steps.length;
  const sweep = step * steps.length;
  const tolerance = 0.02 + slack / Math.max(outerRadius, 1);
  if (
    steps.some((value) => Math.abs(value - step) > tolerance) ||
    sweep < minArcSweep / 2 ||
    sweep > maxArcSweep + 0.02
  )
    return null;
  const apart = (point: Point, index: number) => {
    const difference = turn(Math.atan2(point.y - center.y, point.x - center.x) - angles[index]);
    return Math.abs(difference > Math.PI ? difference - TAU : difference);
  };
  if (inner.some((point, index) => apart(point, index) > tolerance)) return null;
  return {
    center: { x: round(center.x), y: round(center.y) },
    innerRadius: innerRadius < 1 ? 0 : innerRadius,
    outerRadius,
    startAngle: angles[0],
    sweep,
  };
}

/** Recognises an outline produced by arcSectionPolygon, so its handles can be shown again later. */
export function inferArcSpec(points: Point[]): ArcSpec | null {
  if (points.length < 7 || points.length > maxPoints) return null;
  return (
    (points.length % 2 === 0 ? arcFromOutline(points, false) : null) ?? arcFromOutline(points, true)
  );
}

export function arcHandlePoint(spec: ArcSpec, handle: ArcHandle): Point {
  const middle = spec.startAngle + spec.sweep / 2;
  const midRadius = (spec.innerRadius + spec.outerRadius) / 2;
  switch (handle) {
    case 'arc-start':
      return polar(spec.center, midRadius, spec.startAngle);
    case 'arc-end':
      return polar(spec.center, midRadius, spec.startAngle + spec.sweep);
    case 'arc-outer':
      return polar(spec.center, spec.outerRadius, middle);
    default:
      return polar(spec.center, Math.max(spec.innerRadius, spec.outerRadius * 0.04), middle);
  }
}

function angleWithin(angle: number, anchor: number, lower: number, upper: number) {
  // The sweep relative to the anchor, kept inside [lower, upper] by wrapping a full turn.
  let relative = turn(angle - anchor);
  if (relative > upper) relative -= TAU;
  return clamp(relative, lower, upper);
}

export function arcWithHandle(spec: ArcSpec, handle: ArcHandle, point: Point): ArcSpec {
  const angle = Math.atan2(point.y - spec.center.y, point.x - spec.center.x);
  const radius = distance(point, spec.center);
  const gap = Math.max(spec.outerRadius * 0.08, 4);
  switch (handle) {
    case 'arc-end': {
      const sweep = turn(angle - spec.startAngle);
      return {
        ...spec,
        sweep: clamp(sweep > maxArcSweep + 0.5 ? minArcSweep : sweep, minArcSweep, maxArcSweep),
      };
    }
    case 'arc-start': {
      const end = spec.startAngle + spec.sweep;
      const sweep = turn(end - angle);
      const clamped = clamp(
        sweep > maxArcSweep + 0.5 ? minArcSweep : sweep,
        minArcSweep,
        maxArcSweep,
      );
      return { ...spec, startAngle: end - clamped, sweep: clamped };
    }
    case 'arc-outer':
      return { ...spec, outerRadius: round(Math.max(radius, spec.innerRadius + gap)) };
    default: {
      const inner = clamp(radius, 0, spec.outerRadius - gap);
      return { ...spec, innerRadius: inner < 1 ? 0 : round(inner) };
    }
  }
}

/** Moves every seat along with its section when the arc changes, keeping its row, angle and depth. */
export function reshapeArcSection(
  layout: DraftLayout,
  sectionId: string,
  next: ArcSpec,
  options: { checkSeats?: boolean } = {},
): DraftLayout {
  const section = layout.sections.find(({ id }) => id === sectionId);
  const previous = section && inferArcSpec(section.points);
  if (!section || !previous) return layout;
  let points: Point[];
  try {
    points = arcSectionPolygon(next);
  } catch {
    return layout;
  }
  const thickness = previous.outerRadius - previous.innerRadius;
  const mapSeat = (seat: Point): Point => {
    const radius = distance(seat, previous.center);
    const along = clamp(
      angleWithin(
        Math.atan2(seat.y - previous.center.y, seat.x - previous.center.x),
        previous.startAngle,
        0,
        previous.sweep,
      ) / previous.sweep,
      0,
      1,
    );
    const depth = thickness > 0 ? (radius - previous.innerRadius) / thickness : 0.5;
    return polar(
      next.center,
      next.innerRadius + depth * (next.outerRadius - next.innerRadius),
      next.startAngle + along * next.sweep,
    );
  };
  return replaceOutline(layout, { kind: 'section', id: sectionId }, points, {
    mapSeat: section.rows.length ? mapSeat : undefined,
    ...options,
  });
}

/** Closed Catmull-Rom style smoothing of a polygon, returned as a plain point list. */
export function smoothPolygon(
  points: Point[],
  options: { bounds?: { width: number; height: number }; tension?: number } = {},
): Point[] {
  const count = points.length;
  if (count < 3) throw new RangeError('Invalid outline');
  const samples = Math.min(8, Math.floor(maxPoints / count));
  if (samples < 2) throw new RangeError('Too many points to smooth');
  const tension = options.tension ?? 0.5;
  const result: Point[] = [];
  const keep = (point: Point) => {
    const bounded = options.bounds
      ? { x: clamp(point.x, 0, options.bounds.width), y: clamp(point.y, 0, options.bounds.height) }
      : point;
    const rounded = { x: round(bounded.x), y: round(bounded.y) };
    const last = result[result.length - 1];
    if (!last || last.x !== rounded.x || last.y !== rounded.y) result.push(rounded);
  };
  for (let index = 0; index < count; index++) {
    const p0 = points[(index + count - 1) % count];
    const p1 = points[index];
    const p2 = points[(index + 1) % count];
    const p3 = points[(index + 2) % count];
    for (let step = 0; step < samples; step++) {
      const t = step / samples;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      keep({
        x: h00 * p1.x + h10 * tension * (p2.x - p0.x) + h01 * p2.x + h11 * tension * (p3.x - p1.x),
        y: h00 * p1.y + h10 * tension * (p2.y - p0.y) + h01 * p2.y + h11 * tension * (p3.y - p1.y),
      });
    }
  }
  const first = result[0];
  const last = result[result.length - 1];
  if (result.length > 1 && first.x === last.x && first.y === last.y) result.pop();
  return result;
}

/** Replaces one edge with a curve that passes through the dragged point. */
export function bendEdge(
  points: Point[],
  index: number,
  through: Point,
  options: { samples?: number; bounds?: { width: number; height: number } } = {},
): Point[] {
  const count = points.length;
  const samples = options.samples ?? 8;
  const a = points[index];
  const b = points[(index + 1) % count];
  if (!a || !b) throw new RangeError('Invalid edge');
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const length = distance(a, b) || 1;
  const offset =
    Math.abs((through.x - mid.x) * (b.y - a.y) - (through.y - mid.y) * (b.x - a.x)) / length;
  if (offset < 0.5) return points;
  if (count + samples - 1 > maxPoints) throw new RangeError('Too many points');
  const control = { x: 2 * through.x - mid.x, y: 2 * through.y - mid.y };
  const curve = Array.from({ length: samples - 1 }, (_, step) => {
    const t = (step + 1) / samples;
    const x = (1 - t) ** 2 * a.x + 2 * t * (1 - t) * control.x + t ** 2 * b.x;
    const y = (1 - t) ** 2 * a.y + 2 * t * (1 - t) * control.y + t ** 2 * b.y;
    return {
      x: round(options.bounds ? clamp(x, 0, options.bounds.width) : x),
      y: round(options.bounds ? clamp(y, 0, options.bounds.height) : y),
    };
  });
  return [...points.slice(0, index + 1), ...curve, ...points.slice(index + 1)];
}

/** Seats evenly spaced along an arc of a circle, for rows that follow a curved section. */
export function arcRowSeats(
  center: Point,
  radius: number,
  startAngle: number,
  sweep: number,
  count: number,
): Point[] {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 1000 ||
    !(radius > 0) ||
    !Number.isFinite(sweep)
  )
    throw new RangeError('Invalid row dimensions');
  return Array.from({ length: count }, (_, index) =>
    polar(center, radius, startAngle + (count === 1 ? sweep / 2 : (sweep * index) / (count - 1))),
  );
}

type ArcGridSettings = { rows: number; seats: number; firstSeat: number; aisle: boolean };

/**
 * Rows on concentric arcs inside an arc section. Row 1 is the innermost arc; every seat is
 * checked against the real outline.
 */
export function generateArcSeatGrid(spec: ArcSpec, outline: Point[], settings: ArcGridSettings) {
  const { rows, seats, firstSeat, aisle } = settings;
  if (
    !Number.isInteger(rows) ||
    rows < 1 ||
    rows > 1000 ||
    !Number.isInteger(seats) ||
    seats < 1 ||
    seats > 1000 ||
    !Number.isInteger(firstSeat) ||
    firstSeat < 1 ||
    !Number.isSafeInteger(firstSeat + seats - 1) ||
    (aisle && seats < 2)
  )
    throw new RangeError('Invalid seating grid');
  const aisleUnits = aisle ? 1.5 : 0;
  const middle = Math.ceil(seats / 2);
  const grid = Array.from({ length: rows }, (_, row) => {
    const radius =
      spec.innerRadius + ((spec.outerRadius - spec.innerRadius) * (row + 1)) / (rows + 1);
    const spacing = spec.sweep / (seats + 1 + aisleUnits);
    return Array.from({ length: seats }, (_, seat) => {
      const rightOfAisle = aisle && seat >= middle;
      const point = polar(
        spec.center,
        radius,
        spec.startAngle + spacing * (seat + 1 + (rightOfAisle ? aisleUnits : 0)),
      );
      return {
        ...point,
        label: String(firstSeat + seat),
        segmentSuffix: aisle ? (rightOfAisle ? '-R' : '-L') : '',
        position: rightOfAisle ? seat - middle + 1 : seat + 1,
      };
    });
  });
  if (grid.some((row) => row.some((seat) => !pointInMapPolygon(seat, outline))))
    throw new RangeError('Seats outside the section');
  return grid;
}

export type OutlineHandle = ArcHandle | `vertex:${number}` | `edge:${number}`;

export function handleIndex(handle: string) {
  return Number(handle.split(':')[1]);
}

/** The layout after dragging an outline handle to a point, or the same layout when it is not allowed. */
export function applyOutlineHandle(
  layout: DraftLayout,
  target: ObjectRef,
  handle: string,
  point: Point,
  options: { checkSeats?: boolean } = {},
): DraftLayout {
  const bounds = { width: layout.width, height: layout.height };
  const dragged = {
    x: round(clamp(point.x, 0, layout.width)),
    y: round(clamp(point.y, 0, layout.height)),
  };
  const points = refPoints(layout, target);
  try {
    if (handle.startsWith('vertex:')) {
      const index = handleIndex(handle);
      if (!points[index]) return layout;
      return replaceOutline(
        layout,
        target,
        points.map((entry, position) => (position === index ? dragged : entry)),
        options,
      );
    }
    if (handle.startsWith('edge:')) {
      return replaceOutline(
        layout,
        target,
        bendEdge(points, handleIndex(handle), dragged, { bounds }),
        options,
      );
    }
    if (target.kind !== 'section' || !arcHandles.includes(handle as ArcHandle)) return layout;
    const spec = inferArcSpec(points);
    if (!spec) return layout;
    return reshapeArcSection(
      layout,
      target.id,
      arcWithHandle(spec, handle as ArcHandle, dragged),
      options,
    );
  } catch {
    return layout;
  }
}

export function smoothObject(layout: DraftLayout, target: ObjectRef): DraftLayout {
  try {
    return replaceOutline(
      layout,
      target,
      smoothPolygon(refPoints(layout, target), {
        bounds: { width: layout.width, height: layout.height },
      }),
    );
  } catch {
    return layout;
  }
}
