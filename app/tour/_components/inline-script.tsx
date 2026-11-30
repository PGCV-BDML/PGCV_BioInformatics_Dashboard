/**
 * Runs as the page is parsed, before the first paint; React leaves it alone
 * afterwards, so on the client it is inert text.
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
