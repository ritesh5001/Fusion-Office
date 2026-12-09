import { ClusterPage, clusterMetadata } from "@/components/seo/ClusterPage";

export const metadata = clusterMetadata("calculators");

export default function Page() {
  return <ClusterPage id="calculators" />;
}
