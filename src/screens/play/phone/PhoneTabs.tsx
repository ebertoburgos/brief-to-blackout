import { Icon, type IconName } from '../../../ui/Icon';

/** What a phone can show below the board, one at a time. */
export type Panel = 'mission' | 'add' | 'settings' | 'problems';

interface Props {
  panel: Panel | null;
  running: boolean;
  /** Problems, warnings and broken targets that the player can see now. */
  troubles: number;
  /** Complaints that nobody has solved yet. */
  complaints: number;
  onShow: (panel: Panel | null) => void;
}

/** The side panels of a wide window, as tabs within reach of a thumb. A second tap gives the room back to the board. */
export function PhoneTabs({ panel, running, troubles, complaints, onShow }: Props) {
  const tab = (id: Panel, name: string, icon: IconName, count = 0) => (
    <button type="button" aria-expanded={panel === id} onClick={() => onShow(panel === id ? null : id)}>
      <span className="tab-icon">
        <Icon name={icon} size={22} />
        {count > 0 && <span className="tab-count">{count}</span>}
      </span>
      {name}
    </button>
  );
  return (
    <nav className="phone-tabs" aria-label="Panels">
      {tab('mission', 'Mission', 'target')}
      {tab('add', 'Add', 'add')}
      {tab('settings', 'Settings', 'features')}
      {running && tab('problems', 'Problems', 'alert', troubles + complaints)}
    </nav>
  );
}
