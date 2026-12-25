import { useAppearance } from '../lib/appearance';
import { Icon } from './Icon';

export function TopBar() {
  const { theme } = useAppearance();
  return (
    <div className="topbar campaign-topbar">
      <div className="container">
        <Icon name={theme === 'nyar' ? 'sparkle' : 'tree'} size={13} />
        <span>{theme === 'nyar' ? 'Fira nyår med exklusiv design från Formlabb' : 'Lokalt 3D-printade gåvor för en mer personlig jul'}</span>
        <span className="campaign-topbar-divider" aria-hidden="true">|</span>
        <span>Fri frakt över 699 kr</span>
      </div>
    </div>
  );
}
