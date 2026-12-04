import { Suspense } from "react";
import { PaginaPortal } from "@/components/portal/Ecras";

export const metadata = { title: "Portal" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPortal />
    </Suspense>
  );
}
