import { ProfileNav } from "@/components/profile-client";

export const metadata = { title: "Profile · Shortlisted" };

export default function ProfileLayout({ children }: LayoutProps<"/app/profile">) {
  return (
    <main className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 pb-20 pt-10 sm:px-8">
      <h1 className="m-0 text-[36px] font-semibold tracking-[-.04em] sm:text-[44px]">Profile</h1>
      <div className="grid gap-6 md:grid-cols-[190px_1fr] md:gap-10">
        <aside className="md:sticky md:top-24 md:self-start"><ProfileNav /></aside>
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
      </div>
    </main>
  );
}
