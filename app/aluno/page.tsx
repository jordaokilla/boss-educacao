import { Suspense } from "react";
import { PaginaAluno } from "@/components/ecras/Aluno";

export const metadata = { title: "Aluno" };

export default function Page() {
  return (
    <Suspense>
      <PaginaAluno />
    </Suspense>
  );
}
