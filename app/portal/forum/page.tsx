import { Suspense } from "react";
import { PaginaPortalForum } from "@/components/portal/Ecras";

export const metadata = { title: "Fórum" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPortalForum />
    </Suspense>
  );
}
