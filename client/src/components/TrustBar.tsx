import { Icon } from './Icon';
import type { IconName } from './Icon';
import { fetchConfig } from '../lib/api';
import { useAsync } from '../lib/useAsync';

const items: Array<{ icon: IconName; text: string }> = [
  { icon: 'truck', text: 'Fri frakt över 699 kr' },
  { icon: 'clock', text: 'Leveranstid efter produkt' },
  { icon: 'return', text: '30 dagars öppet köp för lagervaror' },
];

export function TrustBar() {
  const config = useAsync(() => fetchConfig(), []);
  const payment = config.data?.payment;
  const paymentText = payment?.live === true && !payment.sandbox
    ? 'Säker betalning med Klarna'
    : payment?.live === false && !payment.sandbox
      ? 'Betalning efter bekräftelse'
      : 'Tydliga betalningsuppgifter';
  const trustItems = [...items, { icon: 'card' as const, text: paymentText }];
  return (
    <div className="trust-row">
      {trustItems.map((item) => (
        <div key={item.text}>
          <Icon name={item.icon} size={18} />
          {item.text}
        </div>
      ))}
    </div>
  );
}
