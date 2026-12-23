import {
  CheckCircle2,
  Layers,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";

const FOUNDATION_MODULES = [
  {
    name: "Next.js App Router & TypeScript",
    detail: "Strict TypeScript mode with src/ directory and @/* path alias.",
    status: "Ready",
  },
  {
    name: "Agentic & MCP Layers",
    detail: "Scaffolded src/agents, src/mcp/tools, and src/guardrails directories.",
    status: "Scaffolded",
  },
  {
    name: "Data & Validation Stack",
    detail: "Prisma client, Zod validation, and Gemini SDK installed.",
    status: "Installed",
  },
  {
    name: "Quality & Testing",
    detail: "ESLint and Vitest configured for continuous verification.",
    status: "Configured",
  },
] as const;

export default function Home() {
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 flex flex-col">
      <header className="border-b border-neutral-200 bg-white/80 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500 text-white shadow-sm">
              <UtensilsCrossed className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-neutral-900">
              Twiggy Genie
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-700">
            <span className="h-2 w-2 rounded-full bg-orange-500" />
            Phase 1: Initialized
          </span>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-12 sm:py-20">
        <section className="max-w-3xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-medium text-neutral-700 shadow-xs">
            <Sparkles className="h-3.5 w-3.5 text-orange-500" />
            AI-powered food ordering platform
          </div>

          <h1 className="mt-6 text-4xl font-bold tracking-tight text-neutral-950 sm:text-5xl">
            Twiggy Genie
          </h1>

          <p className="mt-3 text-xl font-medium text-orange-600 sm:text-2xl">
            Your cravings. Your rules. One conversation.
          </p>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-600">
            Temporary foundation landing page confirming that the Next.js
            application shell, TypeScript configuration, styling, and core
            dependencies are initialized and ready for feature development.
          </p>
        </section>

        <section
          aria-label="Project initialization status"
          className="mt-10 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs sm:p-8"
        >
          <div className="flex flex-col gap-2 border-b border-neutral-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <Layers className="h-5 w-5 text-orange-500" />
              <h2 className="text-base font-semibold text-neutral-900">
                Project Initialization Status
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-600">
              <ShieldCheck className="h-4 w-4 text-orange-500" />
              Temporary starter view
            </span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {FOUNDATION_MODULES.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-4 transition-colors hover:border-orange-200 hover:bg-orange-50/30"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-sm font-semibold text-neutral-900">
                    {item.name}
                  </h3>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200">
                    <CheckCircle2 className="h-3.5 w-3.5 text-orange-500" />
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-2 px-6 py-5 text-xs text-neutral-500 sm:flex-row sm:items-center sm:justify-between">
          <span>Twiggy Genie &middot; AI-Powered Food Ordering Platform</span>
          <span>Branch: develop &middot; Foundation ready</span>
        </div>
      </footer>
    </div>
  );
}
