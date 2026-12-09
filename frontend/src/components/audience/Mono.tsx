/** A code in the mono face: order references, ticket IDs, timestamps. */
export function Mono({ children, title }: { children: string; title?: string }) {
  return (
    <code className="aud-mono" title={title}>
      {children}
    </code>
  );
}
