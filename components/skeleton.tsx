/** Loading placeholders shown instantly on navigation while a page's data streams in. */

export function Bone({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-[#ECEEF3] ${className}`} />;
}

export function CardSkeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div className={`card flex flex-col gap-3 p-6 ${className}`}>
      <Bone className="h-5 w-1/3" />
      {Array.from({ length: lines }, (_, i) => (
        <Bone key={i} className={`h-4 ${i % 2 ? "w-2/3" : "w-full"}`} />
      ))}
    </div>
  );
}

/** Page shell: a title bar and a few cards, inside the usual page width. */
export function PageSkeleton({ width = "max-w-[1200px]", cards = 3, title = true }: { width?: string; cards?: number; title?: boolean }) {
  return (
    <main className={`mx-auto flex ${width} flex-col gap-6 px-4 pb-20 pt-10 sm:px-8`} aria-busy="true" aria-label="Loading">
      {title && <Bone className="h-11 w-64" />}
      {Array.from({ length: cards }, (_, i) => (
        <CardSkeleton key={i} lines={i === 0 ? 4 : 3} />
      ))}
    </main>
  );
}
