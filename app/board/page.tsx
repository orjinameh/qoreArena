import { Suspense } from "react";
import { Board } from "../components/Board";
export default function Page() {
  return <Suspense fallback={null}><Board /></Suspense>;
}
