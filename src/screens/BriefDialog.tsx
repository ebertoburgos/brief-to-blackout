import { Dialog } from '../components/Dialog';
import { levelOne } from '../scenarios/video-streaming/levels/launch';
import type { Brief } from './understand/Understand';

export function BriefDialog({ brief, onClose }: { brief: Brief; onClose: () => void }) {
  const { viewers, secondsBetweenRequests, answer } = levelOne.estimate;
  return (
    <Dialog title="The brief" onClose={onClose}>
      <p>
        <strong>{levelOne.mission}</strong>
      </p>
      <h3>What the client told you</h3>
      <div className="chat">
        <p className="client">{levelOne.request}</p>
        {brief.asked.map((id) => {
          const question = levelOne.questions.find((candidate) => candidate.id === id)!;
          return (
            <div key={id}>
              <p className="you">{question.text}</p>
              <p className="client">{question.answer}</p>
            </div>
          );
        })}
      </div>
      <h3>What you worked out</h3>
      <p>
        {viewers} people ÷ {secondsBetweenRequests} seconds = {answer} requests per second at the peak. Your budget is $
        {levelOne.budget.toFixed(2)} per hour.
      </p>
      <footer>
        <button type="button" className="primary" onClick={onClose}>
          Back to work
        </button>
      </footer>
    </Dialog>
  );
}
