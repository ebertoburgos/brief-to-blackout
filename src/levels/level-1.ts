import type { Placeable } from '../components/catalog';
import type { EdgeCase } from '../simulation/scenario';

export type TargetId = 'errors' | 'speed' | 'kept' | 'search';

export interface Question {
  id: string;
  text: string;
  answer: string;
  /** The target this answer reveals, if any. Some questions turn out not to matter. */
  reveals?: TargetId;
}
export interface Risk {
  id: string;
  text: string;
  /** The edge case this risk describes, if it is one that happens in this level. */
  edgeCase?: EdgeCase;
}

export const levelOne = {
  number: 1,
  name: 'Launch',
  budget: 4,
  questionLimit: 3,
  riskLimit: 3,
  request:
    'We launch on Friday and expect about 100 people watching at once. Pages must load within 300 ms and almost never fail. Make it work!',
  components: ['app', 'storage', 'database', 'monitoring'] satisfies Placeable[],
  targets: [
    { id: 'errors', name: 'Errors', value: 'Under 1%', known: true },
    { id: 'speed', name: 'Page speed', value: '95% within 300 ms', known: true },
    { id: 'kept', name: 'If the server restarts', value: 'Nothing is lost', known: false },
    { id: 'search', name: 'Support searches', value: 'Within 1 second', known: false },
  ] satisfies { id: TargetId; name: string; value: string; known: boolean }[],
  questions: [
    {
      id: 'restart',
      text: 'What if the server restarts?',
      answer: 'That happens. But we can never lose a video or an account.',
      reveals: 'kept',
    },
    { id: 'countries', text: 'Which countries are they in?', answer: 'Just one for now. We can talk about others later.' },
    {
      id: 'records',
      text: 'Who else uses the data?',
      answer: 'Our support team. They search accounts by email, plan or last payment, and need the result within a second.',
      reveals: 'search',
    },
    { id: 'phones', text: 'Will there be a phone app?', answer: 'Not this year. The website is enough.' },
    { id: 'colours', text: 'Is the design of the site ready?', answer: 'Yes, our designer finished it last week.' },
  ] satisfies Question[],
  estimate: {
    fact: '100 people watch at once. Each one sends a request about every 5 seconds.',
    answer: 20,
  },
  risks: [
    { id: 'zone', text: 'A whole data centre goes dark' },
    { id: 'restart', text: 'The server restarts', edgeCase: 'restart' },
    { id: 'twice', text: 'The same message arrives twice' },
    { id: 'popular', text: 'One film gets very popular', edgeCase: 'popularVideo' },
    { id: 'attack', text: 'Someone attacks the site' },
    { id: 'full', text: 'Storage fills up', edgeCase: 'fullDatabase' },
  ] satisfies Risk[],
};
