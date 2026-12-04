import { Suspense } from "react";
import { PaginaComunicacao } from "@/components/ecras/Comunicacao";

export const metadata = { title: "Avisos e fórum" };

export default function Page() {
  return (
    <Suspense>
      <PaginaComunicacao />
    </Suspense>
  );
}
