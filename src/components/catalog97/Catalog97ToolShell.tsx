import dynamic from "next/dynamic";
import { isDashboardRoute } from "@/constants/catalog97Nav";
import { Catalog97Shell } from "./Catalog97Shell";

const ProjectBuildNote = dynamic(
  () =>
    import("@/components/ProjectBuildNote").then(
      (mod) => mod.ProjectBuildNote,
      // The page works without its note, so a lost file leaves it out.
      () => () => null,
    ),
  { loading: () => null },
);

/** The tools, plus the two that /dashboards doesn't list. */
const needsScripts = (route: string) =>
  isDashboardRoute(route) || route === "/arcade" || route.startsWith("/score-pools");

interface Catalog97ToolShellProps {
  children: React.ReactNode;
  /** The current pathname, used by the build note to look up its prose. */
  route: string;
  /** Link to the build-note write-up, from `projectBuildNoteLinks`. */
  buildNoteHref?: string;
  /** True on the dense tools in `WIDE_TOOL_ROUTES`, whose every shell prints on the wide column. */
  wide?: boolean;
}

/**
 * The shell for every route that is not one of the seven designed Catalog 97
 * pages. It is `Catalog97Shell` (header, the only `main`, espresso footer)
 * plus the build-note aside that `ConditionalLayout` used to append. Every
 * route renders its own h1. It puts the `.c97-page` token scope around the route.
 */
export function Catalog97ToolShell({
  children,
  route,
  buildNoteHref,
  wide,
}: Catalog97ToolShellProps) {
  return (
    <Catalog97Shell wide={wide}>
      <div data-c97-surface="paper">
        <noscript>
          {needsScripts(route) ? (
            <div className="c97-shell c97-frame" style={{ paddingBlock: "var(--c97-sp-3)" }}>
              <p className="c97-prose">
                This page needs JavaScript to work. Turn it on in your browser&apos;s settings, then reload.
              </p>
            </div>
          ) : null}
        </noscript>
        {children}
        {buildNoteHref ? <ProjectBuildNote href={buildNoteHref} route={route} /> : null}
      </div>
    </Catalog97Shell>
  );
}
