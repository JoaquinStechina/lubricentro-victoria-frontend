"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ArrowLeftIcon, ClipboardListIcon } from "lucide-react";
import ThemeToggle from "@/app/components/ThemeToggle";
import BotonSalir from "@/app/components/BotonSalir";
import StockView from "@/app/components/stock/StockView";
import MovimientosView from "@/app/components/stock/MovimientosView";
import ReposicionView from "@/app/components/stock/ReposicionView";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Tab = "articulos" | "movimientos" | "reposicion";

const TABS: readonly Tab[] = ["articulos", "movimientos", "reposicion"];

// Tope de un id en el backend (columna INT de 32 bits).
const MAX_ID = 2147483647;

function leerTab(valor: string | null): Tab {
  return TABS.find((t) => t === valor) ?? "articulos";
}

// ?planilla=N: entero de 1 a MAX_ID; cualquier otra cosa se ignora sin error.
function leerPlanilla(valor: string | null): number | null {
  if (valor !== null && /^[1-9]\d{0,9}$/.test(valor) && Number(valor) <= MAX_ID) return Number(valor);
  return null;
}

// `useSearchParams` obliga a un límite de Suspense para que el build pueda
// prerenderizar el resto de la página.
export default function StockPage() {
  return (
    <Suspense fallback={<p className="px-6 py-10 text-sm text-zinc-600 sm:px-10 dark:text-zinc-400">Cargando…</p>}>
      <StockPageView />
    </Suspense>
  );
}

function StockPageView() {
  const searchParams = useSearchParams();
  const tabUrl = leerTab(searchParams.get("tab"));
  const planillaUrl = leerPlanilla(searchParams.get("planilla"));
  const [tab, setTab] = useState<Tab>(tabUrl);

  // Si la URL cambia estando en la página (router.push desde la planilla, o
  // router.replace del filtro), la pestaña la sigue: ajuste durante el render,
  // no un efecto (mismo criterio que app/facturacion/page.tsx).
  const [tabUrlPrev, setTabUrlPrev] = useState(tabUrl);
  if (tabUrl !== tabUrlPrev) {
    setTabUrlPrev(tabUrl);
    setTab(tabUrl);
  }

  return (
    <div className="flex flex-col flex-1 bg-zinc-50 dark:bg-black">
      <main className="flex flex-1 w-full flex-col px-6 py-10 sm:px-10">
        <header className="mb-6 flex items-start justify-between gap-4">
          <div>
            <Link
              href="/"
              className="mb-2 inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-foreground dark:text-zinc-400"
            >
              <ArrowLeftIcon className="size-3.5" />
              Catálogo
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight text-black dark:text-zinc-50">
              Stock
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <Button nativeButton={false} render={<Link href="/stock/planilla" />}>
              <ClipboardListIcon />
              Cargar planilla
            </Button>
            <ThemeToggle />
            <BotonSalir />
          </div>
        </header>

        <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
          <TabsList className="mb-6">
            <TabsTrigger value="articulos">Artículos</TabsTrigger>
            <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
            <TabsTrigger value="reposicion">Reposición</TabsTrigger>
          </TabsList>

          {/* Cada vista se monta solo cuando su pestaña está activa: así no se
              disparan tres fetchs al entrar, y volver a una pestaña trae datos
              frescos (igual que Catálogo/Ofertas en la home). */}
          <TabsContent value="articulos">{tab === "articulos" && <StockView />}</TabsContent>
          <TabsContent value="movimientos">{tab === "movimientos" && <MovimientosView planillaInicial={planillaUrl} />}</TabsContent>
          <TabsContent value="reposicion">{tab === "reposicion" && <ReposicionView />}</TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
