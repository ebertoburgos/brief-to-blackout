interface Props {
  steps: { name: string; onClick: () => void }[];
  current: string;
}

/** Shows where a menu screen sits, and leads back to the screens before it. */
export function Path({ steps, current }: Props) {
  return (
    <nav className="path" aria-label="Where you are">
      <ol>
        {steps.map((step) => (
          <li key={step.name}>
            <button type="button" className="link" onClick={step.onClick}>
              {step.name}
            </button>
          </li>
        ))}
        <li aria-current="page">{current}</li>
      </ol>
    </nav>
  );
}
