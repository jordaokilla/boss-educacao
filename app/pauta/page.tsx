import { Suspense } from "react";
import { PaginaPauta } from "@/components/ecras/Pauta";

export const metadata = { title: "Pauta" };

export default function Page() {
  return (
    <Suspense>
      <PaginaPauta />
    </Suspense>
  );
}
