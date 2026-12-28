import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ALLOWED_ELEMENTS, safeUrl } from "./policy";

/** The only content renderer in the app: posts, comments, preview, Trash, profiles. Never uses innerHTML. */
export function Markdown({ children, headingOffset = 1 }: { children: string; headingOffset?: 1 | 2 }) {
  const H = (level: number) => `h${Math.min(6, level + headingOffset)}` as "h2";
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      allowedElements={[...ALLOWED_ELEMENTS]}
      skipHtml
      unwrapDisallowed
      urlTransform={(url) => safeUrl(url)}
      components={{
        h1: H(1), h2: H(2), h3: H(3), h4: H(4),
        a: ({ href, children }) => href
          ? <a href={href} {...(/^https?:/i.test(href) ? { rel: "nofollow ugc noopener noreferrer", target: "_blank" } : {})}>{children}</a>
          : <>{children}</>,
        pre: ({ children }) => <pre tabIndex={0}>{children}</pre>, // long code scrolls sideways, so it must be reachable by keyboard
        table: ({ children }) => <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
