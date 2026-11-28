import { Suspense } from "react";
import { MatchResult } from "../components/MatchResult";
export default function Page() {
  return <Suspense fallback={null}><MatchResult /></Suspense>;
}
