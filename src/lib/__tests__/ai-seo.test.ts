import {
  generateArticleSchema,
  generateBreadcrumbSchema,
  generateEnhancedPersonSchema,
  generateFAQSchema,
  generateItemListSchema,
  generateProfilePageSchema,
  type PersonSchemaData,
} from "../ai-seo";

// generateArticleSchema handles string authors/keywords at runtime (via typeof /
// Array.isArray guards), but ArticleSchemaData types them narrower. Cast the raw
// strings so tsc is satisfied while still exercising those runtime branches.
const stringAuthor = (name: string) => name as unknown as PersonSchemaData;
const stringKeywords = (value: string) => value as unknown as string[];

describe("AI SEO structured-data generators", () => {
  it("links an article to its canonical page and the site identity", () => {
    const url = "https://isaacvazquez.com/writing/test-post";
    const schema = generateArticleSchema({ headline: "Test Post", url });

    expect(schema.mainEntityOfPage).toEqual({ "@type": "WebPage", "@id": url });
    expect(schema.isPartOf).toEqual({
      "@type": "WebSite",
      "@id": "https://isaacvazquez.com#website",
    });
    expect(generateArticleSchema({ headline: "Test Post" }).mainEntityOfPage).toBeUndefined();
  });

  it("does not fabricate article freshness dates", () => {
    const schema = generateArticleSchema({
      headline: "How to evaluate agentic AI products",
      description: "A PM framework for evaluating agentic AI products.",
      url: "https://isaacvazquez.com/writing/evaluate-agentic-ai-product-pm-framework",
    }) as Record<string, unknown>;

    expect(schema.datePublished).toBeUndefined();
    expect(schema.dateModified).toBeUndefined();
  });

  it("uses the published date as the article modified date when no separate modified date exists", () => {
    const schema = generateArticleSchema({
      headline: "How to evaluate agentic AI products",
      datePublished: "2026-04-10",
    }) as Record<string, unknown>;

    expect(schema.datePublished).toBe("2026-04-10");
    expect(schema.dateModified).toBe("2026-04-10");
  });

  it("only emits profile freshness when the caller provides a reviewed date", () => {
    const schema = generateProfilePageSchema({
      person: { name: "Isaac Vazquez" },
      url: "https://isaacvazquez.com/about",
    }) as Record<string, unknown>;

    expect(schema.dateModified).toBeUndefined();
  });

  it("uses one canonical person id even when a caller supplies the homepage URL", () => {
    const schema = generateEnhancedPersonSchema({
      name: "Isaac Vazquez",
      url: "https://isaacvazquez.com",
    }) as Record<string, unknown>;

    expect(schema["@id"]).toBe(
      "https://isaacvazquez.com/about#person"
    );
    expect(schema.url).toBe("https://isaacvazquez.com/about");
    expect(schema.givenName).toBe("Isaac");
    expect(schema.familyName).toBe("Vazquez");
    expect(schema.alternateName).toEqual(["IsaacAVazquez"]);
  });

  it("keeps education organizations free of role timing fields", () => {
    const schema = generateEnhancedPersonSchema({
      alumniOf: [
        {
          "@type": "CollegeOrUniversity",
          name: "Florida State University",
          startDate: "2014",
          endDate: "2018",
        },
      ],
    }) as Record<string, unknown>;

    expect(schema.alumniOf).toEqual([
      {
        "@type": "CollegeOrUniversity",
        name: "Florida State University",
        description: undefined,
      },
    ]);
    expect(JSON.stringify(schema)).not.toContain('"startDate"');
    expect(JSON.stringify(schema)).not.toContain('"endDate"');
  });

  it("gives each breadcrumb trail a page-specific id", () => {
    const schema = generateBreadcrumbSchema([
      { name: "Home", url: "/" },
      { name: "Writing", url: "/writing" },
    ]) as Record<string, unknown>;

    expect(schema["@id"]).toBe(
      "https://isaacvazquez.com/writing#breadcrumb"
    );
  });

  it("emits profile freshness and mainEntity when a reviewed date is supplied", () => {
    const schema = generateProfilePageSchema({
      person: { name: "Isaac Vazquez" },
      lastReviewed: "2026-05-01",
    }) as Record<string, unknown>;

    expect(schema.dateModified).toBe("2026-05-01T00:00:00Z");
    expect((schema.mainEntity as Record<string, unknown>)["@type"]).toBe(
      "Person"
    );
  });

  it("passes a full ISO datetime reviewed date through unchanged", () => {
    const schema = generateProfilePageSchema({
      person: { name: "Isaac Vazquez" },
      lastReviewed: "2026-05-01T14:30:00-07:00",
    }) as Record<string, unknown>;

    expect(schema.dateModified).toBe("2026-05-01T14:30:00-07:00");
  });
});

describe("generateArticleSchema (rich fields)", () => {
  it("normalizes images, multiple authors, keywords, and metadata blocks", () => {
    const schema = generateArticleSchema({
      headline: "Piece",
      image: ["a.png", "b.png"],
      author: [{ name: "Isaac" }, stringAuthor("Guest Writer")],
      publisher: { name: "Self", url: "https://isaacvazquez.com" },
      articleSection: "Essays",
      articleBody: "Body text",
      wordCount: 1200,
      keywords: ["a", "b"],
      about: [{ "@type": "Thing", name: "AI" }],
      mentions: [{ "@type": "Thing", name: "Next.js" }],
      speakable: { "@type": "SpeakableSpecification", cssSelector: [".x"] },
      genre: "Technical",
      audience: { "@type": "Audience", audienceType: "PMs" },
    }) as Record<string, unknown>;

    expect(schema.image).toEqual(["a.png", "b.png"]);
    expect(Array.isArray(schema.author)).toBe(true);
    expect((schema.author as unknown[]).length).toBe(2);
    expect(schema.articleSection).toBe("Essays");
    expect(schema.wordCount).toBe(1200);
    expect(schema.keywords).toBe("a, b");
    expect(schema.genre).toBe("Technical");
    expect((schema.publisher as Record<string, unknown>).url).toBe(
      "https://isaacvazquez.com"
    );
  });

  it("unwraps a single author into an object rather than an array", () => {
    const schema = generateArticleSchema({
      headline: "Piece",
      author: stringAuthor("Solo Author"),
      keywords: stringKeywords("single-string"),
    }) as Record<string, unknown>;

    expect(Array.isArray(schema.author)).toBe(false);
    expect((schema.author as Record<string, unknown>).name).toBe("Solo Author");
    expect(schema.keywords).toBe("single-string");
  });

  it("defaults publisher to the canonical person entity when none is passed", () => {
    const schema = generateArticleSchema({
      headline: "Piece without publisher",
      author: stringAuthor("Isaac Vazquez"),
    }) as Record<string, unknown>;

    expect(schema.publisher).toEqual({
      "@type": "Person",
      "@id": "https://isaacvazquez.com/about#person",
      name: "Isaac Vazquez",
      url: "https://isaacvazquez.com/about",
    });
  });
});

describe("generateFAQSchema", () => {
  it("builds question/answer pairs with optional author and date", () => {
    const schema = generateFAQSchema([
      { question: "Q1?", answer: "A1", dateCreated: "2026-01-01" },
      { question: "Q2?", answer: "A2", author: { name: "Isaac" } },
    ]) as Record<string, unknown>;

    const entities = schema.mainEntity as Array<Record<string, unknown>>;
    expect(entities).toHaveLength(2);
    const first = entities[0].acceptedAnswer as Record<string, unknown>;
    expect(first.dateCreated).toBe("2026-01-01");
    const second = entities[1].acceptedAnswer as Record<string, unknown>;
    expect((second.author as Record<string, unknown>).name).toBe("Isaac");
  });
});

describe("generateBreadcrumbSchema", () => {
  it("resolves relative and absolute item urls", () => {
    const schema = generateBreadcrumbSchema([
      { name: "Home", url: "/" },
      { name: "External", url: "https://example.com", position: 5 },
    ]) as Record<string, unknown>;

    const items = schema.itemListElement as Array<Record<string, unknown>>;
    expect(items[0].item).toBe("https://isaacvazquez.com/");
    expect(items[1].item).toBe("https://example.com");
    expect(items[1].position).toBe(5);
  });
});

describe("generateItemListSchema", () => {
  it("counts items and includes optional per-item fields", () => {
    const schema = generateItemListSchema({
      name: "Portfolio",
      items: [
        { name: "One", url: "/one", description: "d" },
        { name: "Two", url: "/two" },
      ],
    }) as Record<string, unknown>;

    expect(schema.numberOfItems).toBe(2);
    const items = schema.itemListElement as Array<Record<string, unknown>>;
    expect(items[0].description).toBe("d");
    expect(items[1].description).toBeUndefined();
  });
});

describe("profile structured data", () => {
  it("combines expertise and declared topics in order without repeating names", () => {
    const schema = generateEnhancedPersonSchema({
      knowsAbout: ["Testing", "Product", "Testing"],
      expertise: [{ name: "Product", yearsExperience: 2 }, { name: "Accessibility" }],
    });
    expect(schema.knowsAbout).toEqual(["Testing", "Product", "Accessibility"]);
  });

  it("preserves canonical profile data when optional collections are empty", () => {
    expect(generateEnhancedPersonSchema({
      knowsAbout: [], expertise: [], awards: [], alumniOf: [], affiliation: [], memberOf: [], hasOccupation: [],
    })).toEqual(generateEnhancedPersonSchema({}));
  });

  it("attaches contact and identity fields to the canonical person in the profile", () => {
    const person = {
      name: "Example Author", alternateName: "EA", description: "Writer", jobTitle: "Editor",
      image: "https://example.org/photo.jpg", sameAs: ["https://example.org/author"],
      email: "editor@example.org", telephone: "+1 202 555 0100", address: { addressLocality: "Oakland" },
      seeks: "Editorial work",
    };
    const page = generateProfilePageSchema({ person, description: "Author page" });
    expect(page).toMatchObject({
      description: "Author page", name: "Example Author | Professional Profile",
      mainEntity: {
        ...person, "@type": "Person", "@id": "https://isaacvazquez.com/about#person",
        address: { "@type": "PostalAddress", addressLocality: "Oakland" },
      },
    });
    expect(generateEnhancedPersonSchema({})).not.toHaveProperty("telephone");
  });

  it("keeps text and organizational awarders distinct and omits absent dates", () => {
    const awarder = { name: "Local Foundation", "@type": "NonprofitOrganization" } as const;
    const schema = generateEnhancedPersonSchema({
      awards: [
        { name: "First", awarder, dateAwarded: "2025-01-01" },
        { name: "Second", awarder: "Readers" }, { name: "Third" },
      ],
    });
    expect(JSON.parse(JSON.stringify(schema.award))).toEqual([
      { "@type": "Award", name: "First", awarder, dateAwarded: "2025-01-01" },
      { "@type": "Award", name: "Second", awarder: "Readers" },
      { "@type": "Award", name: "Third" },
    ]);
  });

  it("separates memberships, affiliations and the employer and retains explicit organization types", () => {
    const school = { "@type": "CollegeOrUniversity", name: "University", url: "https://school.example.org" } as const;
    const employer = {
      name: "Example Company", description: "Publisher", url: "https://example.org",
      address: { addressCountry: "US" },
    };
    const group = { name: "Writers", description: "Local group", url: "https://group.example.org" };
    const schema = generateEnhancedPersonSchema({
      affiliation: [school, group], worksFor: employer, memberOf: [group, school],
      alumniOf: [{ ...school, address: { addressLocality: "Berkeley" }, degree: "BA" }],
    });
    expect(schema.worksFor).toEqual({ "@type": "Organization", ...employer });
    expect(schema.affiliation).toEqual([school, { "@type": "Organization", ...group }]);
    expect(schema.memberOf).toEqual([{ "@type": "Organization", ...group }, school]);
    expect(schema.alumniOf).toEqual([{ ...school, address: { addressLocality: "Berkeley" } }]);
  });

  it("keeps employment dates and responsibilities on the role, leaving an ongoing role open", () => {
    const role = {
      "@type": "Role" as const, name: "Editor", skills: ["Editing"], responsibilities: ["Review"],
      occupationLocation: { "@type": "City" as const, name: "Oakland" },
      startDate: "2024-01", endDate: "2025-02", employer: { name: "Example Press" },
    };
    const schema = generateEnhancedPersonSchema({
      hasOccupation: [role, { "@type": "Occupation", name: "Writer", startDate: "2025-03" }],
    });
    expect(JSON.parse(JSON.stringify(schema.hasOccupation))).toEqual([
      role, { "@type": "Occupation", name: "Writer", startDate: "2025-03" },
    ]);
  });
});

describe("structured data defaults and explicit overrides", () => {
  it("keeps an explicit access restriction, language and revision date on an article", () => {
    const schema = generateArticleSchema({
      headline: "Ensayo", inLanguage: "es", isAccessibleForFree: false,
      image: "cover.jpg", datePublished: "2026-01-01", dateModified: "2026-04-15",
      publisher: { name: "Example Press" },
    });
    expect(schema).toMatchObject({
      inLanguage: "es", isAccessibleForFree: false, image: ["cover.jpg"],
      datePublished: "2026-01-01", dateModified: "2026-04-15",
    });
    expect(schema.publisher).toEqual({ "@type": "Organization", name: "Example Press" });
  });

  it("keeps a known modification date without inventing publication details or empty topic lists", () => {
    const schema = generateArticleSchema({
      headline: "Archived", dateModified: "2025-01-01", mentions: [], about: [],
    });
    expect(schema.dateModified).toBe("2025-01-01");
    expect(schema).not.toHaveProperty("datePublished");
    expect(schema).not.toHaveProperty("mentions");
    expect(schema).not.toHaveProperty("about");
  });

  it("distinguishes an omitted FAQ author from an unnamed or legacy text author", () => {
    const faq = generateFAQSchema([
      { question: "One?", answer: "First" },
      { question: "Two?", answer: "Second", author: {} },
      { question: "Three?", answer: "Third", author: stringAuthor("Guest") },
    ]);
    const answers = faq.mainEntity.map((item) => item.acceptedAnswer);
    expect(answers[0]).not.toHaveProperty("author");
    expect(answers[1].author).toEqual({ "@type": "Person", name: "Isaac Vazquez" });
    expect(answers[2].author).toEqual({ "@type": "Person", name: "Guest" });
  });

  it("uses the site root for an empty breadcrumb trail", () => {
    expect(generateBreadcrumbSchema([])).toMatchObject({
      "@id": "https://isaacvazquez.com#breadcrumb", itemListElement: [],
    });
  });

  it("preserves absolute list positions and collection URLs on paginated lists", () => {
    const url = "https://example.org/archive?page=3";
    const schema = generateItemListSchema({
      name: "Archive", url, items: [{ name: "Entry", url: "https://example.org/entry", position: 21 }],
    });
    expect(schema).toMatchObject({ url, numberOfItems: 1, itemListElement: [{ position: 21, name: "Entry" }] });
  });
});
