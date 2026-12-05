import { Armchair, ArrowRight, Layers3, LayoutGrid, Ticket } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, OptionCardGroup } from '../../components/ui';
import { sellingModelLabels, sellingModels, type SellingModel } from './performanceSetup';

const modelDetails = {
  admission: { icon: Ticket, description: 'performances:sellingModelAdmissionHelp' },
  zones: { icon: Layers3, description: 'performances:sellingModelZonesHelp' },
  reserved: { icon: Armchair, description: 'performances:sellingModelReservedHelp' },
  mixed: { icon: LayoutGrid, description: 'performances:sellingModelMixedHelp' },
};

export function PerformanceTicketSetup({
  disabled,
  hasLayout,
  onChoose,
  onCancel,
}: {
  disabled: boolean;
  hasLayout: boolean;
  onChoose: (mode: SellingModel) => void;
  onCancel?: () => void;
}) {
  const { t } = useTranslation('performances');
  const [selected, setSelected] = useState<SellingModel | null>(null);
  return (
    <Card
      className="performance-setup-picker"
      title={t('performances:sellingModelQuestion')}
      description={t('performances:sellingModelHelp')}
    >
      <OptionCardGroup
        label={t('performances:sellingModelQuestion')}
        value={selected}
        onChange={setSelected}
        columns={2}
        options={sellingModels
          .filter((model) => model !== 'admission' || !hasLayout)
          .map((model) => {
            const { icon: Icon, description } = modelDetails[model];
            return {
              value: model,
              title: t(sellingModelLabels[model]),
              description: t(description),
              icon: <Icon size={22} />,
              disabled,
            };
          })}
      />
      <div className="performance-flow-actions">
        {onCancel && <Button onClick={onCancel}>{t('performances:cancel')}</Button>}
        <Button
          variant="primary"
          disabled={disabled || !selected}
          iconEnd={<ArrowRight size={17} aria-hidden />}
          onClick={() => selected && onChoose(selected)}
        >
          {t('performances:sellingModelContinue')}
        </Button>
      </div>
    </Card>
  );
}
