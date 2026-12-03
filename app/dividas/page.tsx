import { Suspense } from "react";
import { PaginaDividas } from "@/components/ecras/Dividas";

export const metadata = { title: "Dívidas" };

export default function Page() {
  return (
    <Suspense>
      <PaginaDividas />
    </Suspense>
  );
}
