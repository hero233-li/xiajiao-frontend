export function RouteFallback() {
  return (
    <div
      className="flex w-full flex-col gap-3 py-2"
      data-testid="route-fallback"
      aria-busy="true"
      aria-label="页面加载中"
    >
      <div className="flex items-center gap-3">
        <div className="size-9 animate-pulse rounded-full bg-black/5" />
        <div className="h-5 w-32 animate-pulse rounded-full bg-black/5" />
      </div>
      <div className="h-4 w-3/5 animate-pulse rounded-full bg-black/5" />
      <div className="glass mt-2 h-28 animate-pulse rounded-[22px]" />
      <div className="glass h-20 animate-pulse rounded-[22px]" />
    </div>
  );
}
