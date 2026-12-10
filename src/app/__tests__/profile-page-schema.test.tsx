import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AboutPage from "@/app/about/page";
import ResumePage from "@/app/resume/page";

jest.mock("@/components/catalog97/Catalog97About", () => ({ Catalog97About: () => null }));
jest.mock("@/components/catalog97/Catalog97Resume", () => ({ Catalog97Resume: () => null }));

/** The page's ProfilePage JSON-LD exactly as it prints. */
function profilePageJsonLd(page: ReactElement): string {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(page);
  const blocks = Array.from(host.querySelectorAll('script[type="application/ld+json"]'))
    .map((script) => script.textContent ?? "")
    .filter((text) => text.includes('"@type":"ProfilePage"'));
  expect(blocks).toHaveLength(1);
  return blocks[0];
}

describe("ProfilePage JSON-LD on About and Résumé", () => {
  it("prints the About block unchanged", () => {
    expect(profilePageJsonLd(<AboutPage />)).toMatchInlineSnapshot(`"{"@context":"https://schema.org","@type":"ProfilePage","@id":"https://isaacvazquez.com/about#profilepage","url":"https://isaacvazquez.com/about","name":"Isaac Vazquez | Professional Profile","description":"Isaac Vazquez is a second-year Berkeley Haas MBA candidate moving into product, with six years in campaign data and QA and a summer 2026 growth internship at Juno.","dateModified":"2026-10-19T00:00:00Z","mainEntity":{"@context":"https://schema.org","@type":"Person","@id":"https://isaacvazquez.com/about#person","name":"Isaac Vazquez","givenName":"Isaac","familyName":"Vazquez","alternateName":["IsaacAVazquez"],"jobTitle":"UC Berkeley Haas MBA Candidate","description":"Isaac Vazquez is a second-year Berkeley Haas MBA candidate moving into product, with six years in campaign data and QA and a 2026 growth internship at Juno.","disambiguatingDescription":"UC Berkeley Haas MBA candidate based in Berkeley, California, moving into product roles after six years across civic technology, QA, analytics, and SaaS.","url":"https://isaacvazquez.com/about","image":"https://isaacvazquez.com/images/headshot-home.webp","sameAs":["https://github.com/IsaacAVazquez","https://www.linkedin.com/in/isaac-vazquez/"],"address":{"@type":"PostalAddress","addressLocality":"Berkeley","addressRegion":"CA","addressCountry":"US"},"affiliation":[{"@type":"CollegeOrUniversity","name":"UC Berkeley Haas School of Business","description":"MBA Candidate (Class of 2027)","url":"https://haas.berkeley.edu/"}],"alumniOf":[{"@type":"CollegeOrUniversity","name":"Florida State University","description":"Bachelor of Arts - Political Science and International Affairs","url":"https://www.fsu.edu/"}],"knowsAbout":["Product Management","Product Strategy","AI Workflows","Agentic AI Products","Quality Engineering","Test Automation","Data Analytics","Fintech Product Development","Investment Research Tools","Civic Technology","Cross-functional Leadership","User Research"],"email":"IsaacVazquez@berkeley.edu"}}"`);
  });

  it("prints the Résumé block unchanged", () => {
    expect(profilePageJsonLd(<ResumePage />)).toMatchInlineSnapshot(`"{"@context":"https://schema.org","@type":"ProfilePage","@id":"https://isaacvazquez.com/resume#profilepage","url":"https://isaacvazquez.com/resume","name":"Isaac Vazquez | Professional Profile","description":"Isaac Vazquez's résumé. He is a second-year Berkeley Haas MBA candidate with experience in QA systems, analytics, civic technology, and product growth.","dateModified":"2026-10-19T00:00:00Z","mainEntity":{"@context":"https://schema.org","@type":"Person","@id":"https://isaacvazquez.com/about#person","name":"Isaac Vazquez","givenName":"Isaac","familyName":"Vazquez","alternateName":["IsaacAVazquez"],"jobTitle":"UC Berkeley Haas MBA Candidate","description":"Isaac Vazquez is a second-year Berkeley Haas MBA candidate moving into product, with six years in campaign data and QA and a 2026 growth internship at Juno.","disambiguatingDescription":"UC Berkeley Haas MBA candidate based in Berkeley, California, moving into product roles after six years across civic technology, QA, analytics, and SaaS.","url":"https://isaacvazquez.com/about","image":"https://isaacvazquez.com/images/headshot-home.webp","sameAs":["https://github.com/IsaacAVazquez","https://www.linkedin.com/in/isaac-vazquez/"],"address":{"@type":"PostalAddress","addressLocality":"Berkeley","addressRegion":"CA","addressCountry":"US"},"affiliation":[{"@type":"CollegeOrUniversity","name":"UC Berkeley Haas School of Business","description":"MBA Candidate (Class of 2027)","url":"https://haas.berkeley.edu/"}],"alumniOf":[{"@type":"CollegeOrUniversity","name":"Florida State University","description":"Bachelor of Arts - Political Science and International Affairs","url":"https://www.fsu.edu/"}],"knowsAbout":["Product Management","Product Strategy","AI Workflows","Agentic AI Products","Quality Engineering","Test Automation","Data Analytics","Fintech Product Development","Investment Research Tools","Civic Technology","Cross-functional Leadership","User Research"],"email":"IsaacVazquez@berkeley.edu"}}"`);
  });
});
