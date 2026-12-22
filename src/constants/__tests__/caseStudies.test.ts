import {
  getHomepageFeaturedCaseStudies,
  getPortfolioProjects,
} from "../caseStudies";
import fs from "fs";
import path from "path";
import { PROJECT_PLATES } from "@/components/catalog97/projectPlates";

const expectedPortfolioSlugs = [
  "before-you-buy",
  "investment-analytics-platform",
  "interchange-iq",
  "news-pulse-dashboard",
  "ai-dev-tool-ecosystem",
  "frontier-model-tracker",
  "github-trending-pulse",
  "tech-startup-tracker",
  "decision-lab",
  "automation-enablement-assistant",
  "food-map",
  "museum-log",
  "wine-cellar",
  "recipe-finder",
  "travel-planner",
  "flight-tracker",
  "travel-deal-lab",
  "blackjack-trainer",
  "budget-planner",
  "rent-vs-buy-calculator",
  "offer-comparison",
  "mba-role-tracker",
  "polling-aggregator",
  "spacex-mission-control",
  "bay-area-transit-pulse",
  "premier-league-pulse",
  "la-liga-pulse",
  "world-cup-pulse",
  "fantasy-football-analytics",
  "nfl-pulse",
  "formula-1-pulse",
  "fantasy-formula-1-optimizer",
  "pga-tour-pulse",
  "earthquake-pulse",
  "mlb-pulse",
  "nba-pulse",
  "march-madness-2026",
] as const;

describe("caseStudies helpers", () => {
  it("returns the full ordered portfolio index", () => {
    const projects = getPortfolioProjects();

    expect(projects.map((project) => project.slug)).toEqual(expectedPortfolioSlugs);
    expect(new Set(projects.map((project) => project.slug)).size).toBe(
      projects.length
    );
  });

  it("includes each live project route in the portfolio", () => {
    const projectLinks = new Set(
      getPortfolioProjects().flatMap((project) => (project.link ? [project.link] : []))
    );

    expect(projectLinks).toEqual(
      new Set([
        "/investments",
        "/investments/before-you-buy",
        "/fintech-tools/interchange-iq",
        "/news-pulse",
        "/ai-dev-tools",
        "/frontier-models",
        "/github-trending-pulse",
        "/tech-startup-tracker",
        "/decision-lab",
        "/enablement-assistant",
        "/food-map",
        "/museum-log",
        "/wine-cellar",
        "/recipe-finder",
        "/travel",
        "/flight-tracker",
        "/travel-deals",
        "/blackjack-trainer",
        "/fintech-tools/budget-planner",
        "/fintech-tools/rent-vs-buy",
        "/fintech-tools/offer-comparison",
        "/mba-internship-notifications",
        "/polling-aggregator",
        "/spacex-mission-control",
        "/bay-area-transit",
        "/premier-league",
        "/la-liga",
        "/world-cup-2026",
        "/fantasy-football",
        "/nfl",
        "/formula-1",
        "/fantasy-formula-1",
        "/golf",
        "/earthquake-pulse",
        "/mlb",
        "/nba",
        "/march-madness-2026",
      ])
    );
  });

  it("keeps homepage featured projects separate from the full portfolio order", () => {
    const featured = getHomepageFeaturedCaseStudies();

    expect(featured.map((project) => project.slug)).toEqual([
      "before-you-buy",
      "news-pulse-dashboard",
      "interchange-iq",
    ]);
    for (const project of featured) {
      expect(PROJECT_PLATES[project.slug]).toBeDefined();
      expect(fs.existsSync(path.join(process.cwd(), "public", PROJECT_PLATES[project.slug]))).toBe(true);
    }
  });

});
