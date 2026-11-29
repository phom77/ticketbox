import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DraftLayout } from '../../api/performanceManagement';
import type { Point, Seat } from '../../api/performances';
import {
  applyOutlineHandle,
  arcFromDrag,
  arcHandlePoint,
  arcHandles,
  arcLabelPoint,
  arcSectionPolygon,
  inferArcSpec,
  maxSmoothPoints,
  smoothPolygon,
} from '../../features/performance/layoutCurves';
import {
  clampMapMove,
  isSimpleMapPolygon,
  mapResizeScale,
  moveMapSelection,
  polygonBounds,
  rectanglePoints,
  resizeMapSelection,
  type MapCanvasSelection,
} from '../../features/performance/layoutGeometry';
import {
  clampRefsMove,
  moveRefs,
  refPoints,
  refsBounds,
  refsInBox,
  sameRef,
  selectionRef,
  toggleRef,
  type ObjectRef,
} from '../../features/performance/layoutObjects';
import { mapBounds, mapSeatRadius, seatsAlongRow } from '../../features/performance/layoutTools';
import './PerformanceMapCanvas.css';

export type { MapCanvasSelection, ObjectRef };
export type MapCanvasTool = 'select' | 'pan' | 'rectangle' | 'polygon' | 'row' | 'arc';

type Item = NonNullable<MapCanvasSelection>;
type Camera = Point & { zoom: number };
type Mode = 'pan' | 'move' | 'moveGroup' | 'resize' | 'handle' | 'box' | 'draw' | 'toggle';
type Gesture = {
  pointerId: number;
  mode: Mode;
  matrix: DOMMatrix;
  origin: Point;
  screenStart: Point;
  camera: Camera;
  selection: MapCanvasSelection;
  handle: string | null;
  anchor: Point | null;
  extend: boolean;
};
type Handle = { id: string; x: number; y: number; kind: 'resize' | 'vertex' | 'edge' | 'arc' };

type Props = {
  layout: DraftLayout;
  image: string | null;
  tool: MapCanvasTool;
  selection: MapCanvasSelection;
  /** Every selected section or shape; defaults to the selected object. */
  group?: ObjectRef[];
  readOnly: boolean;
  disabled?: boolean;
  resetKey?: string | number;
  snap?: boolean;
  /** Smooths a freeform outline into a curve when it is finished. */
  smooth?: boolean;
  /** Bend of the row being drawn, as a percentage of its length. */
  rowCurve?: number;
  rowSeats?: number;
  /** Fills the height of its container instead of a fixed height. */
  fill?: boolean;
  /** The editor is full screen: the wheel zooms without Ctrl. */
  fullscreen?: boolean;
  onSelect: (selection: MapCanvasSelection) => void;
  onGroupChange?: (refs: ObjectRef[]) => void;
  onDraw: (points: Point[]) => void;
  onMove: (selection: Item, delta: Point) => void;
  onMoveGroup?: (refs: ObjectRef[], delta: Point) => void;
  onResize?: (selection: Item, corner: Point) => void;
  onReshape?: (target: ObjectRef, handle: string, point: Point) => void;
  /** Zooms to a zone when its id changes or the nonce increases (zone list). */
  focusRequest?: { id: string; nonce: number };
  /** Returns to the whole map when the number increases. */
  fitRequest?: number;
};

const fit: Camera = { x: 0, y: 0, zoom: 1 };
const maxZoom = 12;
const maxVisibleSeats = 2_000;
const maxHandlePoints = 16;
const zero: Point = { x: 0, y: 0 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const pointsAttribute = (points: Point[]) => points.map(({ x, y }) => `${x},${y}`).join(' ');
const offset = (point: Point, delta: Point) => ({ x: point.x + delta.x, y: point.y + delta.y });
const refKey = (ref: ObjectRef) => (ref.kind === 'section' ? `s:${ref.id}` : `h:${ref.index}`);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

const instructions: Record<MapCanvasTool, string> = {
  select: 'performances:mapCanvasSelectHelp',
  pan: 'performances:mapCanvasPanHelp',
  rectangle: 'performances:mapCanvasRectangleHelp',
  polygon: 'performances:mapCanvasPolygonHelp',
  row: 'performances:mapCanvasRowHelp',
  arc: 'performances:mapCanvasArcHelp',
};

const directions: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowRight: { x: 1, y: 0 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
};

function restrictCamera(layout: DraftLayout, camera: Camera) {
  return {
    x: clamp(camera.x, 0, layout.width * (1 - 1 / camera.zoom)),
    y: clamp(camera.y, 0, layout.height * (1 - 1 / camera.zoom)),
    zoom: camera.zoom,
  };
}

function zoomCamera(layout: DraftLayout, camera: Camera, factor: number, at?: Point) {
  const current = restrictCamera(layout, camera);
  const zoom = clamp(current.zoom * factor, 1, maxZoom);
  const anchor = at ?? {
    x: current.x + layout.width / (2 * current.zoom),
    y: current.y + layout.height / (2 * current.zoom),
  };
  return restrictCamera(layout, {
    x: anchor.x - ((anchor.x - current.x) * current.zoom) / zoom,
    y: anchor.y - ((anchor.y - current.y) * current.zoom) / zoom,
    zoom,
  });
}

function selectionAt(target: EventTarget) {
  if (!(target instanceof Element)) return null;
  const seatId = target.closest('[data-map-seat]')?.getAttribute('data-map-seat');
  const sectionId = target.closest('[data-map-section]')?.getAttribute('data-map-section');
  const shape = target.closest('[data-map-shape]')?.getAttribute('data-map-shape');
  if (seatId && sectionId) return { kind: 'seat', id: seatId, sectionId } as const;
  if (sectionId) return { kind: 'section', id: sectionId } as const;
  if (shape != null) return { kind: 'shape', index: Number(shape) } as const;
  return null;
}

function isRectangle(points: Point[]) {
  if (points.length !== 4) return false;
  const { minX, minY, maxX, maxY } = polygonBounds(points);
  return points.every(({ x, y }) => (x === minX || x === maxX) && (y === minY || y === maxY));
}

export function PerformanceMapCanvas({
  layout,
  image,
  tool,
  selection,
  group,
  readOnly,
  disabled = false,
  resetKey,
  snap = false,
  smooth = false,
  rowCurve = 0,
  rowSeats = 12,
  fill = false,
  fullscreen = false,
  onSelect,
  onGroupChange,
  onDraw,
  onMove,
  onMoveGroup,
  onResize,
  onReshape,
  focusRequest,
  fitRequest,
}: Props) {
  const { t, i18n } = useTranslation('performances');
  const percent = useMemo(
    () => new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent' }),
    [i18n.resolvedLanguage],
  );
  const svg = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{
    distance: number;
    camera: Camera;
    anchor: Point;
    matrix: DOMMatrix;
  } | null>(null);
  const spaceHeld = useRef(false);
  const [cameraState, setCamera] = useState(fit);
  const [panning, setPanning] = useState(false);
  const [spaceDown, setSpaceDown] = useState(false);
  const [preview, setPreview] = useState<{ gesture: Gesture; end: Point } | null>(null);
  const [draft, setDraft] = useState<{
    token: string;
    points: Point[];
    cursor?: Point;
    message?: string;
  }>({ token: '', points: [] });
  const id = useId();
  const currentTool = readOnly ? (tool === 'pan' ? 'pan' : 'select') : tool;
  const token = `${currentTool}|${resetKey ?? ''}|${layout.width}|${layout.height}`;
  const current = draft.token === token ? draft : { token, points: [] };
  const camera = restrictCamera(layout, cameraState);
  const viewport = {
    x: camera.x,
    y: camera.y,
    width: layout.width / camera.zoom,
    height: layout.height / camera.zoom,
  };
  const placing =
    currentTool === 'rectangle' ||
    currentTool === 'polygon' ||
    currentTool === 'row' ||
    currentTool === 'arc';
  const twoPoint = currentTool === 'row' || currentTool === 'arc';
  const gesturePreview = preview && !disabled ? preview : null;
  const groupRefs = useMemo(() => {
    if (group) return group;
    const single = selectionRef(selection);
    return single ? [single] : [];
  }, [group, selection]);
  const groupKeys = useMemo(() => new Set(groupRefs.map(refKey)), [groupRefs]);
  const multiple = groupRefs.length > 1;
  const single = !multiple ? (groupRefs[0] ?? null) : null;
  const editable = !disabled && !readOnly && currentTool === 'select';
  const gridSize = Math.max(1, Math.min(layout.width, layout.height) / 24);
  const snapStep = gridSize / 2;
  const step = Math.min(viewport.width, viewport.height) / 100;
  const ringSize = viewport.width / 120;
  const labelSize = Math.min(layout.width, layout.height) / 28;
  const draftDot = viewport.width / 190;

  const layoutDetails = useMemo(() => {
    let seatCount = 0;
    const radii = new Map<string, number>();
    const arcLabels = new Map<string, Point>();
    const fallback = Math.min(layout.width, layout.height) / 200;
    for (const section of layout.sections) {
      for (const row of section.rows) seatCount += row.seats.length;
      const arcLabel = arcLabelPoint(section.points);
      if (arcLabel) arcLabels.set(section.id, arcLabel);
      radii.set(section.id, mapSeatRadius(section.rows, mapBounds(section.points)) || fallback);
    }
    return { radii, arcLabels, seatCount };
  }, [layout.height, layout.sections, layout.width]);

  const handles = useMemo<Handle[]>(() => {
    if (!editable || !single) return [];
    const points = refPoints(layout, single);
    if (!points.length) return [];
    const bounds = polygonBounds(points);
    const result: Handle[] = [];
    const arc = single.kind === 'section' ? inferArcSpec(points) : null;
    if (arc) {
      for (const handle of arcHandles)
        result.push({ id: handle, kind: 'arc', ...arcHandlePoint(arc, handle) });
      return result;
    }
    if (points.length <= maxHandlePoints) {
      if (!isRectangle(points))
        points.forEach(({ x, y }, index) =>
          result.push({ id: `vertex:${index}`, kind: 'vertex', x, y }),
        );
      points.forEach((a, index) => {
        const b = points[(index + 1) % points.length];
        result.push({ id: `edge:${index}`, kind: 'edge', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      });
    }
    if (onResize) result.push({ id: 'resize', kind: 'resize', x: bounds.maxX, y: bounds.maxY });
    return result;
  }, [editable, layout, onResize, single]);

  function mapPoint(clientX: number, clientY: number, matrix: DOMMatrix) {
    const { x, y } = new DOMPoint(clientX, clientY).matrixTransform(matrix);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  }

  function mapEdge(point: Point) {
    return { x: clamp(point.x, 0, layout.width), y: clamp(point.y, 0, layout.height) };
  }

  function snapped(point: Point, alt = false) {
    if (!snap || alt) return point;
    return {
      x: Math.round(point.x / snapStep) * snapStep,
      y: Math.round(point.y / snapStep) * snapStep,
    };
  }

  function zoom(factor: number) {
    setCamera((previous) => zoomCamera(layout, previous, factor));
  }

  useEffect(() => {
    const target = svg.current;
    if (!target || disabled) return;
    function magnify(event: WheelEvent) {
      // Inline, the page keeps its scroll unless the canvas has focus (or Ctrl pinches).
      const focused = fullscreen || document.activeElement === target;
      if ((!event.ctrlKey && !event.metaKey && !focused) || event.deltaY === 0) return;
      event.preventDefault();
      const transform = target?.getScreenCTM?.()?.inverse();
      if (!transform) return;
      const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(transform);
      const delta = event.deltaMode === 1 ? event.deltaY * 20 : event.deltaY;
      const factor = clamp(Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.0018)), 0.6, 1.7);
      setCamera((previous) => zoomCamera(layout, previous, factor, { x, y }));
    }
    target.addEventListener('wheel', magnify, { passive: false });
    return () => target.removeEventListener('wheel', magnify);
  }, [disabled, fullscreen, layout]);

  const visibleSeats = useMemo(() => {
    const seats = new Map<string, Array<{ seat: Seat; rowLabel: string }>>();
    const focusedSection =
      selection?.kind === 'section'
        ? selection.id
        : selection?.kind === 'seat'
          ? selection.sectionId
          : undefined;
    const largeLayout = layoutDetails.seatCount > maxVisibleSeats;
    const overview = largeLayout && camera.zoom === 1;
    const focused = focusedSection
      ? layout.sections.find(({ id }) => id === focusedSection)
      : undefined;
    const candidates = overview
      ? focused
        ? [focused]
        : []
      : largeLayout && focused
        ? [focused, ...layout.sections.filter((section) => section !== focused)]
        : layout.sections;
    let limited = overview;
    let rendered = 0;
    for (const section of candidates) {
      const result: Array<{ seat: Seat; rowLabel: string }> = [];
      const margin = layoutDetails.radii.get(section.id) ?? 0;
      for (const row of section.rows) {
        for (const seat of row.seats) {
          if (
            seat.x < viewport.x - margin ||
            seat.x > viewport.x + viewport.width + margin ||
            seat.y < viewport.y - margin ||
            seat.y > viewport.y + viewport.height + margin
          )
            continue;
          if (rendered >= maxVisibleSeats) {
            limited = true;
            break;
          }
          result.push({ seat, rowLabel: row.label });
          rendered++;
        }
        if (rendered >= maxVisibleSeats) break;
      }
      if (result.length) seats.set(section.id, result);
      if (rendered >= maxVisibleSeats) break;
    }
    if (selection?.kind === 'seat') {
      const section = layout.sections.find(({ id }) => id === selection.sectionId);
      const displayed = seats.get(selection.sectionId) ?? [];
      if (section && !displayed.some(({ seat }) => seat.id === selection.id)) {
        const row = section.rows.find((entry) => entry.seats.some(({ id }) => id === selection.id));
        const selected = row?.seats.find(({ id }) => id === selection.id);
        if (row && selected)
          seats.set(section.id, [...displayed, { seat: selected, rowLabel: row.label }]);
      }
    }
    return { seats, limited };
  }, [
    layout.sections,
    layoutDetails,
    viewport.x,
    viewport.y,
    viewport.width,
    viewport.height,
    selection,
    camera.zoom,
  ]);

  function finish(points: Point[]) {
    let result = points;
    if (currentTool === 'polygon' && smooth) {
      try {
        result = smoothPolygon(points, { bounds: { width: layout.width, height: layout.height } });
      } catch {
        setDraft({
          ...current,
          message: t(
            points.length > maxSmoothPoints
              ? 'performances:mapCanvasSmoothTooLarge'
              : 'performances:mapCanvasInvalidOutline',
            { max: maxSmoothPoints },
          ),
        });
        return;
      }
    }
    if (!twoPoint && !isSimpleMapPolygon(result)) {
      setDraft({ ...current, message: t('performances:mapCanvasInvalidOutline') });
      return;
    }
    setDraft({ token, points: [] });
    onDraw(result);
  }

  function place(point: Point) {
    const points = current.points;
    const newest = points[points.length - 1];
    if (newest && distance(point, newest) < step / 4) return;
    if (currentTool === 'polygon') {
      if (points.length >= 3 && distance(point, points[0]) < step * 1.1) finish(points);
      else if (points.length < (smooth ? 60 : 128)) setDraft({ token, points: [...points, point] });
    } else if (points.length) {
      finish(currentTool === 'rectangle' ? rectanglePoints(points[0], point) : [points[0], point]);
    } else {
      setDraft({ token, points: [point] });
    }
  }

  /** The pointer position a gesture works with, after snapping. */
  function resolve(active: Gesture, raw: Point, alt: boolean) {
    const delta = { x: raw.x - active.origin.x, y: raw.y - active.origin.y };
    if (
      active.mode === 'moveGroup' ||
      (active.mode === 'move' && active.selection?.kind !== 'seat')
    ) {
      const bounds = refsBounds(
        layout,
        active.mode === 'moveGroup'
          ? groupRefs
          : [selectionRef(active.selection)].filter((ref): ref is ObjectRef => Boolean(ref)),
      );
      if (bounds && snap && !alt) {
        const target = snapped({ x: bounds.minX + delta.x, y: bounds.minY + delta.y });
        return {
          x: active.origin.x + target.x - bounds.minX,
          y: active.origin.y + target.y - bounds.minY,
        };
      }
      return raw;
    }
    if ((active.mode === 'handle' || active.mode === 'resize') && active.anchor) {
      const target = snapped(offset(active.anchor, delta), alt);
      return {
        x: active.origin.x + target.x - active.anchor.x,
        y: active.origin.y + target.y - active.anchor.y,
      };
    }
    if (active.mode === 'draw' || active.mode === 'box') return mapEdge(snapped(raw, alt));
    return raw;
  }

  function startPinch() {
    const [first, second] = [...pointers.current.values()];
    const transform = svg.current?.getScreenCTM()?.inverse();
    if (!first || !second || !transform) return;
    clearPointer();
    const middle = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
    pinch.current = {
      distance: Math.max(distance(first, second), 1),
      camera,
      anchor: mapPoint(middle.x, middle.y, transform),
      matrix: transform,
    };
    setPanning(true);
  }

  function startPointer(event: PointerEvent<SVGSVGElement>) {
    if (disabled) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.current.size === 2) {
      event.currentTarget.setPointerCapture(event.pointerId);
      startPinch();
      return;
    }
    if (gesture.current || (event.button !== 0 && event.button !== 1)) return;
    const transform = event.currentTarget.getScreenCTM()?.inverse();
    if (!transform) return;
    const raw = mapPoint(event.clientX, event.clientY, transform);
    const explicitPan = currentTool === 'pan' || event.button === 1 || spaceHeld.current;
    const handleElement =
      !explicitPan && editable && event.target instanceof Element
        ? event.target.closest('[data-map-handle]')
        : null;
    const handleId = handleElement?.getAttribute('data-map-handle') ?? null;
    const handle = handleId ? handles.find((entry) => entry.id === handleId) : undefined;
    const hit = handle
      ? selection
      : !explicitPan && currentTool === 'select'
        ? selectionAt(event.target)
        : null;
    const hitRef = selectionRef(hit);
    let mode: Mode | null = null;
    if (explicitPan) mode = 'pan';
    else if (handle) mode = handle.kind === 'resize' ? 'resize' : 'handle';
    else if (currentTool === 'select') {
      if (hitRef && event.shiftKey && !readOnly && onGroupChange) mode = 'toggle';
      else if (hitRef && multiple && groupKeys.has(refKey(hitRef)) && !readOnly) mode = 'moveGroup';
      else if (hit) mode = 'move';
      else if (readOnly) mode = camera.zoom > 1 ? 'pan' : null;
      else mode = 'box';
    } else if (placing) mode = 'draw';
    if (!mode) return;
    // Drawing starts on the grid too, so rectangles, rows and arcs begin where they snap.
    const point = mode === 'draw' ? mapEdge(snapped(raw, event.altKey)) : raw;
    if (
      mode !== 'pan' &&
      mode !== 'resize' &&
      mode !== 'handle' &&
      (raw.x < 0 || raw.x > layout.width || raw.y < 0 || raw.y > layout.height)
    )
      return;
    if (mode === 'toggle' && hitRef) onGroupChange?.(toggleRef(groupRefs, hitRef));
    else if (mode === 'move') onSelect(hit);
    else if (mode === 'box' && !event.shiftKey) onSelect(null);
    if (mode === 'toggle') {
      event.currentTarget.focus({ preventScroll: true });
      return;
    }
    gesture.current = {
      pointerId: event.pointerId,
      mode,
      matrix: transform,
      origin: point,
      screenStart: { x: event.clientX, y: event.clientY },
      camera,
      selection:
        mode === 'box' || mode === 'draw' || mode === 'pan'
          ? null
          : mode === 'moveGroup'
            ? hit
            : hit,
      handle: handle?.id ?? null,
      anchor: handle ? { x: handle.x, y: handle.y } : null,
      extend: event.shiftKey,
    };
    if (mode === 'pan') setPanning(true);
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function trackPointer(event: PointerEvent<SVGSVGElement>) {
    if (pointers.current.has(event.pointerId))
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const zooming = pinch.current;
    if (zooming && pointers.current.size >= 2) {
      const [first, second] = [...pointers.current.values()];
      const factor = distance(first, second) / zooming.distance;
      const middle = mapPoint((first.x + second.x) / 2, (first.y + second.y) / 2, zooming.matrix);
      const zoomed = zoomCamera(layout, zooming.camera, factor, zooming.anchor);
      setCamera(
        restrictCamera(layout, {
          ...zoomed,
          x: zoomed.x + (zooming.anchor.x - middle.x) / (zoomed.zoom / zooming.camera.zoom),
          y: zoomed.y + (zooming.anchor.y - middle.y) / (zoomed.zoom / zooming.camera.zoom),
        }),
      );
      return;
    }
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId || disabled) return;
    const raw = mapPoint(event.clientX, event.clientY, active.matrix);
    if (active.mode === 'pan') {
      setCamera(
        restrictCamera(layout, {
          ...active.camera,
          x: active.camera.x + active.origin.x - raw.x,
          y: active.camera.y + active.origin.y - raw.y,
        }),
      );
    } else if (!readOnly || active.mode === 'draw') {
      setPreview({ gesture: active, end: resolve(active, raw, event.altKey) });
    }
  }

  function completePointer(event: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (pinch.current) {
      if (pointers.current.size < 2) {
        pinch.current = null;
        setPanning(false);
      }
      return;
    }
    const active = gesture.current;
    if (!active || event.pointerId !== active.pointerId) return;
    clearPointer();
    if (disabled || active.mode === 'pan') return;
    const raw = mapPoint(event.clientX, event.clientY, active.matrix);
    const end = resolve(active, raw, event.altKey);
    const dragged = distance(active.screenStart, { x: event.clientX, y: event.clientY }) >= 4;
    const delta = { x: end.x - active.origin.x, y: end.y - active.origin.y };
    const target = active.selection;
    if (active.mode === 'move' && target && dragged && !readOnly) commitMove(target, delta);
    else if (active.mode === 'moveGroup') {
      if (dragged) commitGroupMove(delta);
      else onSelect(target);
    } else if (active.mode === 'resize' && target && dragged && onResize && active.anchor)
      commitResize(target, offset(active.anchor, delta));
    else if (active.mode === 'handle' && dragged && active.handle && active.anchor) {
      const ref = selectionRef(target);
      if (ref) commitHandle(ref, active.handle, offset(active.anchor, delta));
    } else if (active.mode === 'box' && dragged) {
      const lower = { x: Math.min(active.origin.x, end.x), y: Math.min(active.origin.y, end.y) };
      const upper = { x: Math.max(active.origin.x, end.x), y: Math.max(active.origin.y, end.y) };
      const found = refsInBox(layout, {
        minX: lower.x,
        minY: lower.y,
        maxX: upper.x,
        maxY: upper.y,
      });
      const refs = active.extend
        ? [...groupRefs, ...found.filter((ref) => !groupKeys.has(refKey(ref)))]
        : found;
      onGroupChange?.(refs);
    }
    if (active.mode !== 'draw') return;
    const point = mapEdge(end);
    if (dragged && currentTool === 'rectangle') finish(rectanglePoints(active.origin, point));
    else if (dragged && twoPoint && distance(active.origin, point) >= step / 4)
      finish([active.origin, point]);
    else place(point);
  }

  function clearPointer() {
    gesture.current = null;
    setPanning(false);
    setPreview(null);
  }

  function dropPointer(event: PointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    clearPointer();
  }

  function commitMove(target: Item, delta: Point) {
    if (moveMapSelection(layout, target, delta) !== layout) {
      setDraft({ ...current, message: undefined });
      onMove(target, delta);
    } else if (target.kind === 'seat' || target.kind === 'section') {
      setDraft({ ...current, message: t('performances:mapCanvasMoveBlocked') });
    }
  }

  function commitGroupMove(delta: Point) {
    if (moveRefs(layout, groupRefs, delta) !== layout) {
      setDraft({ ...current, message: undefined });
      onMoveGroup?.(groupRefs, delta);
    } else {
      setDraft({ ...current, message: t('performances:mapCanvasMoveBlocked') });
    }
  }

  function commitResize(target: Item, corner: Point) {
    if (resizeMapSelection(layout, target, corner) !== layout) {
      setDraft({ ...current, message: undefined });
      onResize?.(target, corner);
    } else {
      setDraft({ ...current, message: t('performances:mapCanvasMoveBlocked') });
    }
  }

  function commitHandle(target: ObjectRef, handle: string, point: Point) {
    if (applyOutlineHandle(layout, target, handle, point) !== layout) {
      setDraft({ ...current, message: undefined });
      onReshape?.(target, handle, point);
    } else {
      setDraft({ ...current, message: t('performances:mapCanvasMoveBlocked') });
    }
  }

  function handleKey(event: KeyboardEvent<SVGSVGElement>) {
    if (disabled || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    const keyboardDrawing = placing && Boolean(current.cursor);
    if (key === ' ' && !keyboardDrawing && !event.repeat) {
      event.preventDefault();
      spaceHeld.current = true;
      setSpaceDown(true);
      return;
    }
    if (key === ' ' && !keyboardDrawing) {
      event.preventDefault();
      return;
    }
    if (key === 'Escape') {
      if (current.points.length || gesture.current) event.stopPropagation();
      clearPointer();
      setDraft({ token, points: [] });
      return;
    }
    if (key === '+' || key === '=') {
      event.preventDefault();
      zoom(1.5);
      return;
    }
    if (key === '-') {
      event.preventDefault();
      zoom(1 / 1.5);
      return;
    }
    if (key === '0') {
      event.preventDefault();
      setCamera(fit);
      return;
    }
    const direction = directions[key];
    const center = { x: viewport.x + viewport.width / 2, y: viewport.y + viewport.height / 2 };
    const cursor = current.cursor ?? center;
    const focusedHandle =
      event.target instanceof Element ? event.target.closest('[data-map-handle]') : null;
    if (direction) {
      event.preventDefault();
      const stride = step * (event.shiftKey ? 5 : 1);
      const delta = { x: direction.x * stride, y: direction.y * stride };
      const handle = focusedHandle
        ? handles.find((entry) => entry.id === focusedHandle.getAttribute('data-map-handle'))
        : undefined;
      if (placing) setDraft({ ...current, cursor: mapEdge(offset(cursor, delta)) });
      else if (handle && selection) {
        const point = offset(handle, delta);
        if (handle.kind === 'resize') commitResize(selection, point);
        else if (single) commitHandle(single, handle.id, point);
      } else if (editable && multiple) commitGroupMove(delta);
      else if (currentTool === 'select' && selection && !readOnly) commitMove(selection, delta);
      else
        setCamera(
          restrictCamera(layout, {
            ...offset(camera, { x: delta.x * 3, y: delta.y * 3 }),
            zoom: camera.zoom,
          }),
        );
    } else if (
      placing &&
      (key === 'f' || key === 'F') &&
      currentTool === 'polygon' &&
      current.points.length >= 3
    ) {
      event.preventDefault();
      finish(current.points);
    } else if (placing && (key === 'Enter' || key === ' ')) {
      event.preventDefault();
      place(cursor);
    }
  }

  function handleKeyUp(event: KeyboardEvent<SVGSVGElement>) {
    if (event.key === ' ') {
      spaceHeld.current = false;
      setSpaceDown(false);
    }
  }

  const previewDelta = useMemo(
    () =>
      gesturePreview
        ? {
            x: gesturePreview.end.x - gesturePreview.gesture.origin.x,
            y: gesturePreview.end.y - gesturePreview.gesture.origin.y,
          }
        : zero,
    [gesturePreview],
  );
  const dragging = gesturePreview?.gesture;
  const activeSelection =
    dragging?.mode === 'move' || dragging?.mode === 'resize' ? dragging.selection : null;
  const groupDragging = dragging?.mode === 'moveGroup';
  const moved = activeSelection
    ? clampMapMove(layout, activeSelection, previewDelta)
    : groupDragging
      ? clampRefsMove(layout, groupRefs, previewDelta)
      : zero;
  const scale =
    activeSelection && dragging?.mode === 'resize' && dragging.anchor
      ? mapResizeScale(layout, activeSelection, offset(dragging.anchor, previewDelta))
      : null;
  const dragTransform = scale
    ? `translate(${scale.minX} ${scale.minY}) scale(${scale.scaleX} ${scale.scaleY}) translate(${-scale.minX} ${-scale.minY})`
    : `translate(${moved.x} ${moved.y})`;
  const isDragged = (ref: ObjectRef) =>
    groupDragging
      ? groupKeys.has(refKey(ref))
      : activeSelection !== null && sameRef(selectionRef(activeSelection), ref);
  const draftEnd = gesturePreview && dragging?.mode === 'draw' ? mapEdge(gesturePreview.end) : null;
  const draftPoints = useMemo(
    () =>
      draftEnd && gesturePreview && currentTool === 'rectangle'
        ? rectanglePoints(gesturePreview.gesture.origin, draftEnd)
        : draftEnd && gesturePreview && twoPoint
          ? [gesturePreview.gesture.origin, draftEnd]
          : current.points,
    [current.points, currentTool, draftEnd, gesturePreview, twoPoint],
  );
  const box =
    gesturePreview && dragging?.mode === 'box'
      ? rectanglePoints(dragging.origin, gesturePreview.end)
      : null;
  const arcPreview = useMemo(() => {
    if (currentTool !== 'arc' || draftPoints.length !== 2) return [];
    try {
      return arcSectionPolygon(arcFromDrag(draftPoints[0], draftPoints[1]));
    } catch {
      return [];
    }
  }, [currentTool, draftPoints]);
  const rowPreview = useMemo(() => {
    if (currentTool !== 'row' || draftPoints.length !== 2) return [];
    const length = distance(draftPoints[0], draftPoints[1]);
    try {
      return seatsAlongRow(
        draftPoints[0],
        draftPoints[1],
        clamp(rowSeats || 1, 1, 200),
        (length * rowCurve) / 100,
      );
    } catch {
      return [];
    }
  }, [currentTool, draftPoints, rowCurve, rowSeats]);
  const smoothPreview = useMemo(() => {
    if (currentTool !== 'polygon' || !smooth || current.points.length < 3) return [];
    try {
      return smoothPolygon(current.points, {
        bounds: { width: layout.width, height: layout.height },
      });
    } catch {
      return [];
    }
  }, [current.points, currentTool, layout.height, layout.width, smooth]);
  const handleGhost = useMemo(() => {
    if (!dragging || dragging.mode !== 'handle' || !dragging.handle || !dragging.anchor) return [];
    const ref = selectionRef(dragging.selection);
    if (!ref) return [];
    const next = applyOutlineHandle(
      layout,
      ref,
      dragging.handle,
      offset(dragging.anchor, previewDelta),
      { checkSeats: layoutDetails.seatCount <= maxVisibleSeats },
    );
    return next === layout ? [] : refPoints(next, ref);
  }, [dragging, layout, layoutDetails.seatCount, previewDelta]);
  const selectionBox = useMemo(() => {
    if (!editable || !groupRefs.length || (single && !onResize)) return null;
    return refsBounds(layout, groupRefs);
  }, [editable, groupRefs, layout, onResize, single]);
  const pressToFit = () => setCamera(fit);
  useEffect(() => {
    if (fitRequest) setCamera(fit);
  }, [fitRequest]);
  useEffect(() => {
    if (!focusRequest) return;
    const zone = layout.sections.find(({ id: zoneId }) => zoneId === focusRequest.id);
    if (!zone) return;
    const { x, y, width, height } = mapBounds(zone.points);
    const zoom = clamp(
      Math.min(layout.width / Math.max(width, 1), layout.height / Math.max(height, 1)) * 0.85,
      1,
      maxZoom,
    );
    setCamera(
      restrictCamera(layout, {
        zoom,
        x: x + width / 2 - layout.width / (2 * zoom),
        y: y + height / 2 - layout.height / (2 * zoom),
      }),
    );
    // Only a new request moves the camera, not later edits to the layout.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest]);

  const inGroup = (ref: ObjectRef) => groupKeys.has(refKey(ref));

  return (
    <div className="performance-map-canvas" data-fill={fill}>
      <div className="performance-map-canvas-stage">
        <svg
          ref={svg}
          className="performance-map-canvas-viewport"
          data-layout-canvas
          viewBox={`${viewport.x} ${viewport.y} ${viewport.width} ${viewport.height}`}
          tabIndex={0}
          aria-label={t('performances:mapCanvasLabel')}
          aria-describedby={id}
          data-tool={spaceDown ? 'pan' : currentTool}
          data-read-only={readOnly}
          data-zoomed={camera.zoom > 1}
          data-panning={panning}
          onPointerDown={startPointer}
          onPointerMove={trackPointer}
          onPointerUp={completePointer}
          onPointerCancel={dropPointer}
          onLostPointerCapture={dropPointer}
          onKeyDown={handleKey}
          onKeyUp={handleKeyUp}
          onBlur={() => {
            spaceHeld.current = false;
            setSpaceDown(false);
          }}
        >
          <defs>
            <pattern
              id={`${id}-grid`}
              width={gridSize}
              height={gridSize}
              patternUnits="userSpaceOnUse"
            >
              <circle
                cx={gridSize / 2}
                cy={gridSize / 2}
                r={gridSize / 30}
                className="performance-map-canvas-grid-dot"
              />
            </pattern>
            <clipPath id={`${id}-view`}>
              <rect x={viewport.x} y={viewport.y} width={viewport.width} height={viewport.height} />
            </clipPath>
          </defs>
          <g clipPath={`url(#${id}-view)`}>
            <rect
              className="performance-map-canvas-page"
              width={layout.width}
              height={layout.height}
            />
            <rect width={layout.width} height={layout.height} fill={`url(#${id}-grid)`} />
            {image && (
              <image
                href={image}
                width={layout.width}
                height={layout.height}
                preserveAspectRatio="xMidYMid meet"
              />
            )}
            {layout.shapes.map((shape, index) => {
              const bounds = polygonBounds(shape.points);
              const ref: ObjectRef = { kind: 'shape', index };
              return (
                <g
                  key={index}
                  data-map-shape={index}
                  data-selected={inGroup(ref)}
                  transform={isDragged(ref) ? dragTransform : undefined}
                >
                  <polygon
                    className="performance-map-canvas-shape"
                    data-kind={shape.kind}
                    points={pointsAttribute(shape.points)}
                  >
                    <title>{shape.label}</title>
                  </polygon>
                  <text
                    className="performance-map-canvas-label"
                    x={(bounds.minX + bounds.maxX) / 2}
                    y={(bounds.minY + bounds.maxY) / 2}
                    fontSize={Math.min(
                      labelSize,
                      ((bounds.maxX - bounds.minX) / Math.max(3, shape.label.length)) * 1.5,
                    )}
                  >
                    {shape.label}
                  </text>
                </g>
              );
            })}
            {layout.sections.map((section) => {
              const bounds = polygonBounds(section.points);
              const seats = visibleSeats.seats.get(section.id) ?? [];
              const radius = layoutDetails.radii.get(section.id) ?? 1;
              const arcLabel = layoutDetails.arcLabels.get(section.id);
              const ref: ObjectRef = { kind: 'section', id: section.id };
              const active =
                selection?.kind === 'seat' ? selection.sectionId === section.id : inGroup(ref);
              return (
                <g
                  key={section.id}
                  data-map-section={section.id}
                  data-selected={active}
                  transform={isDragged(ref) ? dragTransform : undefined}
                >
                  <polygon
                    className="performance-map-canvas-section"
                    data-kind={section.kind}
                    points={pointsAttribute(section.points)}
                  >
                    <title>{section.label}</title>
                  </polygon>
                  {seats.map(({ seat, rowLabel }) => (
                    <circle
                      key={seat.id}
                      className="performance-map-canvas-seat"
                      data-map-seat={seat.id}
                      cx={seat.x}
                      cy={seat.y}
                      r={radius}
                      data-blocked={seat.blocked}
                      data-seat-selected={selection?.kind === 'seat' && selection.id === seat.id}
                      transform={
                        activeSelection?.kind === 'seat' && activeSelection.id === seat.id
                          ? dragTransform
                          : undefined
                      }
                    >
                      <title>{t('performances:seat', { row: rowLabel, seat: seat.label })}</title>
                    </circle>
                  ))}
                  <text
                    className="performance-map-canvas-label"
                    x={arcLabel?.x ?? (bounds.minX + bounds.maxX) / 2}
                    y={
                      arcLabel
                        ? arcLabel.y
                        : section.kind === 'ASSIGNED'
                          ? bounds.minY + labelSize
                          : (bounds.minY + bounds.maxY) / 2
                    }
                    fontSize={Math.min(
                      labelSize,
                      ((bounds.maxX - bounds.minX) / Math.max(3, section.label.length)) * 1.5,
                    )}
                  >
                    {section.label}
                  </text>
                </g>
              );
            })}
            {selectionBox && (
              <g
                className="performance-map-canvas-selection"
                transform={activeSelection || groupDragging ? dragTransform : undefined}
              >
                <rect
                  x={selectionBox.minX}
                  y={selectionBox.minY}
                  width={selectionBox.maxX - selectionBox.minX}
                  height={selectionBox.maxY - selectionBox.minY}
                />
              </g>
            )}
            {handleGhost.length > 0 && (
              <polygon
                className="performance-map-canvas-ghost"
                points={pointsAttribute(handleGhost)}
              />
            )}
            {handles.length > 0 && (
              <g
                className="performance-map-canvas-handles"
                transform={activeSelection && dragging?.mode === 'move' ? dragTransform : undefined}
              >
                {handles.map((handle) => {
                  const label = t(
                    handle.kind === 'resize'
                      ? 'performances:mapCanvasResize'
                      : handle.kind === 'arc'
                        ? `performances:mapCanvasHandle_${handle.id}`
                        : handle.kind === 'edge'
                          ? 'performances:mapCanvasBend'
                          : 'performances:mapCanvasVertex',
                  );
                  return (
                    <g
                      key={handle.id}
                      data-map-handle={handle.id}
                      data-handle-kind={handle.kind}
                      role="button"
                      tabIndex={0}
                      aria-label={label}
                    >
                      <title>{label}</title>
                      <circle
                        className="performance-map-canvas-grip-hit"
                        cx={handle.x}
                        cy={handle.y}
                        r={ringSize}
                      />
                      <circle
                        className="performance-map-canvas-grip"
                        cx={handle.x}
                        cy={handle.y}
                        r={handle.kind === 'edge' ? ringSize * 0.7 : ringSize}
                      />
                    </g>
                  );
                })}
              </g>
            )}
            {box && (
              <polygon className="performance-map-canvas-box" points={pointsAttribute(box)} />
            )}
            {draftPoints.length > 0 && (
              <g className="performance-map-canvas-draft">
                {arcPreview.length > 0 && <polygon points={pointsAttribute(arcPreview)} />}
                {smoothPreview.length > 0 && <polygon points={pointsAttribute(smoothPreview)} />}
                {rowPreview.length > 0 &&
                  rowPreview.map(({ x, y }, index) => (
                    <circle key={index} cx={x} cy={y} r={Math.max(draftDot * 1.2, 0.5)} />
                  ))}
                {currentTool === 'rectangle' && draftPoints.length === 4 ? (
                  <polygon points={pointsAttribute(draftPoints)} />
                ) : (
                  <polyline points={pointsAttribute(draftPoints)} />
                )}
                {draftPoints.map(({ x, y }, index) => (
                  <circle key={index} cx={x} cy={y} r={draftDot} />
                ))}
              </g>
            )}
            {current.cursor && placing && (
              <circle
                className="performance-map-canvas-cursor"
                cx={current.cursor.x}
                cy={current.cursor.y}
                r={ringSize}
              />
            )}
          </g>
        </svg>
        {placing && current.points.length > 0 && (
          <div className="performance-map-canvas-controls">
            {currentTool === 'polygon' && (
              <button
                type="button"
                className="button button-secondary"
                disabled={disabled || current.points.length < 3}
                onClick={() => finish(current.points)}
              >
                {t('performances:mapCanvasFinishOutline')}
              </button>
            )}
            <button
              type="button"
              className="button button-secondary"
              disabled={disabled}
              onClick={() => setDraft({ token, points: [] })}
            >
              {t('performances:mapCanvasCancelDrawing')}
            </button>
          </div>
        )}
        <div
          className="performance-map-canvas-zoom"
          role="group"
          aria-label={t('performances:mapCanvasZoom')}
        >
          <button
            type="button"
            className="performance-map-canvas-zoom-button"
            disabled={disabled || camera.zoom <= 1}
            aria-label={t('performances:mapZoomOut')}
            title={t('performances:mapZoomOut')}
            onClick={() => zoom(1 / 1.5)}
          >
            <Minus size={16} aria-hidden />
          </button>
          <span>{percent.format(camera.zoom)}</span>
          <button
            type="button"
            className="performance-map-canvas-zoom-button"
            disabled={disabled || camera.zoom >= maxZoom}
            aria-label={t('performances:mapZoomIn')}
            title={t('performances:mapZoomIn')}
            onClick={() => zoom(1.5)}
          >
            <Plus size={16} aria-hidden />
          </button>
          <button
            type="button"
            className="performance-map-canvas-zoom-button"
            disabled={disabled || camera.zoom <= 1}
            aria-label={t('performances:mapZoomFit')}
            title={t('performances:mapZoomFit')}
            onClick={pressToFit}
          >
            <Maximize2 size={16} aria-hidden />
          </button>
        </div>
      </div>
      <div className="performance-map-canvas-footer">
        <p id={id}>
          {t(
            readOnly && currentTool === 'select'
              ? 'performances:mapCanvasReadOnlyHelp'
              : instructions[currentTool],
          )}
          {placing && (
            <span className="performance-map-canvas-sr">
              {' '}
              {t(
                currentTool === 'polygon'
                  ? 'performances:mapCanvasKeyboardDrawOutline'
                  : 'performances:mapCanvasKeyboardDraw',
              )}
            </span>
          )}
        </p>
      </div>
      {visibleSeats.limited && (
        <p className="performance-map-canvas-note">{t('performance-layout:hiddenSeatsHint')}</p>
      )}
      {current.message && (
        <p className="performance-map-canvas-error" role="alert">
          {current.message}
        </p>
      )}
    </div>
  );
}
