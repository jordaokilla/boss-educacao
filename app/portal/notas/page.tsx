import { Suspense } from "react";
import { PaginaPortalNotas } from "@/components/portal/Ecras";

export const metadata = { title: "Notas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPortalNotas />
    </Suspense>
  );
}
