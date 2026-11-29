import { describe, expect, it } from 'vitest';
import type { DraftLayout } from '../../api/performanceManagement';
import {
  applyOutlineHandle,
  arcFitsMap,
  arcFromDrag,
  arcLabelPoint,
  arcSectionPolygon,
  arcWithHandle,
  bendEdge,
  fitArcToMap,
  generateArcSeatGrid,
  inferArcSpec,
  reshapeArcSection,
  smoothObject,
  smoothPolygon,
  type ArcSpec,
} from './layoutCurves';
import { isSimpleMapPolygon, pointInMapPolygon } from './layoutGeometry';
import {
  alignRefs,
  deleteRefs,
  distributeRefs,
  moveRefs,
  refsBounds,
  refsInBox,
  rotateRefs,
  type ObjectRef,
} from './layoutObjects';

const spec: ArcSpec = {
  center: { x: 300, y: 380 },
  innerRadius: 120,
  outerRadius: 260,
  startAngle: (-150 * Math.PI) / 180,
  sweep: (120 * Math.PI) / 180,
};
const square = [
  { x: 100, y: 100 },
  { x: 200, y: 100 },
  { x: 200, y: 200 },
  { x: 100, y: 200 },
];
const box = (x: number, y: number, size = 40) => [
  { x, y },
  { x: x + size, y },
  { x: x + size, y: y + size },
  { x, y: y + size },
];
const layoutOf = (
  ...sections: Array<{ id: string; points: DraftLayout['sections'][number]['points'] }>
) =>
  ({
    width: 760,
    height: 460,
    shapes: [],
    sections: sections.map(({ id, points }) => ({
      id,
      label: id,
      code: id,
      kind: 'GA' as const,
      points,
      rows: [],
    })),
  }) satisfies DraftLayout;
const section = (id: string): ObjectRef => ({ kind: 'section', id });

describe('arc sections', () => {
  it('generates a simple polygon within the point limit', () => {
    const points = arcSectionPolygon(spec);
    expect(points.length).toBeGreaterThan(20);
    expect(points.length).toBeLessThanOrEqual(128);
    expect(isSimpleMapPolygon(points)).toBe(true);
    expect(arcFitsMap(spec, 760, 460)).toBe(true);
  });

  it('turns an arc with no inner radius into a wedge and a wide sweep stays valid', () => {
    const wedge = arcSectionPolygon({ ...spec, innerRadius: 0, sweep: (300 * Math.PI) / 180 });
    expect(wedge[wedge.length - 1]).toEqual(spec.center);
    expect(isSimpleMapPolygon(wedge)).toBe(true);
    expect(isSimpleMapPolygon(arcSectionPolygon({ ...spec, sweep: (320 * Math.PI) / 180 }))).toBe(
      true,
    );
  });

  it('rejects impossible arcs', () => {
    expect(() => arcSectionPolygon({ ...spec, innerRadius: 300 })).toThrow(RangeError);
    expect(() => arcSectionPolygon({ ...spec, sweep: 7 })).toThrow(RangeError);
    expect(() => arcSectionPolygon({ ...spec, sweep: 0 })).toThrow(RangeError);
  });

  it('recovers the parameters of a generated outline', () => {
    for (const source of [spec, { ...spec, innerRadius: 0 }]) {
      const found = inferArcSpec(arcSectionPolygon(source))!;
      expect(found.center.x).toBeCloseTo(source.center.x, 0);
      expect(found.center.y).toBeCloseTo(source.center.y, 0);
      expect(found.outerRadius).toBeCloseTo(source.outerRadius, 0);
      expect(found.innerRadius).toBeCloseTo(source.innerRadius, 0);
      expect(found.sweep).toBeCloseTo(source.sweep, 1);
    }
    expect(inferArcSpec(box(0, 0, 100))).toBeNull();
    expect(inferArcSpec(smoothPolygon(square))).toBeNull();
  });

  it('shrinks a fan that does not fit the map', () => {
    const big = { ...spec, outerRadius: 900, innerRadius: 450 };
    expect(arcFitsMap(big, 760, 460)).toBe(false);
    const fitted = fitArcToMap(big, 760, 460)!;
    expect(arcFitsMap(fitted, 760, 460)).toBe(true);
    expect(fitted.outerRadius / fitted.innerRadius).toBeCloseTo(2, 1);
  });

  it('builds a default fan from a drag', () => {
    const fan = arcFromDrag({ x: 100, y: 100 }, { x: 200, y: 100 });
    expect(fan.outerRadius).toBe(100);
    expect(fan.innerRadius).toBe(50);
    expect(fan.startAngle).toBeCloseTo(0);
  });

  it('adjusts angle and radius through the handles', () => {
    const end = { x: spec.center.x + 300, y: spec.center.y };
    const wider = arcWithHandle(spec, 'arc-end', { x: spec.center.x + 100, y: spec.center.y });
    expect(wider.sweep).toBeCloseTo((150 * Math.PI) / 180, 1);
    expect(arcWithHandle(spec, 'arc-outer', end).outerRadius).toBeCloseTo(300);
    expect(
      arcWithHandle(spec, 'arc-inner', { x: spec.center.x + 10, y: spec.center.y }).innerRadius,
    ).toBe(10);
    expect(arcWithHandle(spec, 'arc-inner', spec.center).innerRadius).toBe(0);
    const start = arcWithHandle(spec, 'arc-start', {
      x: spec.center.x - 100,
      y: spec.center.y - 100,
    });
    expect(start.startAngle + start.sweep).toBeCloseTo(spec.startAngle + spec.sweep);
  });
});

describe('arc seats', () => {
  it('labels an arc section at its mid-angle and mid-radius', () => {
    const label = arcLabelPoint(arcSectionPolygon(spec));
    expect(label).not.toBeNull();
    const middle = spec.startAngle + spec.sweep / 2;
    const radius = (spec.innerRadius + spec.outerRadius) / 2;
    expect(label!.x).toBeCloseTo(spec.center.x + radius * Math.cos(middle), 0);
    expect(label!.y).toBeCloseTo(spec.center.y + radius * Math.sin(middle), 0);
    expect(
      arcLabelPoint([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
      ]),
    ).toBeNull();
  });

  it('fills an arc section with concentric rows inside its outline', () => {
    const outline = arcSectionPolygon(spec);
    const rows = generateArcSeatGrid(spec, outline, {
      rows: 6,
      seats: 14,
      firstSeat: 1,
      aisle: true,
    });
    expect(rows).toHaveLength(6);
    expect(rows[0]).toHaveLength(14);
    expect(rows[0][0].segmentSuffix).toBe('-L');
    expect(rows[0][13].segmentSuffix).toBe('-R');
    const radius = (index: number) =>
      Math.hypot(rows[index][0].x - spec.center.x, rows[index][0].y - spec.center.y);
    expect(radius(0)).toBeLessThan(radius(5));
    for (const row of rows)
      for (const seat of row) expect(pointInMapPolygon(seat, outline)).toBe(true);
    expect(() =>
      generateArcSeatGrid(spec, outline, { rows: 0, seats: 3, firstSeat: 1, aisle: false }),
    ).toThrow(RangeError);
  });

  it('keeps seats in the section when the arc is reshaped', () => {
    const outline = arcSectionPolygon(spec);
    const rows = generateArcSeatGrid(spec, outline, {
      rows: 3,
      seats: 8,
      firstSeat: 1,
      aisle: false,
    });
    const base = layoutOf({ id: 'a', points: outline });
    const layout: DraftLayout = {
      ...base,
      sections: [
        {
          ...base.sections[0],
          kind: 'ASSIGNED',
          rows: rows.map((row, index) => ({
            id: 'r' + index,
            code: 'R' + index,
            label: 'R' + index,
            seats: row.map((seat, position) => ({
              id: `s${index}-${position}`,
              label: seat.label,
              x: seat.x,
              y: seat.y,
              accessible: false,
              restrictedView: false,
              blocked: false,
              segment: 'R' + index,
              position: position + 1,
            })),
          })),
        },
      ],
    };
    const next = reshapeArcSection(layout, 'a', {
      ...spec,
      sweep: (90 * Math.PI) / 180,
      outerRadius: 280,
    });
    expect(next).not.toBe(layout);
    for (const row of next.sections[0].rows)
      for (const seat of row.seats)
        expect(pointInMapPolygon(seat, next.sections[0].points)).toBe(true);
    const dragged = applyOutlineHandle(layout, section('a'), 'arc-outer', { x: 300, y: 100 });
    expect(dragged).not.toBe(layout);
    expect(applyOutlineHandle(layout, section('a'), 'arc-outer', { x: 300, y: 2000 })).not.toBe(
      layout,
    );
  });
});

describe('smoothing and bending', () => {
  it('smooths a polygon into more points within the limit that stays simple', () => {
    const smooth = smoothPolygon(square);
    expect(smooth.length).toBeGreaterThan(square.length * 4);
    expect(smooth.length).toBeLessThanOrEqual(128);
    expect(isSimpleMapPolygon(smooth)).toBe(true);
    expect(
      smoothPolygon(square, { bounds: { width: 150, height: 150 } }).every(
        ({ x, y }) => x <= 150 && y <= 150,
      ),
    ).toBe(true);
  });

  it('reduces samples for outlines with many points and refuses when there is no room', () => {
    const many = arcSectionPolygon({ ...spec, sweep: Math.PI / 2 }).slice(0, 40);
    expect(smoothPolygon(many.slice(0, 50)).length).toBeLessThanOrEqual(128);
    const hundred = Array.from({ length: 70 }, (_, index) => ({
      x: 380 + 150 * Math.cos((index / 70) * 2 * Math.PI),
      y: 230 + 150 * Math.sin((index / 70) * 2 * Math.PI),
    }));
    expect(() => smoothPolygon(hundred)).toThrow(RangeError);
  });

  it('bends an edge through the dragged point', () => {
    const bent = bendEdge(square, 0, { x: 150, y: 70 });
    expect(bent).toHaveLength(square.length + 7);
    expect(Math.min(...bent.map(({ y }) => y))).toBeCloseTo(70, 0);
    expect(isSimpleMapPolygon(bent)).toBe(true);
    expect(bendEdge(square, 0, { x: 150, y: 100.2 })).toBe(square);
    const wrapped = bendEdge(square, 3, { x: 70, y: 150 });
    expect(wrapped.slice(0, 4)).toEqual(square);
  });

  it('applies vertex and edge handles to a section and refuses invalid outlines', () => {
    const layout = layoutOf({ id: 'a', points: square }, { id: 'b', points: box(300, 100) });
    const moved = applyOutlineHandle(layout, section('a'), 'vertex:2', { x: 230, y: 230 });
    expect(moved.sections[0].points[2]).toEqual({ x: 230, y: 230 });
    expect(applyOutlineHandle(layout, section('a'), 'vertex:2', { x: 320, y: 120 })).toBe(layout);
    expect(applyOutlineHandle(layout, section('a'), 'vertex:0', { x: 200, y: 230 })).toBe(layout);
    const bent = applyOutlineHandle(layout, section('a'), 'edge:1', { x: 240, y: 150 });
    expect(bent.sections[0].points.length).toBeGreaterThan(4);
    expect(smoothObject(layout, section('a')).sections[0].points.length).toBeGreaterThan(8);
  });
});

describe('multi-object edits', () => {
  const layout = layoutOf(
    { id: 'a', points: box(50, 50) },
    { id: 'b', points: box(200, 120) },
    { id: 'c', points: box(420, 300) },
  );
  const refs = [section('a'), section('b'), section('c')];

  it('finds objects in a box and joins their bounds', () => {
    expect(refsInBox(layout, { minX: 0, minY: 0, maxX: 260, maxY: 200 })).toEqual([
      section('a'),
      section('b'),
    ]);
    expect(refsBounds(layout, refs)).toEqual({ minX: 50, minY: 50, maxX: 460, maxY: 340 });
  });

  it('moves a group together and stops at the map edge', () => {
    const moved = moveRefs(layout, refs, { x: 10, y: 20 });
    expect(moved.sections[0].points[0]).toEqual({ x: 60, y: 70 });
    expect(moved.sections[2].points[0]).toEqual({ x: 430, y: 320 });
    const clamped = moveRefs(layout, refs, { x: 5000, y: 0 });
    expect(refsBounds(clamped, refs)!.maxX).toBe(760);
  });

  it('rotates the group around its centre', () => {
    const rotated = rotateRefs(layout, [section('a'), section('b')], 90);
    expect(rotated).not.toBe(layout);
    const before = refsBounds(layout, [section('a'), section('b')])!;
    const after = refsBounds(rotated, [section('a'), section('b')])!;
    expect(after.maxX - after.minX).toBeCloseTo(before.maxY - before.minY, 0);
    expect(rotateRefs(layout, refs, 360)).toBe(layout);
  });

  it('refuses a rotation that leaves the map', () => {
    const edge = layoutOf({
      id: 'a',
      points: [
        { x: 0, y: 0 },
        { x: 700, y: 0 },
        { x: 700, y: 20 },
        { x: 0, y: 20 },
      ],
    });
    expect(rotateRefs(edge, [section('a')], 90)).toBe(edge);
  });

  it('aligns and distributes', () => {
    const left = alignRefs(layout, refs, 'left');
    expect(left.sections.map((entry) => entry.points[0].x)).toEqual([50, 50, 50]);
    const middle = alignRefs(layout, refs, 'centerY');
    const centers = middle.sections.map(({ points }) => (points[0].y + points[2].y) / 2);
    expect(new Set(centers.map((value) => Math.round(value))).size).toBe(1);
    const spread = distributeRefs(layout, refs, 'x');
    const xs = spread.sections.map(({ points }) => points[0].x);
    expect(xs[1] - (xs[0] + 40)).toBeCloseTo(xs[2] - (xs[1] + 40));
    expect(alignRefs(layout, [section('a')], 'left')).toBe(layout);
    expect(distributeRefs(layout, [section('a'), section('b')], 'x')).toBe(layout);
  });

  it('does not align sections on top of one another', () => {
    expect(alignRefs(layout, [section('a'), section('b')], 'left')).not.toBe(layout);
    const close = layoutOf({ id: 'a', points: box(50, 50) }, { id: 'b', points: box(50, 100) });
    expect(alignRefs(close, [section('a'), section('b')], 'centerY')).toBe(close);
  });

  it('deletes by reference', () => {
    expect(deleteRefs(layout, [section('b')]).sections.map(({ id }) => id)).toEqual(['a', 'c']);
    expect(deleteRefs(layout, [])).toBe(layout);
  });
});
