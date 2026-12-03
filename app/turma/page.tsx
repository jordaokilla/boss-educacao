import { Suspense } from "react";
import { PaginaTurma } from "@/components/ecras/Turma";

export const metadata = { title: "Turma" };

export default function Page() {
  return (
    <Suspense>
      <PaginaTurma />
    </Suspense>
  );
}
