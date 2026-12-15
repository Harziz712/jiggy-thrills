import { Suspense } from "react";
import Room from "@/components/Room";
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <Suspense><Room code={code.toUpperCase()} /></Suspense>;
}
