import { Banknote, Receipt, ShoppingCart, Ticket, Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SalesSummary } from '../../../api/sales';
import { Button, EmptyState, KpiCard, type CardAccent } from '../../../components/ui';
import { formatCompactMoney } from '../../../data/formatters';
import { CurrencyNote } from '../../../features/reporting/CurrencyNote';
import { integer } from '../../../features/reporting/salesFormat';
import type { DisplayMoney } from '../../../features/reporting/useDisplayMoney';
import { relativeChange } from '../../../features/reporting/relativeChange';
import type { Section } from './useSection';

type Money = 'netSales' | 'grossSales' | 'refunds';
type Count = 'netTickets' | 'orders';

/**
 * Headline numbers for the selected period. Money figures need FINANCE (the API leaves them out otherwise, so the
 * cards are not rendered). The change against the previous period shows only when the API sent `previous`.
 */
export function OrganizerKpis({
  result,
  retry,
  finance,
  display,
}: {
  result: Section<SalesSummary>;
  retry: () => void;
  finance: boolean;
  display: DisplayMoney;
}) {
  const { t } = useTranslation('operations-dashboard');
  const cards: { key: Money | Count; icon: JSX.Element; accent: CardAccent; money: boolean }[] = [
    { key: 'netSales', icon: <Banknote size={20} />, accent: 'violet', money: true },
    { key: 'grossSales', icon: <Receipt size={20} />, accent: 'blue', money: true },
    { key: 'refunds', icon: <Undo2 size={20} />, accent: 'orange', money: true },
    { key: 'netTickets', icon: <Ticket size={20} />, accent: 'green', money: false },
    { key: 'orders', icon: <ShoppingCart size={20} />, accent: 'teal', money: false },
  ];
  const visible = cards.filter((card) => finance || !card.money);

  if (result.status === 'error')
    return (
      <div role="alert">
        <EmptyState
          title={t(
            result.forbidden ? 'operations-dashboard:forbidden' : 'operations-dashboard:loadError',
          )}
          action={
            <Button size="sm" onClick={retry}>
              {t('operations-dashboard:retry')}
            </Button>
          }
        />
      </div>
    );

  return (
    <>
      <div className="org-dash-kpis">
        {visible.map(({ key, icon, accent, money }) => {
          const label = t(`operations-dashboard:kpi_${key}`);
          if (result.status === 'loading')
            return (
              <KpiCard
                key={key}
                compact
                accent={accent}
                icon={icon}
                label={label}
                value={<span className="tb-skeleton org-kpi-skeleton" aria-hidden="true" />}
                hint={<span className="sr-only">{t('operations-dashboard:loading')}</span>}
              />
            );
          const summary = result.data;
          const current = summary[key];
          if (current === undefined) return null;
          const previous = summary.previous?.[key];
          return (
            <KpiCard
              key={key}
              compact
              accent={accent}
              icon={icon}
              label={label}
              value={
                money ? (
                  <span title={display.format(current)}>
                    {formatCompactMoney(display.convert(current), display.currency)}
                  </span>
                ) : (
                  integer.format(current)
                )
              }
              change={summary.previous ? relativeChange(current, previous) : undefined}
              lowerIsBetter={key === 'refunds'}
            />
          );
        })}
      </div>
      {finance && result.status === 'ready' && <CurrencyNote display={display} />}
    </>
  );
}
