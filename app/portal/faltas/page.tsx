import { Suspense } from "react";
import { PaginaPortalFaltas } from "@/components/portal/Ecras";

export const metadata = { title: "Faltas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPortalFaltas />
    </Suspense>
  );
}
