import { Suspense } from "react";
import { PaginaPortalPropinas } from "@/components/portal/Ecras";

export const metadata = { title: "Propinas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPortalPropinas />
    </Suspense>
  );
}
