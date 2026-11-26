import { renderToStaticMarkup } from "react-dom/server";
import RootLayout, { metadata } from "@/app/layout";

describe("root layout", () => {
  it("sets the document language and metadata", () => {
    const html = renderToStaticMarkup(
      <RootLayout><p>Page content</p></RootLayout>
    );

    expect(html).toContain('<html lang="en">');
    expect(html).toContain("Page content");
    expect(metadata.title).toBe("Kanban Studio");
  });
});
