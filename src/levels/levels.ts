export interface Level {
  number: number;
  name: string;
  situation: string;
  teaches: string;
  unlocks: string[];
}

export const levels: Level[] = [
  {
    number: 1,
    name: 'Launch',
    situation: '100 viewers, 20 requests per second',
    teaches: 'One working path from user to video, and a first database choice',
    unlocks: ['App server', 'File storage', 'Monitoring', 'Relational database', 'Document database', 'Key-value database'],
  },
  {
    number: 2,
    name: 'First crowd',
    situation: '20,000 viewers, 2,000 requests per second',
    teaches: 'Removing single points of failure, and caching',
    unlocks: ['Load balancer', 'Cache'],
  },
  {
    number: 3,
    name: 'Uploads open',
    situation: '50,000 viewers, 300 uploads per minute at peak',
    teaches: 'Controlling who gets in, and moving slow work out of the request path',
    unlocks: ['API gateway', 'Queue', 'Encoding worker', 'Failed-job queue'],
  },
  {
    number: 4,
    name: 'Going global',
    situation: 'Viewers on three continents search 100,000 titles',
    teaches: 'Distance, replication delay, and why text search needs its own store',
    unlocks: ['CDN', 'Search index'],
  },
  {
    number: 5,
    name: 'Viral hit',
    situation: 'One video takes 90% of traffic, and 2 million followers must be notified',
    teaches: 'Hot keys, cache stampedes, and one event with many receivers',
    unlocks: ['Publish-subscribe topic', 'Wide-column database'],
  },
  {
    number: 6,
    name: 'Bad day',
    situation: 'A zone fails, and messages repeat or go missing',
    teaches: 'Redundancy and safe retries',
    unlocks: [],
  },
  {
    number: 7,
    name: 'Every play counts',
    situation: '1.5 million viewers send 50,000 watch events per second',
    teaches: 'Streaming pipelines and live view counts',
    unlocks: ['Event stream', 'Stream processor', 'Time series database'],
  },
  {
    number: 8,
    name: 'Morning report',
    situation: 'Creators are paid from yesterday’s 2 billion events, due by 06:00',
    teaches: 'Batch pipelines and scheduling',
    unlocks: ['Scheduler', 'Batch job', 'Data lake', 'Columnar warehouse'],
  },
  {
    number: 9,
    name: 'Numbers disagree',
    situation: 'The live counts and the payout report do not match',
    teaches: 'Making data correct, and proving it',
    unlocks: ['Schema registry', 'Data quality checks'],
  },
  {
    number: 10,
    name: 'What to watch next',
    situation: 'Every home page needs personal recommendations within 100 ms',
    teaches: 'Training, serving and updating a model',
    unlocks: ['Feature store', 'Training job', 'Model registry', 'Model server', 'Vector index'],
  },
  {
    number: 11,
    name: 'Live final',
    situation: 'Millions join within a minute, on a tight budget',
    teaches: 'Scaling ahead of time, and choosing what to degrade',
    unlocks: [],
  },
];
