import {
  Armchair,
  Banknote,
  ClipboardCheck,
  Download,
  Grid2x2,
  LifeBuoy,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Ticket,
  Trash2,
  Users,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkspaceSelect } from '../../components/WorkspaceSelect';
import {
  AccessState,
  AuthCard,
  Badge,
  BarChart,
  Button,
  ButtonLink,
  BuyerState,
  Callout,
  Card,
  ConfirmDialog,
  CopyableId,
  CountBadge,
  DataTable,
  DescriptionList,
  Dialog,
  DisplayPreferences,
  EmptyState,
  Field,
  FilterBar,
  IconButton,
  IconTile,
  KeyValueList,
  KpiCard,
  LifecycleBadge,
  List,
  ListItem,
  Menu,
  MeterBar,
  OptionCardGroup,
  Mono,
  OrderSummary,
  PosterFallback,
  ResultPanel,
  StickyActionBar,
  TicketPass,
  Page,
  PageHeader,
  SalesBadge,
  SegmentedControl,
  SetupChecklist,
  StackedBar,
  StatTile,
  Stepper,
  Tabs,
  TextArea,
  TextInput,
  Thumbnail,
  Timeline,
  lifecycleStatuses,
  salesStatuses,
  type BadgeTone,
  type DataTableColumn,
} from '../../components/ui';
import { formatCompactMoney, formatMoney } from '../../data/formatters';
import { formatLanguage } from '../../i18n';
import './DesignSystemPage.css';

const colorTokens = [
  'primary',
  'on-primary',
  'primary-container',
  'on-primary-container',
  'secondary',
  'secondary-container',
  'tertiary',
  'tertiary-container',
  'error',
  'error-container',
  'success',
  'success-container',
  'warning',
  'warning-container',
  'surface',
  'surface-container-lowest',
  'surface-container-low',
  'surface-container',
  'surface-container-high',
  'on-surface',
  'on-surface-variant',
  'outline',
  'outline-variant',
  'inverse-surface',
  'fill-faint',
  'fill-subtle',
  'fill-muted',
  'fill-strong',
  'selected-bg',
  'chart-primary',
  'divider',
  'table-header-bg',
  'card-border',
  'inset-bg',
  'accent-green',
  'accent-green-container',
  'accent-orange',
  'accent-orange-container',
  'accent-teal',
  'accent-teal-container',
  'accent-violet',
  'accent-violet-container',
  'accent-blue',
  'accent-blue-container',
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
  'chart-olive',
  'chart-olive-soft',
  'chart-coral',
  'chart-coral-soft',
  'chart-amber',
  'chart-track',
];
const typeTokens = [
  'display-lg',
  'headline-lg',
  'headline-md',
  'title-md',
  'body-md',
  'body-sm',
  'label-lg',
  'label-md',
  'label-sm',
  'mono-sm',
];
const radiusTokens = ['radius-sm', 'radius', 'radius-md', 'radius-lg', 'radius-xl', 'radius-full'];
const shadowTokens = ['shadow-card', 'shadow-panel', 'shadow-popover', 'shadow-primary'];
const spacingTokens = ['gutter-xs', 'gutter-sm', 'gutter-md', 'gutter-lg', 'gutter-xl', 'section'];
const tones: BadgeTone[] = ['success', 'warning', 'danger', 'info', 'neutral'];

type SampleOrder = {
  id: string;
  reference: string;
  buyer: string;
  event: string;
  provider: string;
  status: 'PAID' | 'UNKNOWN' | 'REFUNDED';
  total: number;
  currency: string;
};

function money(amount: number, currency: string) {
  return new Intl.NumberFormat(formatLanguage(), {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'VND' ? 0 : 2,
  }).format(amount);
}

function Swatches({ theme }: { theme: 'light' | 'dark' }) {
  const { t } = useTranslation('design-system');
  const ref = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!ref.current) return;
    const style = getComputedStyle(ref.current);
    setValues(
      Object.fromEntries(
        colorTokens.map((name) => [name, style.getPropertyValue(`--tb-${name}`).trim()]),
      ),
    );
  }, []);
  return (
    <div ref={ref} className="ds-swatches" data-theme={theme}>
      <h3>{t(theme === 'light' ? 'design-system:themeLight' : 'design-system:themeDark')}</h3>
      <ul>
        {colorTokens.map((name) => (
          <li key={name}>
            <span className="ds-swatch" style={{ background: `var(--tb-${name})` }} />
            <span>
              <code>--tb-{name}</code>
              <small>{values[name]}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Card title={title} aria-label={title} className="ds-section">
      <div id={id} className="ds-stack">
        {children}
      </div>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ds-row">
      <span className="ds-row-label">{label}</span>
      <div className="ds-row-items">{children}</div>
    </div>
  );
}

/** Every design token and component state, for visual checks against docs/design/screens. */
export function DesignSystemPage() {
  const { t } = useTranslation('design-system');
  const [period, setPeriod] = useState<'7' | '30' | 'quarter'>('30');
  const [queue, setQueue] = useState<'releases' | 'content' | 'schedule'>('releases');
  const [tab, setTab] = useState<'overview' | 'performances' | 'sales'>('overview');
  const [option, setOption] = useState<'seats' | 'zones' | 'admission'>('seats');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<'none' | 'form' | 'confirm'>('none');
  const [loading, setLoading] = useState(false);

  const orders: SampleOrder[] = [
    {
      id: '1',
      reference: 'TBX-948210',
      buyer: 'An Nguyen',
      event: 'Saigon Indie Night',
      provider: 'MoMo',
      status: 'PAID',
      total: 4625000,
      currency: 'VND',
    },
    {
      id: '2',
      reference: 'TBX-948195',
      buyer: 'Khoa Pham',
      event: 'HOZO Music Festival',
      provider: 'MoMo',
      status: 'UNKNOWN',
      total: 3375000,
      currency: 'VND',
    },
    {
      id: '3',
      reference: 'TBX-948144',
      buyer: 'Linh Tran',
      event: 'Acoustic Rooftop Sessions',
      provider: 'VNPAY',
      status: 'PAID',
      total: 92,
      currency: 'USD',
    },
    {
      id: '4',
      reference: 'TBX-948088',
      buyer: 'Huy Le',
      event: 'Saigon Indie Night',
      provider: 'VNPAY',
      status: 'REFUNDED',
      total: 1125000,
      currency: 'VND',
    },
  ];
  const statusTone = { PAID: 'success', UNKNOWN: 'warning', REFUNDED: 'danger' } as const;
  const columns: DataTableColumn<SampleOrder>[] = [
    { key: 'ref', header: t('design-system:colOrder'), cell: (row) => row.reference, mono: true },
    {
      key: 'buyer',
      header: t('design-system:colBuyer'),
      cell: (row) => (
        <span className="ds-two-line">
          <strong>{row.buyer}</strong>
          <small>{row.event}</small>
        </span>
      ),
    },
    { key: 'provider', header: t('design-system:colProvider'), cell: (row) => row.provider },
    {
      key: 'status',
      header: t('design-system:colStatus'),
      cell: (row) => (
        <Badge tone={statusTone[row.status]}>{t(`design-system:status_${row.status}`)}</Badge>
      ),
    },
    {
      key: 'total',
      header: t('design-system:colTotal'),
      cell: (row) => money(row.total, row.currency),
      numeric: true,
    },
    {
      key: 'actions',
      header: t('design-system:colActions'),
      hideHeader: true,
      interactive: true,
      align: 'end',
      cell: () => (
        <Menu
          appearance="overflow"
          label={t('design-system:moreActions')}
          items={[
            {
              value: 'retry',
              label: t('design-system:actionRetry'),
              icon: <RotateCcw size={15} />,
            },
            {
              value: 'void',
              label: t('design-system:actionVoid'),
              icon: <Trash2 size={15} />,
              destructive: true,
            },
          ]}
          onSelect={() => undefined}
        />
      ),
    },
  ];

  return (
    <Page>
      <PageHeader
        title={t('design-system:title')}
        description={t('design-system:description')}
        actions={
          <>
            <Button icon={<Download size={16} aria-hidden="true" />}>
              {t('design-system:actionExport')}
            </Button>
            <ButtonLink
              to="/admin/events/new"
              variant="primary"
              icon={<Plus size={16} aria-hidden="true" />}
            >
              {t('design-system:actionCreate')}
            </ButtonLink>
          </>
        }
      />

      <Section id="ds-colors" title={t('design-system:sectionColors')}>
        <div className="ds-theme-pair">
          <Swatches theme="light" />
          <Swatches theme="dark" />
        </div>
      </Section>

      <Section id="ds-type" title={t('design-system:sectionType')}>
        {typeTokens.map((name) => (
          <div key={name} className="ds-type-row">
            <code>{name}</code>
            <span
              className={
                name === 'mono-sm'
                  ? 'ds-type-mono'
                  : name.startsWith('display') ||
                      name.startsWith('headline') ||
                      name.startsWith('title')
                    ? 'ds-type-display'
                    : 'ds-type-body'
              }
              style={{
                fontSize: `var(--tb-text-${name})`,
                lineHeight: `var(--tb-text-${name}--line-height)`,
                fontWeight: `var(--tb-text-${name}--font-weight, 400)`,
              }}
            >
              {t('design-system:typeSample')}
            </span>
          </div>
        ))}
      </Section>

      <Section id="ds-shape" title={t('design-system:sectionShape')}>
        <Row label={t('design-system:radius')}>
          {radiusTokens.map((name) => (
            <span key={name} className="ds-shape" style={{ borderRadius: `var(--tb-${name})` }}>
              <code>{name}</code>
            </span>
          ))}
        </Row>
        <Row label={t('design-system:shadows')}>
          {shadowTokens.map((name) => (
            <span key={name} className="ds-shape" style={{ boxShadow: `var(--tb-${name})` }}>
              <code>{name}</code>
            </span>
          ))}
        </Row>
        <Row label={t('design-system:spacing')}>
          {spacingTokens.map((name) => (
            <span key={name} className="ds-space">
              <span style={{ width: `var(--tb-${name})` }} />
              <code>{name}</code>
            </span>
          ))}
        </Row>
      </Section>

      <Section id="ds-buttons" title={t('design-system:sectionButtons')}>
        <Row label={t('design-system:variants')}>
          <Button variant="primary">{t('design-system:actionApprove')}</Button>
          <Button>{t('design-system:actionPreview')}</Button>
          <Button variant="danger">{t('design-system:actionReject')}</Button>
          <Button variant="warning">{t('design-system:actionPause')}</Button>
          <Button variant="ghost">{t('design-system:actionPostpone')}</Button>
        </Row>
        <Row label={t('design-system:states')}>
          <Button variant="primary" size="sm">
            {t('design-system:actionSmall')}
          </Button>
          <Button
            variant="primary"
            loading={loading}
            onClick={() => {
              setLoading(true);
              window.setTimeout(() => setLoading(false), 1500);
            }}
          >
            {t('design-system:actionSave')}
          </Button>
          <Button disabled>{t('design-system:actionDisabled')}</Button>
          <Button icon={<Download size={16} aria-hidden="true" />}>
            {t('design-system:actionExport')}
          </Button>
          <IconButton
            label={t('design-system:iconSearch')}
            icon={<Search size={18} aria-hidden="true" />}
          />
          <IconButton
            label={t('design-system:iconSettings')}
            icon={<Settings size={18} aria-hidden="true" />}
            variant="ghost"
          />
        </Row>
      </Section>

      <Section id="ds-badges" title={t('design-system:sectionBadges')}>
        <Row label={t('design-system:tones')}>
          {tones.map((tone) => (
            <Badge key={tone} tone={tone}>
              {t(`design-system:tone_${tone}`)}
            </Badge>
          ))}
          <Badge tone="success" dot>
            {t('design-system:tone_live')}
          </Badge>
        </Row>
        <Row label={t('design-system:lifecycle')}>
          {lifecycleStatuses.map((value) => (
            <LifecycleBadge key={value} status={value} />
          ))}
        </Row>
        <Row label={t('design-system:sales')}>
          {salesStatuses.map((value) => (
            <SalesBadge key={value} status={value} />
          ))}
        </Row>
        <Row label={t('design-system:counts')}>
          <CountBadge count={14} tone="warning" />
          <CountBadge count={6} tone="danger" />
          <CountBadge count={9} tone="info" />
          <CountBadge count={240} tone="neutral" />
        </Row>
      </Section>

      <div className="ds-kpis">
        <KpiCard
          label={t('design-system:kpiNetSales')}
          value={money(148920000, 'VND')}
          change={0.14}
          icon={<Banknote size={17} />}
        />
        <KpiCard
          label={t('design-system:kpiTickets')}
          value="4,812"
          change={0.1}
          icon={<Ticket size={17} />}
        />
        <KpiCard
          label={t('design-system:kpiRefunds')}
          value={money(3420000, 'VND')}
          change={0.06}
          lowerIsBetter
          icon={<RotateCcw size={17} />}
        />
        <KpiCard
          label={t('design-system:kpiUsd')}
          value={money(5940.5, 'USD')}
          change={null}
          hint={t('design-system:kpiUsdHint')}
        />
      </div>

      <div className="ds-grid">
        <Section id="ds-controls" title={t('design-system:sectionControls')}>
          <Row label={t('design-system:segmented')}>
            <SegmentedControl
              label={t('design-system:period')}
              value={period}
              onChange={setPeriod}
              options={[
                { value: '7', label: t('design-system:period7') },
                { value: '30', label: t('design-system:period30') },
                { value: 'quarter', label: t('design-system:periodQuarter') },
              ]}
            />
          </Row>
          <Row label={t('design-system:chips')}>
            <SegmentedControl
              appearance="chips"
              label={t('design-system:queue')}
              value={queue}
              onChange={setQueue}
              options={[
                { value: 'releases', label: t('design-system:queueReleases'), count: 8 },
                { value: 'content', label: t('design-system:queueContent'), count: 4 },
                { value: 'schedule', label: t('design-system:queueSchedule'), count: 2 },
              ]}
            />
          </Row>
          <Row label={t('design-system:tabs')}>
            <Tabs
              label={t('design-system:tabs')}
              idPrefix="ds-tabs"
              value={tab}
              onChange={setTab}
              tabs={[
                { value: 'overview', label: t('design-system:tabOverview') },
                { value: 'performances', label: t('design-system:tabPerformances'), count: 2 },
                { value: 'sales', label: t('design-system:tabSales') },
              ]}
            />
          </Row>
          <div
            id={`ds-tabs-${tab}`}
            role="tabpanel"
            aria-labelledby={`ds-tabs-tab-${tab}`}
            className="ds-note"
          >
            {t(`design-system:tabPanel_${tab}`)}
          </div>
        </Section>

        <Section id="ds-forms" title={t('design-system:sectionForms')}>
          <Stepper
            label={t('design-system:stepperLabel')}
            current={1}
            onSelect={() => undefined}
            steps={[
              { key: 'org', label: t('design-system:step1') },
              { key: 'schedule', label: t('design-system:step2') },
              { key: 'tickets', label: t('design-system:step3') },
            ]}
          />
          <Field label={t('design-system:fieldTitle')} hint={t('design-system:fieldTitleHint')}>
            <TextInput defaultValue="Midnight Vinyl Sessions" />
          </Field>
          <Field
            label={t('design-system:fieldReason')}
            error={t('design-system:fieldReasonError')}
            required
          >
            <TextArea />
          </Field>
          <WorkspaceSelect
            label={t('design-system:fieldCategory')}
            value="concert"
            onChange={() => undefined}
            options={[
              { value: 'concert', label: t('design-system:categoryConcert') },
              { value: 'festival', label: t('design-system:categoryFestival') },
            ]}
          />
        </Section>
      </div>

      <FilterBar
        search={{
          value: search,
          onChange: setSearch,
          placeholder: t('design-system:searchPlaceholder'),
        }}
        chips={
          status === 'ALL'
            ? []
            : [
                {
                  key: 'status',
                  label: t(`design-system:status_${status}`),
                  onRemove: () => setStatus('ALL'),
                },
              ]
        }
        onClearAll={() => {
          setStatus('ALL');
          setSearch('');
        }}
      >
        <WorkspaceSelect
          label={t('design-system:colStatus')}
          value={status}
          onChange={setStatus}
          options={[
            { value: 'ALL', label: t('design-system:statusAll') },
            { value: 'PAID', label: t('design-system:status_PAID') },
            { value: 'UNKNOWN', label: t('design-system:status_UNKNOWN') },
            { value: 'REFUNDED', label: t('design-system:status_REFUNDED') },
          ]}
        />
        <WorkspaceSelect
          label={t('design-system:colProvider')}
          value="ALL"
          onChange={() => undefined}
          options={[{ value: 'ALL', label: t('design-system:providerAll') }]}
        />
      </FilterBar>

      <DataTable
        caption={t('design-system:tableCaption')}
        columns={columns}
        rows={orders.filter((row) => status === 'ALL' || row.status === status)}
        rowKey={(row) => row.id}
        getRowHref={() => '/admin/design-system'}
        filtered={status !== 'ALL'}
        onClearFilters={() => setStatus('ALL')}
        selection={{ selected, onChange: setSelected, rowLabel: (row) => row.reference }}
        pagination={{ page, size: 4, total: 1428, onPageChange: setPage }}
      />

      <Section id="ds-access" title={t('design-system:sectionAccess')}>
        <AccessState
          title={t('design-system:accessTitle')}
          description={t('design-system:accessBody')}
          needs={[t('design-system:accessGrant')]}
          hint={t('design-system:accessHint')}
          actions={
            <ButtonLink to="/admin" variant="secondary">
              {t('design-system:accessAction')}
            </ButtonLink>
          }
        />
        <OptionCardGroup
          label={t('design-system:optionLabel')}
          value={option}
          onChange={setOption}
          options={[
            {
              value: 'seats',
              icon: <Armchair size={20} />,
              title: t('design-system:optionSeats'),
              description: t('design-system:optionSeatsBody'),
              meta: t('design-system:optionSeatsMeta'),
            },
            {
              value: 'zones',
              icon: <Grid2x2 size={20} />,
              title: t('design-system:optionZones'),
              description: t('design-system:optionZonesBody'),
              meta: t('design-system:optionZonesMeta'),
            },
            {
              value: 'admission',
              icon: <Users size={20} />,
              title: t('design-system:optionAdmission'),
              description: t('design-system:optionAdmissionBody'),
              meta: t('design-system:optionAdmissionMeta'),
              disabled: true,
            },
          ]}
        />
        <SetupChecklist
          title={t('design-system:checklistTitle')}
          items={[
            {
              key: 'info',
              done: true,
              title: t('design-system:checklistInfo'),
              description: t('design-system:checklistInfoBody'),
              action: { label: t('design-system:checklistOpen'), to: '/admin/design-system' },
            },
            {
              key: 'schedule',
              done: false,
              title: t('design-system:checklistSchedule'),
              description: t('design-system:checklistScheduleBody'),
              action: { label: t('design-system:checklistOpen'), to: '/admin/design-system' },
            },
            {
              key: 'tickets',
              done: false,
              title: t('design-system:checklistTickets'),
              description: t('design-system:checklistTicketsBody'),
            },
          ]}
        />
      </Section>

      <div className="ds-grid">
        <Section id="ds-table-states" title={t('design-system:sectionTableStates')}>
          <DataTable
            caption={t('design-system:tableLoading')}
            columns={columns}
            rows={[]}
            rowKey={(row) => row.id}
            loading
          />
          <DataTable
            caption={t('design-system:tableEmpty')}
            columns={columns}
            rows={[]}
            rowKey={(row) => row.id}
            empty={
              <EmptyState
                title={t('design-system:emptyTitle')}
                description={t('design-system:emptyDescription')}
              />
            }
          />
        </Section>

        <Section id="ds-lists" title={t('design-system:sectionLists')}>
          <List label={t('design-system:needsAction')}>
            <ListItem
              media={<IconTile tone="warning" icon={<ClipboardCheck size={16} />} />}
              title={t('design-system:listReviews')}
              meta={t('design-system:listReviewsMeta')}
              to="/admin/event-review"
            />
            <ListItem
              media={<IconTile tone="danger" icon={<LifeBuoy size={16} />} />}
              title={t('design-system:listSupport')}
              meta={t('design-system:listSupportMeta')}
            />
            <ListItem
              media={<Thumbnail alt="" fallback="Saigon Indie Night" />}
              title="Saigon Indie Night"
              meta={t('design-system:listEventMeta')}
              trailing={
                <>
                  <span>86%</span>
                  <small className="ds-muted">{t('design-system:perDay', { count: 318 })}</small>
                </>
              }
            />
          </List>
        </Section>
      </div>

      <div className="ds-grid">
        <Section id="ds-charts" title={t('design-system:sectionCharts')}>
          <BarChart
            label={t('design-system:chartLabel')}
            categories={['Nov 6', 'Nov 13', 'Nov 20', 'Nov 27', 'Dec 4']}
            series={[
              {
                key: 'gross',
                label: t('design-system:chartGross'),
                values: [132_000_000, 151_000_000, 118_000_000, 158_000_000, 172_000_000],
              },
              {
                key: 'refunds',
                label: t('design-system:chartRefunds'),
                values: [24_000_000, 28_000_000, 19_000_000, 30_000_000, 26_000_000],
              },
              {
                key: 'rate',
                label: t('design-system:chartRate'),
                type: 'line',
                values: [18_000_000, 18_500_000, 16_000_000, 19_000_000, 15_000_000],
              },
            ]}
            formatValue={(value) => formatMoney(value, 'VND')}
            formatAxis={(value) => formatCompactMoney(value, 'VND')}
          />
          <MeterBar label={t('design-system:meterLabel')} value={2846} max={3300} valueText="86%" />
          <MeterBar
            label={t('design-system:meterLabel')}
            value={1475}
            max={2300}
            tone="warning"
            valueText="64%"
          />
          <StackedBar
            summary={t('design-system:stackedSummary')}
            segments={[
              { key: 'ok', value: 1045, tone: 'success', label: t('design-system:outcomeOk') },
              { key: 'fail', value: 34, tone: 'danger', label: t('design-system:outcomeFail') },
              {
                key: 'unknown',
                value: 65,
                tone: 'neutral',
                label: t('design-system:outcomeUnknown'),
              },
            ]}
          />
        </Section>

        <Section id="ds-details" title={t('design-system:sectionDetails')}>
          <DescriptionList
            items={[
              {
                label: t('design-system:detailCategory'),
                value: t('design-system:categoryConcert'),
              },
              {
                label: t('design-system:detailVisibility'),
                value: t('design-system:detailPublic'),
              },
              { label: t('design-system:detailCurrency'), value: 'VND, USD' },
              {
                label: t('design-system:detailCheckIn'),
                value: t('design-system:detailQr'),
                tone: 'success',
              },
            ]}
          />
          <Card inset title={t('design-system:paymentTitle')} headingLevel={3}>
            <KeyValueList
              items={[
                { label: t('design-system:colProvider'), value: 'MoMo' },
                {
                  label: t('design-system:transaction'),
                  value: (
                    <CopyableId value="MM-20261204-8812" label={t('design-system:transaction')} />
                  ),
                },
                {
                  label: t('design-system:attempts'),
                  value: t('design-system:attemptsValue'),
                  tone: 'success',
                },
              ]}
            />
          </Card>
          <Timeline
            label={t('design-system:timelineLabel')}
            items={[
              {
                id: '1',
                title: t('design-system:timelineEmail'),
                description: t('design-system:timelineEmailMeta'),
                time: 'Dec 4, 05:14',
              },
              {
                id: '2',
                title: t('design-system:timelineIssued'),
                description: <Mono>TKT-77410-A, TKT-77410-B</Mono>,
                time: 'Dec 4, 05:14',
              },
            ]}
          />
        </Section>
      </div>

      <Callout
        tone="warning"
        title={t('design-system:impactTitle')}
        description={t('design-system:impactDescription')}
        actions={
          <>
            <Button>{t('design-system:actionDismiss')}</Button>
            <Button variant="primary" onClick={() => setDialog('confirm')}>
              {t('design-system:actionConfirmPause')}
            </Button>
          </>
        }
      >
        <StatTile label={t('design-system:impactWaiting')} value="142" />
        <StatTile label={t('design-system:impactCheckouts')} value="18" />
        <StatTile label={t('design-system:impactTickets')} value="2,846" tone="success" />
      </Callout>

      <div className="ds-grid">
        <Section id="ds-overlays" title={t('design-system:sectionOverlays')}>
          <Row label={t('design-system:overlays')}>
            <Button onClick={() => setDialog('form')}>{t('design-system:openDialog')}</Button>
            <Button variant="danger" onClick={() => setDialog('confirm')}>
              {t('design-system:openConfirm')}
            </Button>
            <Menu
              label={t('design-system:menuLabel')}
              items={[
                {
                  value: 'a',
                  label: t('design-system:actionRetry'),
                  icon: <RotateCcw size={15} />,
                },
                { value: 'b', label: t('design-system:actionDisabled'), disabled: true },
                {
                  value: 'c',
                  label: t('design-system:actionVoid'),
                  destructive: true,
                  icon: <Trash2 size={15} />,
                },
              ]}
              onSelect={() => undefined}
            />
          </Row>
        </Section>
        <Section id="ds-preferences" title={t('design-system:sectionPreferences')}>
          <DisplayPreferences />
        </Section>
        <Section id="ds-buyer" title={t('design-system:sectionBuyer')}>
          <div className="ds-buyer-grid">
            <TicketPass
              eventTitle={t('design-system:buyerTicketTitle')}
              date={t('design-system:buyerTicketDate')}
              venue={t('design-system:buyerTicketVenue')}
              seat={{ section: 'A', row: '12', seat: '7' }}
              seatLabels={{
                section: t('design-system:buyerTicketSection'),
                row: t('design-system:buyerTicketRow'),
                seat: t('design-system:buyerTicketSeat'),
              }}
              referenceLabel={t('design-system:buyerTicketRef')}
              referenceCode="TB-7K2M9"
              status={{ label: t('design-system:buyerTicketStatus'), tone: 'success' }}
              qr={<Ticket aria-hidden="true" />}
              qrCaption={t('design-system:buyerTicketCaption')}
              action={{ label: t('design-system:buyerTicketFullScreen'), onClick: () => undefined }}
              headingLevel={3}
            />
            <div className="ds-stack">
              <ResultPanel
                tone="success"
                headingLevel={3}
                title={t('design-system:buyerResultTitle')}
                facts={[
                  { label: t('design-system:buyerResultOrder'), value: 'TB-7K2M9' },
                  { label: t('design-system:buyerResultAmount'), value: formatMoney(3500000) },
                ]}
                actions={<Button variant="primary">{t('design-system:buyerResultAction')}</Button>}
              >
                {t('design-system:buyerResultBody')}
              </ResultPanel>
              <ResultPanel
                tone="danger"
                headingLevel={3}
                title={t('design-system:buyerResultFailedTitle')}
              >
                {t('design-system:buyerResultFailedBody')}
              </ResultPanel>
            </div>
            <div className="ds-stack">
              <OrderSummary
                title={t('design-system:buyerSummaryTitle')}
                headingLevel={3}
                lines={[
                  {
                    id: 'ga',
                    label: t('design-system:buyerSummaryGeneral'),
                    quantity: 2,
                    amount: 1000000,
                  },
                  {
                    id: 'vip',
                    label: t('design-system:buyerSummaryVip'),
                    detail: t('design-system:buyerSummarySeat'),
                    amount: 2500000,
                  },
                ]}
                subtotalLabel={t('design-system:buyerSummarySubtotal')}
                totalLabel={t('design-system:buyerSummaryTotal')}
                allInNote={t('design-system:buyerAllIn')}
              />
              <StickyActionBar
                label={t('design-system:buyerBarLabel')}
                total={formatMoney(3500000)}
                note={t('design-system:buyerAllIn')}
              >
                <Button variant="primary">{t('design-system:buyerBarAction')}</Button>
              </StickyActionBar>
            </div>
            <div className="ds-stack">
              <div className="ds-poster-row">
                {(['A', 'B', 'C'] as const).map((key) => {
                  const title = t(`design-system:buyerPosterTitle${key}`);
                  return (
                    <PosterFallback
                      key={key}
                      title={title}
                      label={t('design-system:buyerPosterLabel', { title })}
                    />
                  );
                })}
              </div>
              <BuyerState tone="empty" headingLevel={3} title={t('design-system:buyerStateTitle')}>
                {t('design-system:buyerStateBody')}
              </BuyerState>
              <AuthCard
                title={t('design-system:buyerAuthTitle')}
                titleId="ds-auth-title"
                description={<p>{t('design-system:buyerAuthBody')}</p>}
              >
                <Button variant="primary">{t('design-system:buyerAuthAction')}</Button>
              </AuthCard>
            </div>
          </div>
        </Section>
      </div>

      {dialog === 'form' ? (
        <Dialog
          title={t('design-system:dialogTitle')}
          description={t('design-system:dialogDescription')}
          onClose={() => setDialog('none')}
          footer={
            <>
              <Button onClick={() => setDialog('none')}>{t('design-system:actionCancel')}</Button>
              <Button variant="primary" onClick={() => setDialog('none')}>
                {t('design-system:actionSave')}
              </Button>
            </>
          }
        >
          <Field label={t('design-system:fieldReason')}>
            <TextArea />
          </Field>
        </Dialog>
      ) : null}
      {dialog === 'confirm' ? (
        <ConfirmDialog
          title={t('design-system:confirmTitle')}
          description={t('design-system:confirmDescription')}
          confirmLabel={t('design-system:actionConfirmPause')}
          onConfirm={() => setDialog('none')}
          onClose={() => setDialog('none')}
        />
      ) : null}
    </Page>
  );
}
