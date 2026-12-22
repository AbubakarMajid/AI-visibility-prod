import { PageSkeleton } from "@/components/skeleton";

export default function Loading() {
  return <div className="min-h-dvh bg-page"><PageSkeleton width="max-w-[1100px]" /></div>;
}
