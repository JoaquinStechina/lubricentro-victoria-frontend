"use client";

import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";
import ThemeToggle from "@/app/components/ThemeToggle";
import BotonSalir from "@/app/components/BotonSalir";
import PlanillaView from "@/app/components/stock/planilla/PlanillaView";

export default function PlanillaPage() {
  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <main className="flex flex-1 w-full flex-col px-6 py-10 sm:px-10">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <Link
              href="/stock"
              className="mb-2 inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-foreground dark:text-zinc-400"
            >
              <ArrowLeftIcon className="size-3.5" />
              Stock
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
              Cargar planilla
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <BotonSalir />
          </div>
        </header>

        <PlanillaView />
      </main>
    </div>
  );
}
