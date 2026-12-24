import type { ComponentType, Settings } from '../engine/component';

export interface GatewaySettings extends Settings {
  perUser: 'none' | 'limited';
}

/** `limitName` says what one user may do, such as "10 uploads an hour". */
export const apiGateway = (extra: Partial<ComponentType> & { limitName: string }): ComponentType => {
  const { limitName, ...rest } = extra;
  return {
    name: 'API gateway',
    summary: 'Stands in front of your system, checks who is calling, and can limit how much each user sends. It runs on several machines itself.',
    icon: 'gateway',
    rank: 5,
    sends: true,
    spot: { x: 200, y: 20 },
    startSeconds: 8,
    price: () => 0.6,
    priceNote: '$0.60',
    describe: ({ perUser }) => (perUser === 'limited' ? limitName : 'No limits'),
    defaults: { perUser: 'none' },
    fields: [
      {
        type: 'select',
        key: 'perUser',
        label: 'Limit for each user',
        changing: 'Changing the limit',
        seconds: 2,
        choices: () => [
          { value: 'none', name: 'No limit' },
          { value: 'limited', name: limitName },
        ],
      },
    ],
    ...rest,
  };
};
