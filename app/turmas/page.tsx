import { Suspense } from "react";
import { PaginaTurmas } from "@/components/ecras/Turmas";

export const metadata = { title: "Turmas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaTurmas />
    </Suspense>
  );
}
