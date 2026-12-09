import { ClusterPage, clusterMetadata } from "@/components/seo/ClusterPage";

export const metadata = clusterMetadata("developer-tools");

export default function Page() {
  return <ClusterPage id="developer-tools" />;
}
