import { Bone, CardSkeleton } from "@/components/skeleton";

/** Report: score header, then the two-column body. */
export default function Loading() {
  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-20 pt-8 sm:px-8" aria-busy="true" aria-label="Loading report">
      <Bone className="h-4 w-32" />
      <div className="card flex flex-wrap items-center gap-6 p-6">
        <Bone className="h-24 w-24 rounded-full" />
        <div className="flex flex-1 flex-col gap-3">
          <Bone className="h-4 w-40" />
          <Bone className="h-8 w-72" />
          <Bone className="h-4 w-full max-w-[520px]" />
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={5} />
      </div>
    </main>
  );
}
