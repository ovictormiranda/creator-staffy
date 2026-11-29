import type { Metadata } from "next";
import { Mostruario } from "./mostruario";

export const metadata: Metadata = {
  title: "Design system · Creator Staffy",
  robots: { index: false, follow: false },
};

export default function DesignSystemPage() {
  return <Mostruario />;
}
