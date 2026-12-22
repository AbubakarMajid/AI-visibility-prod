import { CardSkeleton } from "@/components/skeleton";

/** Inside the profile layout: title and sidebar stay, the tab content loads. */
export default function Loading() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading">
      <CardSkeleton lines={4} />
      <CardSkeleton lines={3} />
    </div>
  );
}
