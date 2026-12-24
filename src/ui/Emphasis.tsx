/** Shows words between asterisks in bold, so that level texts can stay plain. */
export function Emphasis({ text }: { text: string }) {
  return text.split('*').map((part, index) => (index % 2 === 1 ? <strong key={index}>{part}</strong> : part));
}
