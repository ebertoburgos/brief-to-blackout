import type { Scenario } from '../format';

export default {
  id: 'self-driving-cars',
  order: 5,
  icon: 'vehicles',
  name: 'Self-driving cars',
  need: 'Collect sensor data from a fleet of cars, and send better models back.',
  challenge: 'Huge uploads, lost connections, and safe updates',
  levels: [],
} satisfies Scenario;
