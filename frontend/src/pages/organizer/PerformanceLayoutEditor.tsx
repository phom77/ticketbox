import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  Armchair,
  ArrowDownToLine,
  Copy,
  Footprints,
  Grid3x3,
  Hand,
  ImagePlus,
  Layers,
  MapPin,
  Maximize,
  Minimize,
  MousePointer2,
  PanelRightClose,
  PanelRightOpen,
  Pentagon,
  Radius,
  Redo2,
  RotateCcw,
  RotateCw,
  Spline,
  Square,
  SquareDashed,
  Trash2,
  Undo2,
  UsersRound,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import {
  copyLayoutTemplate,
  createLayoutTemplate,
  listLayoutTemplates,
  readDraftImage,
  readLayoutDraft,
  saveLayout,
  uploadLayoutBackground,
  type DraftLayout,
  type LayoutDraft,
  type LayoutTemplate,
  type ManagedPerformance,
  type Venue,
} from '../../api/performanceManagement';
import type { MapSection, Point, Seat } from '../../api/performances';
import {
  generateSeatGrid,
  maximumLayoutSeats,
  nextRowLabel,
  nextSectionCode,
} from '../../features/performance/layoutAuthoring';
import {
  applyOutlineHandle,
  arcFromDrag,
  arcSectionPolygon,
  fitArcToMap,
  generateArcSeatGrid,
  inferArcSpec,
  maxSmoothPoints,
  reshapeArcSection,
  smoothObject,
  type ArcSpec,
} from '../../features/performance/layoutCurves';
import {
  isSimpleMapPolygon,
  mapPolygonsOverlap,
  pointInMapPolygon,
  rectanglePoints,
  resizeMapSelection,
  moveMapSelection,
} from '../../features/performance/layoutGeometry';
import {
  refPoints,
  alignRefs,
  allRefs,
  deleteRefs,
  distributeRefs,
  moveRefs,
  refsBounds,
  rotateRefs,
  selectionRef,
  type AlignMode,
  type ObjectRef,
} from '../../features/performance/layoutObjects';
import {
  readSeatCsv,
  SeatCsvError,
  seatCsvProblemKey,
  seatsAlongRow,
} from '../../features/performance/layoutTools';
import {
  downloadTextFile,
  layoutSvgSample,
  sampleCsvFileName,
  sampleSvgFileName,
  seatCsvSample,
} from '../../features/performance/layoutSamples';
import { PerformanceLayoutStarter } from './PerformanceLayoutStarter';
import { maxLayoutSvgBytes, readLayoutSvg } from '../../features/performance/layoutSvgImport';
import {
  PerformanceMapCanvas,
  type MapCanvasSelection,
  type MapCanvasTool,
} from './PerformanceMapCanvas';
import './PerformanceLayoutEditor.css';
import { Button, Callout, ConfirmDialog } from '../../components/ui';

const blank: DraftLayout = { width: 760, height: 460, shapes: [], sections: [] };
const key = () => window.crypto.randomUUID();
const objectTools = [
  { kind: 'GA', icon: UsersRound, label: 'performance-layout:standing' },
  { kind: 'ASSIGNED', icon: Armchair, label: 'performance-layout:seating' },
  { kind: 'STAGE', icon: Square, label: 'performance-layout:stage' },
  { kind: 'AISLE', icon: Footprints, label: 'performance-layout:aisle' },
  { kind: 'LANDMARK', icon: MapPin, label: 'performance-layout:landmark' },
] as const;
const outlineModes = [
  { mode: 'rectangle', icon: Square, label: 'performance-layout:rectangle' },
  { mode: 'polygon', icon: Pentagon, label: 'performance-layout:polygon' },
  { mode: 'curve', icon: Spline, label: 'performance-layout:curvedPolygon' },
  { mode: 'arc', icon: Radius, label: 'performance-layout:arcSection' },
] as const;
const alignTools: Array<{ mode: AlignMode; icon: LucideIcon; label: string }> = [
  { mode: 'left', icon: AlignStartVertical, label: 'performance-layout:alignLeft' },
  { mode: 'centerX', icon: AlignCenterVertical, label: 'performance-layout:alignCenter' },
  { mode: 'right', icon: AlignEndVertical, label: 'performance-layout:alignRight' },
  { mode: 'top', icon: AlignStartHorizontal, label: 'performance-layout:alignTop' },
  { mode: 'centerY', icon: AlignCenterHorizontal, label: 'performance-layout:alignMiddle' },
  { mode: 'bottom', icon: AlignEndHorizontal, label: 'performance-layout:alignBottom' },
];
type ObjectKind = (typeof objectTools)[number]['kind'];
type OutlineMode = (typeof outlineModes)[number]['mode'];
type LayoutHistory = { past: DraftLayout[]; present: DraftLayout; future: DraftLayout[] };
const historyLimit = 40;
const largeHistoryLimit = 10;
const largeLayoutSeats = 5_000;
const degrees = (radians: number) => Math.round(((radians * 180) / Math.PI) * 10) / 10;
const radians = (value: number) => (value * Math.PI) / 180;
const focusable =
  'a[href],button:not(:disabled),input:not(:disabled):not([type="hidden"]),textarea:not(:disabled),[tabindex]:not([tabindex="-1"]),[role="combobox"]:not([aria-disabled="true"])';

type KeyboardLock = { lock?: (keys: string[]) => Promise<void>; unlock?: () => void };
const keyboardLock = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

function ToolButton({
  icon: Icon,
  label,
  shortcut,
  pressed,
  disabled,
  showLabel,
  onClick,
  buttonRef,
}: {
  icon: LucideIcon;
  label: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
  onClick: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="layout-editor-tool"
      data-tooltip={shortcut ? `${label} (${shortcut})` : label}
      data-labelled={showLabel || undefined}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon size={18} aria-hidden />
      {showLabel && <span>{label}</span>}
    </button>
  );
}

export function PerformanceLayoutEditor({
  performance,
  venue,
  saved,
  onSave,
  onDirtyChange,
  onBusyChange,
  readOnly,
  preferredZone = 'ASSIGNED',
  onUseAdmission,
}: {
  performance: ManagedPerformance;
  venue?: Venue;
  saved: LayoutDraft;
  onSave: (draft: LayoutDraft) => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  readOnly: boolean;
  preferredZone?: 'GA' | 'ASSIGNED';
  onUseAdmission?: () => void;
}) {
  const { t } = useTranslation();
  const [history, setHistory] = useState<LayoutHistory>(() => ({
    past: [],
    present: saved.layout ?? blank,
    future: [],
  }));
  const [editing, setEditing] = useState(!saved.layout);
  const [busy, setBusy] = useState(false);
  const operationInProgress = useRef(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [confirming, setConfirming] = useState<{
    description: string;
    resolve: (ok: boolean) => void;
  } | null>(null);
  const askConfirm = useCallback(
    (description: string) =>
      new Promise<boolean>((resolve) => setConfirming({ description, resolve })),
    [],
  );
  const narrow = useNarrowViewport();
  const [tool, setTool] = useState<MapCanvasTool>('select');
  const [kind, setKind] = useState<ObjectKind>(preferredZone);
  const [selection, setSelection] = useState<MapCanvasSelection>(null);
  const [group, setGroup] = useState<ObjectRef[]>([]);
  const [shapeMode, setShapeMode] = useState<OutlineMode>('rectangle');
  const [snap, setSnap] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [panelOpen, setPanelOpen] = useState(
    () => !window.matchMedia?.('(max-width: 1080px)').matches,
  );
  const [turnBy, setTurnBy] = useState('15');
  const [templates, setTemplates] = useState<LayoutTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [gridRows, setGridRows] = useState('5');
  const [gridSeats, setGridSeats] = useState('12');
  const [firstSeat, setFirstSeat] = useState('1');
  const [aisle, setAisle] = useState(false);
  const [rowSeats, setRowSeats] = useState('12');
  const [rowFirst, setRowFirst] = useState('1');
  const [rowCurve, setRowCurve] = useState(0);
  const [starterDismissed, setStarterDismissed] = useState(false);
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number }>();
  const sources = useRef<HTMLDetailsElement>(null);
  const root = useRef<HTMLElement>(null);
  const fullscreenToggle = useRef<HTMLButtonElement>(null);
  const wasFullscreen = useRef(false);
  const inspectorId = useId();
  const venueId = venue?.id;
  const layout = history.present;
  const changed = layout !== (saved.layout ?? blank);
  const editorOpen = editing && !readOnly;
  const sectionId =
    selection?.kind === 'section'
      ? selection.id
      : selection?.kind === 'seat'
        ? selection.sectionId
        : undefined;
  const section = layout.sections.find((entry) => entry.id === sectionId);
  const shapeIndex = selection?.kind === 'shape' ? selection.index : -1;
  const shape = layout.shapes[shapeIndex];
  const seatId = selection?.kind === 'seat' ? selection.id : undefined;
  const selectedRow = seatId
    ? section?.rows.find((row) => row.seats.some((seat) => seat.id === seatId))
    : undefined;
  const selectedSeat = selectedRow?.seats.find((seat) => seat.id === seatId);
  const totalSeats = countSeats(layout);
  const needsPlacement = tool === 'rectangle' || tool === 'polygon' || tool === 'arc';
  const smooth = tool === 'polygon' && shapeMode === 'curve';
  const multiple = group.length > 1;
  const single: ObjectRef | null = group.length === 1 ? group[0] : null;
  const smoothBlocked = single ? refPoints(layout, single).length > maxSmoothPoints : false;
  const hasSelection = Boolean(selectedSeat || group.length);
  const arc = section && !selectedSeat && !multiple ? inferArcSpec(section.points) : null;

  useEffect(() => {
    onDirtyChange(changed);
  }, [changed, onDirtyChange]);

  useEffect(() => {
    if (!venueId) return;
    const controller = new AbortController();
    listLayoutTemplates(venueId, controller.signal)
      .then((available) => {
        if (!controller.signal.aborted)
          setTemplates(
            available.filter((entry) => entry.venueSpaceId === performance.venueSpaceId),
          );
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [performance.venueSpaceId, venueId]);

  useEffect(() => {
    const url = layout.backgroundUrl;
    if (!url?.startsWith('/api/organizer/manage/v2/performances/')) return;
    const controller = new AbortController();
    let objectUrl: string | undefined;
    readDraftImage(url, controller.signal)
      .then((blob) => {
        if (!controller.signal.aborted) {
          objectUrl = URL.createObjectURL(blob);
          setImage(objectUrl);
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setImage(null);
    };
  }, [layout.backgroundUrl]);

  useEffect(() => {
    if (!fullscreen) return;
    const syncNativeExit = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', syncNativeExit);
    // Without the keyboard lock the browser keeps Escape for itself; this covers focus outside the editor.
    const escapeOutside = (event: globalThis.KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !root.current?.contains(document.activeElement)
      )
        exitFullscreen();
    };
    document.addEventListener('keydown', escapeOutside);
    const html = document.documentElement;
    const previous = [
      document.body.style.overflow,
      html.style.overflow,
      html.style.scrollbarGutter,
    ];
    document.body.style.overflow = 'hidden';
    html.style.overflow = 'hidden';
    html.style.scrollbarGutter = 'auto';
    root.current
      ?.querySelector<SVGSVGElement>('[data-layout-canvas]')
      ?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('fullscreenchange', syncNativeExit);
      document.removeEventListener('keydown', escapeOutside);
      keyboardLock()?.unlock?.();
      [document.body.style.overflow, html.style.overflow, html.style.scrollbarGutter] = previous;
    };
  }, [fullscreen]);

  useEffect(() => {
    if (wasFullscreen.current && !fullscreen) fullscreenToggle.current?.focus();
    wasFullscreen.current = fullscreen;
  }, [fullscreen]);

  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  function enterFullscreen() {
    setFullscreen(true);
    if (window.matchMedia?.('(max-width: 1080px)').matches) setPanelOpen(false);
    // The whole page goes full screen so menus that render outside the editor stay visible.
    void document.documentElement
      .requestFullscreen?.()
      .then(() => keyboardLock()?.lock?.(['Escape']))
      .catch(() => undefined);
  }

  function exitFullscreen() {
    setFullscreen(false);
    keyboardLock()?.unlock?.();
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }

  function update(next: DraftLayout) {
    if (next === layout) return;
    // Snapshots of big maps are costly, so they keep fewer steps.
    const depth = countSeats(next) > largeLayoutSeats ? largeHistoryLimit : historyLimit;
    setHistory((current) => ({
      past: [...current.past.slice(-(depth - 1)), current.present],
      present: next,
      future: [],
    }));
    setError('');
    setStatus('');
  }

  function undo() {
    if (busy || !history.past.length) return;
    setHistory(({ past, present, future }) => ({
      past: past.slice(0, -1),
      present: past[past.length - 1],
      future: [present, ...future],
    }));
    chooseSelection(null);
    setTool('select');
    setError('');
    setStatus(t('performance-layout:undone'));
  }

  function redo() {
    if (busy || !history.future.length) return;
    setHistory(({ past, present, future }) => ({
      past: [...past, present],
      present: future[0],
      future: future.slice(1),
    }));
    chooseSelection(null);
    setTool('select');
    setError('');
    setStatus(t('performance-layout:redone'));
  }

  function updateSection(updated: MapSection) {
    update({
      ...layout,
      sections: layout.sections.map((entry) => (entry.id === updated.id ? updated : entry)),
    });
  }

  const chooseSelection = useCallback((next: MapCanvasSelection) => {
    setSelection(next);
    setGroup(selectionRef(next) ? [selectionRef(next)!] : []);
    setError('');
  }, []);

  const chooseGroup = useCallback((refs: ObjectRef[]) => {
    setGroup(refs);
    setSelection(refs.length === 1 ? refs[0] : null);
    setError('');
  }, []);

  function arcOutline(points: Point[]) {
    const fitted = fitArcToMap(arcFromDrag(points[0], points[1]), layout.width, layout.height);
    return fitted ? arcSectionPolygon(fitted) : null;
  }

  function createObject(drawn: Point[]) {
    const points = tool === 'arc' ? arcOutline(drawn) : drawn;
    if (!points || !isSimpleMapPolygon(points)) {
      setError(t('performance-layout:invalidOutline'));
      return;
    }
    const isSection = kind === 'GA' || kind === 'ASSIGNED';
    const objects = isSection ? layout.sections : layout.shapes;
    if (objects.length >= 500) {
      setError(t('performance-layout:tooManyObjects'));
      return;
    }
    if (isSection && layout.sections.some((entry) => mapPolygonsOverlap(points, entry.points))) {
      setError(t('performance-layout:overlap'));
      return;
    }

    const base = t(objectTools.find((entry) => entry.kind === kind)!.label);
    const label = nextLabel(objects, base);
    if (isSection) {
      const id = key();
      update({
        ...layout,
        sections: [
          ...layout.sections,
          { id, label, kind, code: nextSectionCode(layout.sections, label), points, rows: [] },
        ],
      });
      chooseSelection({ kind: 'section', id });
    } else {
      update({ ...layout, shapes: [...layout.shapes, { kind, label, points }] });
      chooseSelection({ kind: 'shape', index: layout.shapes.length });
    }
    setTool('select');
    setStatus(t('performance-layout:objectAdded', { name: label }));
  }

  function addAtAvailableSpace() {
    if (tool === 'arc') {
      const radius = Math.min(layout.height * 0.8, layout.width * 0.4);
      const center = { x: layout.width / 2, y: layout.height * 0.92 };
      createObject([center, { x: center.x - radius * 0.7, y: center.y - radius * 0.7 }]);
      return;
    }
    const width = layout.width * (kind === 'AISLE' ? 0.1 : kind === 'STAGE' ? 0.28 : 0.24);
    const height = layout.height * (kind === 'STAGE' ? 0.12 : kind === 'AISLE' ? 0.34 : 0.3);
    const position = availableSpace(layout, width, height);
    if (position)
      createObject(rectanglePoints(position, { x: position.x + width, y: position.y + height }));
    else setError(t('performance-layout:noSpace'));
  }

  function addRow(points: Point[]) {
    if (!section || section.kind !== 'ASSIGNED' || section.rows.length >= 1000) return;
    const count = Number(rowSeats);
    const first = Number(rowFirst);
    if (
      !Number.isInteger(first) ||
      first < 1 ||
      !Number.isSafeInteger(first + count - 1) ||
      totalSeats + count > maximumLayoutSeats
    ) {
      setError(t('performance-layout:invalidGrid'));
      return;
    }
    try {
      const curve =
        (Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) * rowCurve) / 100;
      const coordinates = seatsAlongRow(points[0], points[1], count, curve);
      if (coordinates.some((point) => !pointInMapPolygon(point, section.points))) {
        setError(t('performance-layout:rowOutside'));
        return;
      }
      const label = nextRowLabel(section.rows);
      const seats: Seat[] = coordinates.map((point, index) => ({
        ...point,
        id: key(),
        label: String(first + index),
        accessible: false,
        restrictedView: false,
        blocked: false,
        segment: label,
        position: index + 1,
      }));
      updateSection({
        ...section,
        rows: [...section.rows, { id: key(), code: label, label, seats }],
      });
      setStatus(t('performance-layout:rowAdded', { name: label, count }));
    } catch {
      setError(t('performance-layout:invalidGrid'));
    }
  }

  function addSeatGrid(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    if (!section || section.kind !== 'ASSIGNED' || section.rows.length) return;
    const rows = Number(gridRows);
    const seats = Number(gridSeats);
    if (totalSeats + rows * seats > maximumLayoutSeats) {
      setError(t('performance-layout:seatLimit'));
      return;
    }
    try {
      const settings = {
        rows,
        seats,
        firstSeat: Number(firstSeat),
        aisle: aisle && seats > 1,
      };
      const arcShape = inferArcSpec(section.points);
      const generated = arcShape
        ? generateArcSeatGrid(arcShape, section.points, settings)
        : generateSeatGrid(section.points, settings);
      const labels: MapSection['rows'] = [];
      for (const row of generated) {
        const label = nextRowLabel(labels);
        labels.push({
          id: key(),
          code: label,
          label,
          seats: row.map(({ segmentSuffix, ...seat }) => ({
            ...seat,
            id: key(),
            segment: label + segmentSuffix,
            accessible: false,
            blocked: false,
            restrictedView: false,
          })),
        });
      }
      updateSection({ ...section, rows: labels });
      setStatus(t('performance-layout:gridAdded', { rows, seats: rows * seats }));
    } catch {
      setError(t('performance-layout:invalidGrid'));
    }
  }

  function duplicateSelection() {
    if (selectedSeat || busy || !group.length) return;
    const sectionRefs = group.filter((ref) => ref.kind === 'section');
    const shapeRefs = group.filter((ref) => ref.kind === 'shape');
    if (
      layout.sections.length + sectionRefs.length > 500 ||
      layout.shapes.length + shapeRefs.length > 500
    ) {
      setError(t('performance-layout:tooManyObjects'));
      return;
    }
    const copied = sectionRefs.reduce(
      (total, ref) =>
        total + countSectionSeats(layout.sections.find(({ id }) => id === ref.id) ?? { rows: [] }),
      0,
    );
    if (totalSeats + copied > maximumLayoutSeats) {
      setError(t('performance-layout:seatLimit'));
      return;
    }
    const bounds = refsBounds(layout, group);
    if (!bounds) return;
    const box = {
      x: bounds.minX,
      y: bounds.minY,
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY,
    };
    const placement = availableSpace(layout, box.width, box.height, box);
    if (!placement) {
      setError(t('performance-layout:noSpace'));
      return;
    }
    const move = ({ x, y }: Point) => ({
      x: x + placement.x - box.x,
      y: y + placement.y - box.y,
    });
    const sections = [...layout.sections];
    const shapes = [...layout.shapes];
    const created: ObjectRef[] = [];
    let name = '';
    for (const ref of group) {
      if (ref.kind === 'section') {
        const original = layout.sections.find(({ id }) => id === ref.id);
        if (!original) continue;
        const id = key();
        const label = nextLabel(sections, original.label);
        name = label;
        sections.push({
          ...original,
          id,
          label,
          code: nextSectionCode(sections, label),
          points: original.points.map(move),
          rows: original.rows.map((row) => ({
            ...row,
            id: key(),
            seats: row.seats.map((seat) => ({ ...seat, ...move(seat), id: key() })),
          })),
        });
        created.push({ kind: 'section', id });
      } else if (layout.shapes[ref.index]) {
        const original = layout.shapes[ref.index];
        const label = nextLabel(shapes, original.label);
        name = label;
        shapes.push({ ...original, label, points: original.points.map(move) });
        created.push({ kind: 'shape', index: shapes.length - 1 });
      }
    }
    update({ ...layout, sections, shapes });
    chooseGroup(created);
    setStatus(
      created.length === 1
        ? t('performance-layout:objectAdded', { name })
        : t('performance-layout:objectsAdded', { count: created.length }),
    );
  }

  function removeSelection() {
    if (busy) return;
    if (section && selectedSeat) {
      updateSection({
        ...section,
        rows: section.rows
          .map((row) => ({
            ...row,
            seats: row.seats.filter((seat) => seat.id !== selectedSeat.id),
          }))
          .filter((row) => row.seats.length > 0),
      });
      chooseSelection({ kind: 'section', id: section.id });
    } else if (group.length) {
      const hasSeats = group.some(
        (ref) =>
          ref.kind === 'section' && layout.sections.find(({ id }) => id === ref.id)?.rows.length,
      );
      const remove = () => {
        update(deleteRefs(layout, group));
        chooseSelection(null);
        setStatus(t('performance-layout:objectRemoved'));
      };
      if (hasSeats) void askConfirm(t('performances:removeSection')).then((ok) => ok && remove());
      else remove();
      return;
    } else return;
    setStatus(t('performance-layout:objectRemoved'));
  }

  function editName(label: string) {
    const trimmed = label.trim();
    if (!trimmed.length) {
      setError(t('performance-layout:nameRequired'));
      return;
    }
    if (section && selectedSeat) {
      if (
        selectedRow?.seats.some((seat) => seat.id !== selectedSeat.id && seat.label === trimmed)
      ) {
        setError(t('performance-layout:duplicateSeatLabel'));
        return;
      }
      editSeat({ label: trimmed });
    } else if (section) updateSection({ ...section, label: trimmed });
    else if (shape)
      update({
        ...layout,
        shapes: layout.shapes.map((entry, index) =>
          index === shapeIndex ? { ...entry, label: trimmed } : entry,
        ),
      });
  }

  function editSeat(patch: Partial<Seat>) {
    if (!section || !selectedSeat) return;
    updateSection({
      ...section,
      rows: section.rows.map((row) =>
        row.id !== selectedRow?.id
          ? row
          : {
              ...row,
              seats: row.seats.map((seat) =>
                seat.id === selectedSeat.id ? { ...seat, ...patch } : seat,
              ),
            },
      ),
    });
  }

  function applyGeometry(next: DraftLayout) {
    if (next === layout) {
      setStatus('');
      setError(t('performance-layout:moveBlocked'));
    } else update(next);
  }

  function editArc(submit: FormEvent<HTMLFormElement>) {
    submit.preventDefault();
    if (!section || !arc) return;
    const data = new FormData(submit.currentTarget);
    const next: ArcSpec = {
      ...arc,
      innerRadius: Number(data.get('inner')),
      outerRadius: Number(data.get('outer')),
      startAngle: radians(Number(data.get('start'))),
      sweep: radians(Number(data.get('sweep'))),
    };
    applyGeometry(reshapeArcSection(layout, section.id, next));
  }

  function turnSelection(amount: number) {
    if (!group.length) return;
    applyGeometry(rotateRefs(layout, group, amount));
  }

  function handleShortcuts(event: KeyboardEvent<HTMLElement>) {
    const target = event.target instanceof Element ? event.target : null;
    if (
      event.key === 'Escape' &&
      !event.defaultPrevented &&
      !target?.closest('[aria-expanded="true"]')
    ) {
      if (editorOpen && tool !== 'select') setTool('select');
      else if (fullscreen) exitFullscreen();
      return;
    }
    if (fullscreen && event.key === 'Tab' && root.current) {
      const items = [...root.current.querySelectorAll<HTMLElement>(focusable)].filter(
        (item) => item.offsetParent !== null || getComputedStyle(item).position === 'fixed',
      );
      const first = items[0];
      const last = items[items.length - 1];
      if (first && last) {
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (!editorOpen || busy || target?.closest('input,textarea,select,[contenteditable]')) return;
    const onCanvas = Boolean(target?.closest('[data-layout-canvas]'));
    if ((event.key === 'Delete' || event.key === 'Backspace') && onCanvas && hasSelection) {
      event.preventDefault();
      removeSelection();
      return;
    }
    if (!(event.ctrlKey || event.metaKey)) return;
    const letter = event.key.toLowerCase();
    if (letter === 'z' || letter === 'y') {
      event.preventDefault();
      if (letter === 'y' || event.shiftKey) redo();
      else undo();
    } else if (letter === 'd' && group.length && !selectedSeat) {
      event.preventDefault();
      duplicateSelection();
    } else if (letter === 'a' && onCanvas) {
      event.preventDefault();
      chooseGroup(allRefs(layout));
    }
  }

  async function importSeats(file: File) {
    await runOperation(
      async () => {
        if (file.size > 5 * 1024 * 1024) throw new SeatCsvError(1, undefined, 'limit');
        const entries = readSeatCsv(await file.text());
        const next = structuredClone(layout);
        const sections = new Map(next.sections.map((entry) => [entry.code, entry]));
        const rowIndex = new Map(
          next.sections.map((entry) => [
            entry.id,
            new Map(
              entry.rows.map((row) => [
                row.code,
                { row, labels: new Set(row.seats.map((seat) => seat.label)) },
              ]),
            ),
          ]),
        );
        for (const [index, entry] of entries.entries()) {
          const target = sections.get(entry.section);
          if (!target || target.kind !== 'ASSIGNED')
            throw new SeatCsvError(index + 2, 'section', 'section');
          if (!pointInMapPolygon(entry, target.points))
            throw new SeatCsvError(index + 2, 'x', 'outside');
          if (totalSeats + index >= maximumLayoutSeats)
            throw new SeatCsvError(index + 2, undefined, 'limit');
          const rows = rowIndex.get(target.id)!;
          let indexed = rows.get(entry.row);
          if (!indexed) {
            if (target.rows.length >= 1000 || entry.row.length > 100)
              throw new SeatCsvError(index + 2, 'row', 'limit');
            const row: MapSection['rows'][number] = {
              id: key(),
              code: entry.row,
              label: entry.row,
              seats: [],
            };
            target.rows.push(row);
            indexed = { row, labels: new Set() };
            rows.set(entry.row, indexed);
          }
          const { row, labels } = indexed;
          if (labels.has(entry.seat)) throw new SeatCsvError(index + 2, 'seat', 'duplicate');
          if (row.seats.length >= 1000 || entry.seat.length > 100)
            throw new SeatCsvError(index + 2, 'seat', 'limit');
          labels.add(entry.seat);
          row.seats.push({
            id: key(),
            x: entry.x,
            y: entry.y,
            label: entry.seat,
            accessible: false,
            restrictedView: false,
            blocked: false,
            segment: row.code,
            position: row.seats.length + 1,
          });
        }
        update(next);
        if (sources.current) sources.current.open = false;
        setStatus(t('performances:csvImported', { items: entries.length }));
      },
      (failure) =>
        failure instanceof SeatCsvError
          ? t(seatCsvProblemKey(failure), { line: failure.line, column: failure.column })
          : t('performance-layout:csvProblem_format', { line: '?' }),
    );
  }

  async function importSvg(file: File) {
    await runOperation(
      async () => {
        if (file.size > maxLayoutSvgBytes) throw new Error();
        const next = readLayoutSvg(await file.text());
        if (
          (changed || layout.sections.length || layout.shapes.length || layout.backgroundUrl) &&
          !(await askConfirm(t('performances:svgReplace')))
        )
          return;
        update(next);
        chooseSelection(next.sections.length ? { kind: 'section', id: next.sections[0].id } : null);
        setTool('select');
        setEditing(true);
        setCanvasRevision((value) => value + 1);
        if (sources.current) sources.current.open = false;
        setStatus(
          t('performances:svgImported', {
            sections: next.sections.length,
            seats: countSeats(next),
          }),
        );
      },
      () => t('performances:svgImportError'),
    );
  }

  function accept(next: LayoutDraft, resetCanvas = false) {
    setHistory({ past: [], present: next.layout ?? blank, future: [] });
    onSave(next);
    if (resetCanvas) {
      chooseSelection(null);
      setTool('select');
      setCanvasRevision((value) => value + 1);
      if (sources.current) sources.current.open = false;
    }
    setStatus(t('performances:saved'));
  }

  async function runOperation(
    action: () => Promise<void>,
    message = (failure: unknown) =>
      failure instanceof Error ? failure.message : t('performances:saveFailed'),
  ) {
    if (operationInProgress.current || readOnly) return;
    operationInProgress.current = true;
    setBusy(true);
    onBusyChange(true);
    setError('');
    setStatus('');
    try {
      await action();
    } catch (failure) {
      setError(message(failure));
    } finally {
      operationInProgress.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  async function submit(action: () => Promise<LayoutDraft>, resetCanvas = false) {
    await runOperation(async () => accept(await action(), resetCanvas));
  }

  async function saveTemplate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!venueId || changed) return;
    const form = event.currentTarget;
    const name = String(new FormData(form).get('templateName') ?? '').trim();
    if (!name) return;
    await runOperation(async () => {
      const template = await createLayoutTemplate(venueId, performance.venueSpaceId, name, layout);
      setTemplates((current) => [...current, template]);
      setTemplateId(template.id);
      form.reset();
      setStatus(t('performance-layout:templateSaved'));
    });
  }

  const template = templates.find((entry) => entry.id === templateId);
  const sourceControls = (
    <details className="layout-editor-sources" ref={sources}>
      <summary>
        <ArrowDownToLine size={17} aria-hidden />
        {t('performance-layout:sources')}
      </summary>
      <div className="layout-editor-source-grid">
        <label>
          <Layers size={17} aria-hidden />
          {t('performances:svgImport')}
          <small>{t('performance-layout:svgSourceHelp')}</small>
          <input
            type="file"
            accept=".svg,image/svg+xml"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importSvg(file);
              event.target.value = '';
            }}
          />
        </label>
        <div className="layout-editor-format">
          <Button
            type="button"
            onClick={() => downloadTextFile(sampleSvgFileName, layoutSvgSample(), 'image/svg+xml')}
            icon={<ArrowDownToLine size={16} aria-hidden />}
          >
            {t('performance-layout:downloadSvgSample')}
          </Button>
          <details>
            <summary>{t('performance-layout:fileFormat')}</summary>
            <p>{t('performance-layout:svgFormatBody')}</p>
          </details>
        </div>
        <label>
          <ImagePlus size={17} aria-hidden />
          {t('performances:background')}
          <small>{t('performance-layout:backgroundHelp')}</small>
          <input
            type="file"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file)
                void submit(async () => {
                  const current =
                    changed || !saved.version
                      ? await saveLayout(performance.id, saved.version, layout)
                      : saved;
                  if (current !== saved) accept(current);
                  return uploadLayoutBackground(performance.id, current.version, file);
                });
              event.target.value = '';
            }}
          />
        </label>
        {layout.sections.some((area) => area.kind === 'ASSIGNED') && (
          <>
            <label>
              {t('performances:importCsv')}
              <small>
                {t('performance-layout:csvSourceHelp', {
                  codes: layout.sections
                    .filter((area) => area.kind === 'ASSIGNED')
                    .slice(0, 5)
                    .map((area) => area.code)
                    .join(', '),
                })}
              </small>
              <input
                type="file"
                accept=".csv,text/csv"
                disabled={busy}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void importSeats(file);
                  event.target.value = '';
                }}
              />
            </label>
            <div className="layout-editor-format">
              <Button
                type="button"
                onClick={() => downloadTextFile(sampleCsvFileName, seatCsvSample(), 'text/csv')}
                icon={<ArrowDownToLine size={16} aria-hidden />}
              >
                {t('performance-layout:downloadCsvSample')}
              </Button>
              <details>
                <summary>{t('performance-layout:fileFormat')}</summary>
                <p>{t('performance-layout:csvFormatBody')}</p>
              </details>
            </div>
          </>
        )}
        {templates.length > 0 && (
          <div>
            <label>
              {t('performances:template')}
              <WorkspaceSelect
                label={t('performances:template')}
                value={templateId}
                disabled={busy}
                onChange={setTemplateId}
                options={[
                  { value: '', label: t('performances:chooseTemplate') },
                  ...templates.map(({ id, name }) => ({ value: id, label: name })),
                ]}
              />
            </label>
            <Button
              type="button"
              disabled={busy || !template}
              onClick={() => {
                if (!template) return;
                const copy = () =>
                  void submit(
                    () => copyLayoutTemplate(performance.id, template, saved.version),
                    true,
                  );
                if (changed)
                  void askConfirm(t('performances:discardChanges')).then((ok) => ok && copy());
                else copy();
              }}
            >
              {t('performances:copyTemplate')}
            </Button>
          </div>
        )}
        {venueId && saved.layout?.sections.length ? (
          <form onSubmit={(event) => void saveTemplate(event)}>
            <label>
              {t('performances:templateName')}
              <input name="templateName" maxLength={120} required disabled={busy || changed} />
            </label>
            <Button type="submit" disabled={busy || changed}>
              {t('performances:saveTemplate')}
            </Button>
          </form>
        ) : null}
      </div>
      <Button
        type="button"
        disabled={busy || !saved.version}
        onClick={() => {
          const reload = () => void submit(() => readLayoutDraft(performance.id), true);
          if (changed)
            void askConfirm(t('performances:discardChanges')).then((ok) => ok && reload());
          else reload();
        }}
      >
        {t('performances:reloadDraft')}
      </Button>
    </details>
  );

  const objectName = selectedSeat?.label ?? section?.label ?? shape?.label;
  const currentKind = objectTools.find((entry) => entry.kind === kind)!;
  const heading = t(editorOpen ? 'performance-layout:editorHeading' : 'performances:layout');
  const selectedObject = section ?? shape;
  const kindLabel = section
    ? t(section.kind === 'GA' ? 'performance-layout:standing' : 'performance-layout:seating')
    : shape
      ? t(
          objectTools.find((entry) => entry.kind === shape.kind)?.label ??
            'performance-layout:landmark',
        )
      : '';
  const details = (
    <aside className="layout-editor-inspector" aria-labelledby={inspectorId}>
      <h3 id={inspectorId}>{t('performance-layout:properties')}</h3>
      {needsPlacement ? (
        <section className="layout-editor-block">
          <h4>{t(currentKind.label)}</h4>
          <p>{t(`performance-layout:placeHelp_${tool}`)}</p>
          <Button type="button" disabled={busy} onClick={addAtAvailableSpace}>
            {t(
              tool === 'arc'
                ? 'performance-layout:addArcDefault'
                : 'performance-layout:addAtAvailableSpace',
            )}
          </Button>
        </section>
      ) : multiple ? (
        <section className="layout-editor-block">
          <h4>{t('performance-layout:selectedCount', { count: group.length })}</h4>
          <div className="layout-editor-block-title">{t('performance-layout:arrange')}</div>
          <div
            className="layout-editor-icon-row"
            role="group"
            aria-label={t('performance-layout:align')}
          >
            {alignTools.map(({ mode, icon, label }) => (
              <ToolButton
                key={mode}
                icon={icon}
                label={t(label)}
                disabled={busy}
                onClick={() => applyGeometry(alignRefs(layout, group, mode))}
              />
            ))}
            <ToolButton
              icon={AlignHorizontalSpaceBetween}
              label={t('performance-layout:distributeHorizontally')}
              disabled={busy || group.length < 3}
              onClick={() => applyGeometry(distributeRefs(layout, group, 'x'))}
            />
            <ToolButton
              icon={AlignVerticalSpaceBetween}
              label={t('performance-layout:distributeVertically')}
              disabled={busy || group.length < 3}
              onClick={() => applyGeometry(distributeRefs(layout, group, 'y'))}
            />
          </div>
        </section>
      ) : objectName ? (
        <>
          <section className="layout-editor-block">
            <form
              className="layout-editor-rename"
              key={objectName + (section?.id ?? shapeIndex)}
              onSubmit={(event) => {
                event.preventDefault();
                editName(String(new FormData(event.currentTarget).get('label') ?? ''));
              }}
            >
              <label>
                {t(selectedSeat ? 'performance-layout:seatLabel' : 'performance-layout:objectName')}
                <input
                  name="label"
                  defaultValue={objectName}
                  required
                  maxLength={selectedSeat ? 100 : 200}
                  disabled={busy}
                />
              </label>
              <Button type="submit" disabled={busy}>
                {t('performance-layout:rename')}
              </Button>
            </form>
            {selectedObject && (
              <dl className="layout-editor-facts">
                <div>
                  <dt>{t('performance-layout:type')}</dt>
                  <dd>
                    {kindLabel}
                    {arc ? ` · ${t('performance-layout:arcShape')}` : ''}
                  </dd>
                </div>
              </dl>
            )}
          </section>
          {selectedSeat ? (
            <section className="layout-editor-block layout-editor-seat-flags">
              <p>{t('performances:seat', { row: selectedRow?.label, seat: selectedSeat.label })}</p>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selectedSeat.accessible}
                  onChange={(event) => editSeat({ accessible: event.target.checked })}
                />{' '}
                {t('performances:accessible')}
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selectedSeat.restrictedView}
                  onChange={(event) => editSeat({ restrictedView: event.target.checked })}
                />{' '}
                {t('performances:restrictedView')}
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={selectedSeat.blocked}
                  onChange={(event) => editSeat({ blocked: event.target.checked })}
                />{' '}
                {t('performances:blockedSeat')}
              </label>
              <Button
                type="button"
                disabled={busy || !section}
                onClick={() => {
                  if (section) chooseSelection({ kind: 'section', id: section.id });
                }}
              >
                {t('performance-layout:backToSection')}
              </Button>
            </section>
          ) : (
            <>
              {arc && section && (
                <form
                  className="layout-editor-block layout-editor-arc-form"
                  key={`${section.id}:${arc.innerRadius}:${arc.outerRadius}:${arc.startAngle}:${arc.sweep}`}
                  onSubmit={editArc}
                >
                  <h4>{t('performance-layout:arcTitle')}</h4>
                  <div className="layout-editor-number-fields">
                    <label>
                      {t('performance-layout:arcInner')}
                      <input
                        name="inner"
                        type="number"
                        min={0}
                        step="any"
                        defaultValue={Math.round(arc.innerRadius * 10) / 10}
                        disabled={busy}
                      />
                    </label>
                    <label>
                      {t('performance-layout:arcOuter')}
                      <input
                        name="outer"
                        type="number"
                        min={1}
                        step="any"
                        defaultValue={Math.round(arc.outerRadius * 10) / 10}
                        disabled={busy}
                      />
                    </label>
                    <label>
                      {t('performance-layout:arcStart')}
                      <input
                        name="start"
                        type="number"
                        step="any"
                        defaultValue={degrees(arc.startAngle)}
                        disabled={busy}
                      />
                    </label>
                    <label>
                      {t('performance-layout:arcSweep')}
                      <input
                        name="sweep"
                        type="number"
                        min={5}
                        max={330}
                        step="any"
                        defaultValue={degrees(arc.sweep)}
                        disabled={busy}
                      />
                    </label>
                  </div>
                  <small>{t('performance-layout:arcAngleHint')}</small>
                  <Button type="submit" disabled={busy}>
                    {t('performance-layout:arcApply')}
                  </Button>
                </form>
              )}
              {section?.kind === 'ASSIGNED' && (
                <section className="layout-editor-block">
                  <h4>{t('performance-layout:seatsHeading')}</h4>
                  {section.rows.length === 0 ? (
                    <form className="layout-editor-grid-form" onSubmit={addSeatGrid}>
                      <p>
                        {t(
                          arc
                            ? 'performance-layout:generateArcHelp'
                            : 'performance-layout:generateHelp',
                        )}
                      </p>
                      <div className="layout-editor-number-fields">
                        <label>
                          {t('performance-layout:rows')}
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={gridRows}
                            required
                            onChange={(event) => setGridRows(event.target.value)}
                            disabled={busy}
                          />
                        </label>
                        <label>
                          {t('performance-layout:seatsPerRow')}
                          <input
                            type="number"
                            min={1}
                            max={1000}
                            value={gridSeats}
                            required
                            onChange={(event) => setGridSeats(event.target.value)}
                            disabled={busy}
                          />
                        </label>
                      </div>
                      <label>
                        {t('performances:firstSeat')}
                        <input
                          type="number"
                          min={1}
                          value={firstSeat}
                          required
                          onChange={(event) => setFirstSeat(event.target.value)}
                          disabled={busy}
                        />
                      </label>
                      <label className="layout-editor-checkbox">
                        <input
                          type="checkbox"
                          checked={aisle && Number(gridSeats) >= 2}
                          disabled={busy || Number(gridSeats) < 2}
                          onChange={(event) => setAisle(event.target.checked)}
                        />
                        {t('performance-layout:centerAisle')}
                      </label>
                      <Button
                        type="submit"
                        disabled={busy || Number(gridRows) < 1 || Number(gridSeats) < 1}
                        variant="primary"
                      >
                        {t('performance-layout:generateSeats', {
                          count: Number(gridRows) * Number(gridSeats),
                        })}
                      </Button>
                    </form>
                  ) : (
                    <SeatLookup
                      key={section.id}
                      section={section}
                      disabled={busy}
                      onSelect={(id) =>
                        chooseSelection({
                          kind: 'seat',
                          id,
                          sectionId: section.id,
                        })
                      }
                    />
                  )}
                  {section.rows.length < 1000 && (
                    <Button
                      type="button"
                      aria-pressed={tool === 'row'}
                      disabled={busy}
                      onClick={() => {
                        setError('');
                        setTool(tool === 'row' ? 'select' : 'row');
                      }}
                      icon={<Workflow size={17} aria-hidden />}
                    >
                      {t('performance-layout:drawRow')}
                    </Button>
                  )}
                </section>
              )}
            </>
          )}
        </>
      ) : (
        <p>
          {t(
            layout.sections.length || layout.shapes.length
              ? 'performance-layout:selectHelp'
              : 'performance-layout:emptyHelp',
          )}
        </p>
      )}
      {group.length > 0 && !selectedSeat && (
        <section className="layout-editor-block">
          <div className="layout-editor-block-title">{t('performance-layout:transform')}</div>
          <div className="layout-editor-turn">
            <label>
              {t('performance-layout:rotateBy')}
              <input
                type="number"
                min={-180}
                max={180}
                step={1}
                value={turnBy}
                disabled={busy}
                onChange={(event) => setTurnBy(event.target.value)}
              />
            </label>
            <Button
              type="button"
              disabled={busy || !Number.isFinite(Number(turnBy)) || Number(turnBy) === 0}
              onClick={() => turnSelection(Number(turnBy))}
              icon={<RotateCw size={16} aria-hidden />}
            >
              {t('performance-layout:rotate')}
            </Button>
          </div>
          {!multiple && (
            <>
              <Button
                type="button"
                disabled={busy || smoothBlocked}
                aria-describedby={smoothBlocked ? `${inspectorId}-smooth` : undefined}
                onClick={() => single && applyGeometry(smoothObject(layout, single))}
                icon={<Spline size={16} aria-hidden />}
              >
                {t('performance-layout:smoothOutline')}
              </Button>
              {smoothBlocked && (
                <p id={`${inspectorId}-smooth`} className="layout-editor-hint">
                  {t('performance-layout:smoothTooLarge', { max: maxSmoothPoints })}
                </p>
              )}
            </>
          )}
        </section>
      )}
      {layout.sections.length > 0 && (
        <section className="layout-editor-block" aria-labelledby={`${inspectorId}-zones`}>
          <h4 id={`${inspectorId}-zones`}>{t('performance-layout:zones')}</h4>
          <ul className="layout-editor-zone-list">
            {layout.sections.map((zone) => (
              <li key={zone.id}>
                <Button
                  type="button"
                  aria-pressed={section?.id === zone.id}
                  disabled={busy}
                  onClick={() => {
                    setTool('select');
                    chooseSelection({ kind: 'section', id: zone.id });
                    setFocusRequest((current) => ({
                      id: zone.id,
                      nonce: (current?.nonce ?? 0) + 1,
                    }));
                  }}
                >
                  <strong>{zone.label}</strong>
                  <span>
                    {zone.kind === 'GA'
                      ? t('performance-layout:zoneCapacityStanding')
                      : `${t('performance-layout:zoneSeated')} · ${t('performance-layout:zoneSeats', { count: countSectionSeats(zone) })}`}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="layout-editor-block">
        <label>
          {t('performance-layout:mapObjects')}
          <WorkspaceSelect
            label={t('performance-layout:mapObjects')}
            value={section ? section.id : shape ? 'shape-' + shapeIndex : ''}
            disabled={busy}
            onChange={(value) => {
              setTool('select');
              chooseSelection(
                value.startsWith('shape-')
                  ? { kind: 'shape', index: Number(value.slice(6)) }
                  : value
                    ? { kind: 'section', id: value }
                    : null,
              );
            }}
            options={[
              { value: '', label: t('performance-layout:chooseObject') },
              ...layout.sections.map(({ id, label }) => ({ value: id, label })),
              ...layout.shapes.map(({ label }, index) => ({ value: 'shape-' + index, label })),
            ]}
          />
        </label>
      </section>
      {fullscreen && sourceControls}
    </aside>
  );

  return (
    <section
      ref={root}
      className={'tb-card layout-editor' + (fullscreen ? ' is-fullscreen' : '')}
      data-padding="md"
      role={fullscreen ? 'dialog' : undefined}
      aria-modal={fullscreen || undefined}
      aria-label={t('performances:layout')}
      onKeyDown={handleShortcuts}
    >
      <header className="layout-editor-header">
        <div>
          <h2>{heading}</h2>
          <p>
            {t('performance-layout:totals', { areas: layout.sections.length, seats: totalSeats })}
          </p>
        </div>
        <div className="layout-editor-actions">
          {!readOnly && (
            <Button
              type="button"
              disabled={busy}
              onClick={() => {
                setEditing(!editing);
                setTool('select');
              }}
            >
              {t(editorOpen ? 'performances:previewLayout' : 'performances:editLayout')}
            </Button>
          )}
          <Button
            ref={fullscreenToggle}
            type="button"
            aria-pressed={fullscreen}
            icon={
              fullscreen ? <Minimize size={17} aria-hidden /> : <Maximize size={17} aria-hidden />
            }
            onClick={fullscreen ? exitFullscreen : enterFullscreen}
          >
            {t(fullscreen ? 'performance-layout:exitFullscreen' : 'performance-layout:fullscreen')}
          </Button>
          {!readOnly && (editorOpen || changed) && (
            <Button
              type="button"
              disabled={busy || !changed}
              onClick={() => void submit(() => saveLayout(performance.id, saved.version, layout))}
              variant="primary"
            >
              {t(busy ? 'performances:savingChanges' : 'performances:saveLayout')}
            </Button>
          )}
        </div>
      </header>
      {narrow && editorOpen && <Callout tone="info" title={t('performance-layout:narrowScreen')} />}
      {error && <Callout tone="danger" role="alert" title={error} />}
      {status && <Callout tone="success" role="status" title={status} />}
      {confirming && (
        <ConfirmDialog
          title={t('performances:confirmTitle')}
          description={confirming.description}
          confirmLabel={t('performances:confirmContinue')}
          onClose={() => {
            confirming.resolve(false);
            setConfirming(null);
          }}
          onConfirm={() => {
            confirming.resolve(true);
            setConfirming(null);
          }}
        />
      )}
      {editorOpen &&
        !saved.layout &&
        !layout.sections.length &&
        !layout.shapes.length &&
        !starterDismissed && (
          <PerformanceLayoutStarter
            templates={templates}
            disabled={busy}
            onTemplate={(chosen) =>
              void submit(() => copyLayoutTemplate(performance.id, chosen, saved.version), true)
            }
            onStarter={(starter, summary) => {
              update(starter);
              setStarterDismissed(true);
              setStatus(t('performance-layout:starterApplied', { seats: summary.seats }));
            }}
            onBlank={() => setStarterDismissed(true)}
            onAdmission={onUseAdmission}
          />
        )}
      {editorOpen && !fullscreen && sourceControls}
      {editorOpen && (
        <div
          className="layout-editor-toolbar"
          role="toolbar"
          aria-label={t('performance-layout:tools')}
        >
          <div className="layout-editor-tool-group">
            <ToolButton
              icon={MousePointer2}
              label={t('performance-layout:select')}
              pressed={tool === 'select'}
              disabled={busy}
              onClick={() => setTool('select')}
            />
            <ToolButton
              icon={Hand}
              label={t('performance-layout:pan')}
              shortcut={t('performance-layout:panShortcut')}
              pressed={tool === 'pan'}
              disabled={busy}
              onClick={() => setTool('pan')}
            />
          </div>
          <div
            className="layout-editor-tool-group"
            role="group"
            aria-label={t('performance-layout:addGroup')}
          >
            {objectTools.map(({ kind: id, icon, label }) => (
              <ToolButton
                key={id}
                icon={icon}
                label={t(label)}
                showLabel
                pressed={needsPlacement && kind === id}
                disabled={busy}
                onClick={() => {
                  setKind(id);
                  setTool(shapeMode === 'curve' ? 'polygon' : shapeMode);
                  setCanvasRevision((value) => value + 1);
                  setError('');
                }}
              />
            ))}
          </div>
          <div
            className="layout-editor-tool-group"
            role="group"
            aria-label={t('performance-layout:editGroup')}
          >
            <ToolButton
              icon={Copy}
              label={t('performance-layout:duplicate')}
              shortcut="Ctrl+D"
              disabled={busy || !group.length || Boolean(selectedSeat)}
              onClick={duplicateSelection}
            />
            <ToolButton
              icon={RotateCcw}
              label={t('performance-layout:rotateLeft')}
              disabled={busy || !group.length || Boolean(selectedSeat)}
              onClick={() => turnSelection(-15)}
            />
            <ToolButton
              icon={RotateCw}
              label={t('performance-layout:rotateRight')}
              disabled={busy || !group.length || Boolean(selectedSeat)}
              onClick={() => turnSelection(15)}
            />
            <ToolButton
              icon={SquareDashed}
              label={t('performance-layout:selectAll')}
              shortcut="Ctrl+A"
              disabled={busy || !(layout.sections.length + layout.shapes.length)}
              onClick={() => {
                setTool('select');
                chooseGroup(allRefs(layout));
              }}
            />
            <ToolButton
              icon={Trash2}
              label={t(selectedSeat ? 'performance-layout:removeSeat' : 'performances:remove')}
              shortcut="Del"
              disabled={busy || !hasSelection}
              onClick={removeSelection}
            />
          </div>
          <div
            className="layout-editor-tool-group"
            role="group"
            aria-label={t('performance-layout:historyGroup')}
          >
            <ToolButton
              icon={Undo2}
              label={t('performance-layout:undo')}
              shortcut="Ctrl+Z"
              disabled={busy || !history.past.length}
              onClick={undo}
            />
            <ToolButton
              icon={Redo2}
              label={t('performance-layout:redo')}
              shortcut="Ctrl+Shift+Z"
              disabled={busy || !history.future.length}
              onClick={redo}
            />
          </div>
          <div
            className="layout-editor-tool-group layout-editor-tool-end"
            role="group"
            aria-label={t('performance-layout:viewGroup')}
          >
            <ToolButton
              icon={Grid3x3}
              label={t('performance-layout:snap')}
              pressed={snap}
              onClick={() => setSnap(!snap)}
            />
            <ToolButton
              icon={panelOpen ? PanelRightClose : PanelRightOpen}
              label={t(
                panelOpen
                  ? 'performance-layout:hideProperties'
                  : 'performance-layout:showProperties',
              )}
              pressed={panelOpen}
              onClick={() => setPanelOpen(!panelOpen)}
            />
          </div>
        </div>
      )}
      {editorOpen && needsPlacement && (
        <div
          className="layout-editor-outline"
          role="group"
          aria-label={t('performance-layout:outline')}
        >
          {outlineModes.map(({ mode, icon, label }) => (
            <ToolButton
              key={mode}
              icon={icon}
              label={t(label)}
              showLabel
              pressed={shapeMode === mode}
              disabled={busy}
              onClick={() => {
                setShapeMode(mode);
                setTool(mode === 'curve' ? 'polygon' : mode);
              }}
            />
          ))}
        </div>
      )}
      {editorOpen && tool === 'row' && section && (
        <div
          className="layout-editor-outline layout-editor-row-options"
          role="group"
          aria-label={t('performance-layout:rowOptions', { name: nextRowLabel(section.rows) })}
        >
          <strong>
            {t('performance-layout:rowOptions', { name: nextRowLabel(section.rows) })}
          </strong>
          <label>
            {t('performances:seatCount')}
            <input
              type="number"
              min={1}
              max={1000}
              value={rowSeats}
              disabled={busy}
              onChange={(event) => setRowSeats(event.target.value)}
            />
          </label>
          <label>
            {t('performances:firstSeat')}
            <input
              type="number"
              min={1}
              value={rowFirst}
              disabled={busy}
              onChange={(event) => setRowFirst(event.target.value)}
            />
          </label>
          <label className="layout-editor-curve">
            <span>
              {t('performance-layout:rowCurve')} <strong>{`${rowCurve}%`}</strong>
            </span>
            <input
              type="range"
              min={-35}
              max={35}
              value={rowCurve}
              disabled={busy}
              onChange={(event) => setRowCurve(Number(event.target.value))}
            />
          </label>
        </div>
      )}
      <div
        className={
          'layout-editor-main' +
          (editorOpen ? ' is-editing' : '') +
          (editorOpen && !panelOpen ? ' is-panel-closed' : '')
        }
      >
        <PerformanceMapCanvas
          layout={layout}
          image={image}
          tool={editorOpen ? tool : 'select'}
          selection={selection}
          group={group}
          readOnly={!editorOpen}
          disabled={busy}
          resetKey={canvasRevision}
          focusRequest={focusRequest}
          snap={snap}
          smooth={smooth}
          rowCurve={rowCurve}
          rowSeats={Number(rowSeats)}
          fill={editorOpen || fullscreen}
          fullscreen={fullscreen}
          onSelect={chooseSelection}
          onGroupChange={chooseGroup}
          onDraw={(points) => (tool === 'row' ? addRow(points) : createObject(points))}
          onMove={(target, delta) => applyGeometry(moveMapSelection(layout, target, delta))}
          onMoveGroup={(refs, delta) => applyGeometry(moveRefs(layout, refs, delta))}
          onResize={(target, corner) => applyGeometry(resizeMapSelection(layout, target, corner))}
          onReshape={(target, handle, point) =>
            applyGeometry(applyOutlineHandle(layout, target, handle, point))
          }
        />
        {editorOpen && panelOpen && details}
      </div>
    </section>
  );
}

function SeatLookup({
  section,
  disabled,
  onSelect,
}: {
  section: MapSection;
  disabled: boolean;
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [rowId, setRowId] = useState('');
  const row = section.rows.find((entry) => entry.id === rowId);
  return (
    <div className="layout-editor-seat-lookup">
      <p>
        {t('performance-layout:sectionTotals', {
          rows: section.rows.length,
          seats: countSectionSeats(section),
        })}
      </p>
      <label>
        {t('performance-layout:chooseRow')}
        <WorkspaceSelect
          label={t('performance-layout:chooseRow')}
          value={rowId}
          disabled={disabled}
          onChange={setRowId}
          options={[
            { value: '', label: t('performance-layout:chooseRow') },
            ...section.rows.map(({ id, label }) => ({ value: id, label })),
          ]}
        />
      </label>
      {row && (
        <label>
          {t('performances:editSeat')}
          <WorkspaceSelect
            label={t('performances:editSeat')}
            value=""
            disabled={disabled}
            onChange={onSelect}
            placeholder={t('performances:editSeat')}
            options={row.seats.map(({ id, label }) => ({ value: id, label }))}
          />
        </label>
      )}
    </div>
  );
}

function nextLabel(objects: { label: string }[], base: string) {
  const used = new Set(objects.map(({ label }) => label));
  if (!used.has(base)) return base;
  let suffix = 2;
  const prefix = base.slice(0, 190);
  while (used.has(`${prefix} ${suffix}`)) suffix++;
  return `${prefix} ${suffix}`;
}

function availableSpace(layout: DraftLayout, width: number, height: number, near?: Point) {
  const padding = Math.min(layout.width, layout.height) / 40;
  const objects = [...layout.sections, ...layout.shapes];
  const available = (point: Point) => {
    if (
      point.x < 0 ||
      point.y < 0 ||
      point.x + width > layout.width ||
      point.y + height > layout.height
    )
      return false;
    const outline = rectanglePoints(point, { x: point.x + width, y: point.y + height });
    return !objects.some((item) => mapPolygonsOverlap(item.points, outline));
  };
  const center = { x: (layout.width - width) / 2, y: (layout.height - height) / 2 };
  const candidates = near
    ? [
        { x: near.x + width + padding, y: near.y },
        { x: near.x, y: near.y + height + padding },
        { x: near.x - width - padding, y: near.y },
        { x: near.x, y: near.y - height - padding },
      ]
    : [center];
  const preferred = candidates.find(available);
  if (preferred) return preferred;
  for (let row = 0; row <= 8; row++) {
    for (let column = 0; column <= 8; column++) {
      const point = {
        x: ((layout.width - width) * column) / 8,
        y: ((layout.height - height) * row) / 8,
      };
      if (available(point)) return point;
    }
  }
}

function countSectionSeats(section: Pick<MapSection, 'rows'>) {
  return section.rows.reduce((total, row) => total + row.seats.length, 0);
}

function countSeats(layout: DraftLayout) {
  return layout.sections.reduce((total, section) => total + countSectionSeats(section), 0);
}

/** True below 1024px, where the map editor is cramped and the zone list is the better route. */
function useNarrowViewport() {
  const query = '(max-width: 1023px)';
  const [narrow, setNarrow] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const update = () => setNarrow(list.matches);
    update();
    list.addEventListener?.('change', update);
    return () => list.removeEventListener?.('change', update);
  }, []);
  return narrow;
}
