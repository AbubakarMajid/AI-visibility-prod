import { notFound } from "next/navigation";
import { checkScanAccess } from "@/lib/api";
import { categoryLabel } from "@/lib/pipeline/categories";
import { progress } from "@/lib/pipeline/run-answers";
import { loadBusiness } from "@/lib/views";
import { ScanRunner } from "@/components/scan-runner";

export const metadata = { title: "Checking live · AI Visibility Report" };

export default async function ScanPage({ params }: PageProps<"/scan/[scanId]">) {
  const { scanId } = await params;
  const access = await checkScanAccess(scanId);
  if (!access) notFound();
  const [biz, p] = await Promise.all([loadBusiness(access.business.id), progress(scanId)]);
  if (!biz) notFound();
  return (
    <ScanRunner
      scanId={scanId}
      kind={access.scan.kind}
      initial={p}
      business={{ id: biz.id, name: biz.name, category: biz.category, categoryLabel: categoryLabel(biz.category), place: biz.place, domain: biz.domain, aliases: biz.aliases }}
    />
  );
}
