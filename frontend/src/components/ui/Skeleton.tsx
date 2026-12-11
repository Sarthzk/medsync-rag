/** Grey pulsing placeholder shown while a list loads, so "empty" is never shown before the data arrives. */
export function Skeleton({ className = "h-16 w-full" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-2xl bg-slate-100 ${className}`} />;
}
