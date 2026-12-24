export interface Level {
  /** Part of the level's address, so it never changes, even if levels are reordered. */
  id: string;
  number: number;
  playable?: boolean;
  name: string;
  chapter: string;
  /** From 1 to 5. */
  difficulty: number;
  situation: string;
  teaches: string;
  unlocks: string[];
}

export const difficultyNames = ['Easy', 'Medium', 'Challenging', 'Hard', 'Expert'];

export const levels: Level[] = [
  {
    id: 'launch',
    number: 1,
    name: 'Launch',
    playable: true,
    chapter: 'Serve the viewers',
    difficulty: 1,
    situation: '100 viewers, 20 requests per second',
    teaches: 'One working path from user to video, and a first database choice',
    unlocks: ['App server', 'File storage', 'Monitoring', 'Relational database', 'Document database', 'Key-value database'],
  },
  {
    id: 'first-crowd',
    number: 2,
    name: 'First crowd',
    chapter: 'Serve the viewers',
    difficulty: 2,
    situation: '20,000 viewers, 2,000 requests per second',
    teaches: 'Removing single points of failure, and caching',
    unlocks: ['Load balancer', 'Cache'],
  },
  {
    id: 'uploads-open',
    number: 3,
    name: 'Uploads open',
    chapter: 'Serve the viewers',
    difficulty: 2,
    situation: '50,000 viewers, 300 uploads per minute at peak',
    teaches: 'Controlling who gets in, and moving slow work out of the request path',
    unlocks: ['API gateway', 'Queue', 'Encoding worker', 'Failed-job queue'],
  },
  {
    id: 'going-global',
    number: 4,
    name: 'Going global',
    chapter: 'Serve the viewers',
    difficulty: 3,
    situation: 'Viewers on three continents search 100,000 titles',
    teaches: 'Distance, replication delay, and why text search needs its own store',
    unlocks: ['CDN', 'Search index'],
  },
  {
    id: 'viral-hit',
    number: 5,
    name: 'Viral hit',
    chapter: 'Serve the viewers',
    difficulty: 3,
    situation: 'One video takes 90% of traffic, and 2 million followers must be notified',
    teaches: 'Hot keys, cache stampedes, and one event with many receivers',
    unlocks: ['Publish-subscribe topic', 'Wide-column database'],
  },
  {
    id: 'bad-day',
    number: 6,
    name: 'Bad day',
    chapter: 'Serve the viewers',
    difficulty: 4,
    situation: 'A zone fails, and messages repeat or go missing',
    teaches: 'Redundancy and safe retries',
    unlocks: [],
  },
  {
    id: 'every-play-counts',
    number: 7,
    name: 'Every play counts',
    chapter: 'Follow the data',
    difficulty: 3,
    situation: '1.5 million viewers send 50,000 watch events per second',
    teaches: 'Streaming pipelines and live view counts',
    unlocks: ['Event stream', 'Stream processor', 'Time series database'],
  },
  {
    id: 'morning-report',
    number: 8,
    name: 'Morning report',
    chapter: 'Follow the data',
    difficulty: 3,
    situation: 'Creators are paid from yesterday’s 2 billion events, due by 06:00',
    teaches: 'Batch pipelines and scheduling',
    unlocks: ['Scheduler', 'Batch job', 'Data lake', 'Columnar warehouse'],
  },
  {
    id: 'numbers-disagree',
    number: 9,
    name: 'Numbers disagree',
    chapter: 'Follow the data',
    difficulty: 4,
    situation: 'The live counts and the payout report do not match',
    teaches: 'Making data correct, and proving it',
    unlocks: ['Schema registry', 'Data quality checks'],
  },
  {
    id: 'what-to-watch-next',
    number: 10,
    name: 'What to watch next',
    chapter: 'Teach the machine',
    difficulty: 4,
    situation: 'Every home page needs personal recommendations within 100 ms',
    teaches: 'Training, serving and updating a model',
    unlocks: ['Feature store', 'Training job', 'Model registry', 'Model server', 'Vector index'],
  },
  {
    id: 'live-final',
    number: 11,
    name: 'Live final',
    chapter: 'Everything at once',
    difficulty: 5,
    situation: 'Millions join within a minute, on a tight budget',
    teaches: 'Scaling ahead of time, and choosing what to degrade',
    unlocks: [],
  },
];
