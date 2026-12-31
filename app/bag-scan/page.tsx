import { BagScannerClient } from "@/components/BagScannerClient";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Bag Scanner",
  description: "Scan inventory screenshots right in your browser to prefill Growth Planner calculators. Images never leave your device.",
  path: "/bag-scan"
});

export default function BagScanPage() {
  return <BagScannerClient />;
}
