import { Suspense } from "react";
import { PaginaBoletim } from "@/components/ecras/Boletim";

export const metadata = { title: "Boletim" };

export default function Page() {
  return (
    <Suspense>
      <PaginaBoletim />
    </Suspense>
  );
}
