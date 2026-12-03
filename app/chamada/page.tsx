import { Suspense } from "react";
import { PaginaChamada } from "@/components/ecras/Chamada";

export const metadata = { title: "Chamada" };

export default function Page() {
  return (
    <Suspense>
      <PaginaChamada />
    </Suspense>
  );
}
