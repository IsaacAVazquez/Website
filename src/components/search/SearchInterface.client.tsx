"use client";

import { useSearchParams } from "next/navigation";
import { SearchInterface } from "./SearchInterface";

export function SearchInterfaceClient() {
  const searchParams = useSearchParams();

  return (
    <SearchInterface
      initialQuery={searchParams.get("q") ?? ""}
      initialType={searchParams.get("type") ?? "all"}
      initialCategory={searchParams.get("category") ?? "all"}
    />
  );
}
