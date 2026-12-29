import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../../src/lib/markdown/Markdown";
import { checkMarkdown, normalizeMarkdown } from "../../src/lib/markdown/policy";

const html = (s: string) => renderToStaticMarkup(<Markdown>{s}</Markdown>);
const codes = (s: string) => checkMarkdown(s).map((i) => i.code);

describe("text only", () => {
  it.each([
    ["![cat](https://x.test/a.png)", "IMAGE"],
    ["![cat][ref]\n\n[ref]: https://x.test/a.png", "IMAGE"],
    ["hello <img src=x onerror=alert(1)>", "HTML"],
    ["<script>alert(1)</script>", "HTML"],
    ["<iframe src=https://x.test></iframe>", "HTML"],
    ["<video src=a.mp4></video>", "HTML"],
    ["[click](javascript:alert(1))", "UNSAFE_LINK"],
    ["[click](JaVaScRiPt:alert(1))", "UNSAFE_LINK"],
    ["[click](data:text/html;base64,PHNjcmlwdD4=)", "UNSAFE_LINK"],
    ["[a][r]\n\n[r]: javascript:alert(1)", "UNSAFE_LINK"],
    ["[x](//evil.test/a)", "UNSAFE_LINK"],
  ])("server rejects %s", (src, code) => expect(codes(src)).toContain(code));

  it.each(["2 < 3 and 5 > 4", "I <3 this", "`<img src=x>` in code", "```html\n<script>alert(1)</script>\n```", "[docs](https://x.test/a?b=1)", "[mail](mailto:a@x.test)", "[here](/?post=1)", "https://x.test/plain", "`![alt](x)`"])(
    "server accepts %s", (src) => expect(codes(src)).toEqual([]));

  it("renderer is safe even without the server check", () => {
    const out = html(["![cat](https://x.test/a.png)", "<img src=x onerror=alert(1)>", "<script>alert(1)</script>", "[c](javascript:alert(1))", "- [ ] task", "text[^1]\n\n[^1]: note"].join("\n\n"));
    expect(out).not.toMatch(/<img|<script|<iframe|<input|javascript:|onerror/i);
    expect(out).toContain("<p>c</p>");
  });
  it("shifts headings so the page keeps one h1", () => expect(html("# A\n\n## B")).toBe("<h2>A</h2>\n<h3>B</h3>"));
  it("marks external links and leaves internal ones alone", () => {
    expect(html("[a](https://x.test)")).toContain('rel="nofollow ugc noopener noreferrer"');
    expect(html("[a](/@hannah_greer)")).toBe('<p><a href="/@hannah_greer">a</a></p>');
  });
  it("normalizes whitespace only", () => expect(normalizeMarkdown("a  \r\n\r\n\r\n\r\nb\u200b\n")).toBe("a\n\nb"));
});
