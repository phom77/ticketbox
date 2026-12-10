import type { PaymentProvider } from '../../api/orders';

const providerNames: Record<PaymentProvider, string> = {
  MOCK: 'Demo',
  VNPAY: 'VNPAY',
  MOMO: 'MoMo',
};

export const providerName = (provider: PaymentProvider) => providerNames[provider];
