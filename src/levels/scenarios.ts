export interface ScenarioInfo {
  id: 'video' | 'taxi' | 'trading' | 'vehicles';
  name: string;
  /** What the client wants, in one sentence. */
  need: string;
  challenge: string;
  playable: boolean;
}

export const scenarios: ScenarioInfo[] = [
  {
    id: 'video',
    name: 'Video streaming',
    need: 'Launch a video app, and keep it running as it grows from 100 viewers to millions.',
    challenge: 'Heavy files, sudden crowds, and a growing pile of data',
    playable: true,
  },
  {
    id: 'taxi',
    name: 'Taxi dispatch',
    need: 'Match each rider with a driver nearby, while both keep moving.',
    challenge: 'Live locations, and two riders who want the same car',
    playable: false,
  },
  {
    id: 'trading',
    name: 'Trading exchange',
    need: 'Match buyers with sellers in the right order, and never lose an order.',
    challenge: 'Strict ordering, tiny delays, and proof of every trade',
    playable: false,
  },
  {
    id: 'vehicles',
    name: 'Self-driving cars',
    need: 'Collect sensor data from a fleet of cars, and send better models back.',
    challenge: 'Huge uploads, lost connections, and safe updates',
    playable: false,
  },
];
