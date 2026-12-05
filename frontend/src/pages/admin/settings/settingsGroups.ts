import type { BusinessSettingsService } from '../../../api/businessSettings';

export type Unit = 'minutes' | 'hours' | 'days' | 'people';
export type FieldSpec = {
  service: BusinessSettingsService;
  key: string;
  field: string;
  unit?: Unit;
  kind?: 'text' | 'email' | 'url';
};
export type GroupSpec = { id: string; fields: FieldSpec[] };

export const settingsGroups: GroupSpec[] = [
  {
    id: 'checkout',
    fields: [
      { service: 'ticketing', key: 'order.unpaidExpiry', field: 'unpaidExpiry', unit: 'minutes' },
      {
        service: 'ticketing',
        key: 'queue.shoppingSession',
        field: 'shoppingSession',
        unit: 'minutes',
      },
    ],
  },
  {
    id: 'queue',
    fields: [
      { service: 'ticketing', key: 'queue.openBefore', field: 'openBefore', unit: 'hours' },
      {
        service: 'ticketing',
        key: 'queue.admissionCapacity',
        field: 'admissionCapacity',
        unit: 'people',
      },
      {
        service: 'ticketing',
        key: 'queue.globalAdmissionCapacity',
        field: 'globalAdmissionCapacity',
        unit: 'people',
      },
    ],
  },
  {
    id: 'refunds',
    fields: [
      {
        service: 'ticketing',
        key: 'refunds.escalationDays',
        field: 'escalationDays',
        unit: 'days',
      },
    ],
  },
  {
    id: 'email',
    fields: [
      { service: 'notification', key: 'email.senderName', field: 'senderName', kind: 'text' },
      {
        service: 'notification',
        key: 'email.senderAddress',
        field: 'senderAddress',
        kind: 'email',
      },
    ],
  },
  {
    id: 'links',
    fields: [
      { service: 'catalog', key: 'site.supportUrl', field: 'supportUrl', kind: 'url' },
      { service: 'catalog', key: 'site.termsUrl', field: 'termsUrl', kind: 'url' },
    ],
  },
];
