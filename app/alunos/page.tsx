import { Suspense } from "react";
import { PaginaAlunos } from "@/components/ecras/Alunos";

export const metadata = { title: "Alunos" };

export default function Page() {
  return (
    <Suspense>
      <PaginaAlunos />
    </Suspense>
  );
}
