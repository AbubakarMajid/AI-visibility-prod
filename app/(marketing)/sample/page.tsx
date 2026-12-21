import Link from "next/link";
import { Footer } from "@/components/brand";
import { FullReport } from "@/components/full-report";
import { MarketingHeader } from "@/components/marketing-header";
import { sampleBusiness, sampleExtras, sampleScan } from "@/lib/sample";

export const metadata = { title: "Sample report · Oakline Dental · AI Visibility Report" };

export default function Sample() {
  return (
    <div className="bg-page">
      <MarketingHeader active="sample" />
      <main className="mx-auto max-w-[1040px] px-4 pb-20 pt-8 sm:px-8">
        <FullReport
          biz={sampleBusiness}
          scan={sampleScan}
          extras={sampleExtras}
          freeScore={17}
          doneTasks={["site:robots"]}
          readOnly
          banner={
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-rule bg-white px-4 py-3 text-[14px]">
              <span><strong>Sample report.</strong> <span className="text-muted">Oakline Dental is an example business; this is what a Pro report looks like.</span></span>
              <Link href="/" className="btn btn-sm btn-primary">Run your free check</Link>
            </div>
          }
        />
      </main>
      <Footer />
    </div>
  );
}
