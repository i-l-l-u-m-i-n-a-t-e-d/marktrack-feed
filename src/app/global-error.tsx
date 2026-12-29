"use client";
/** Replaces the whole document when even the layout fails, so it brings its own few styles. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: "20vh auto", maxWidth: "36rem", padding: "0 1.25rem", font: "1.125rem/1.6 Georgia, serif", background: "#fffcf0", color: "#100f0f" }}>
        <title>Palimpsest</title>
        <h1 style={{ fontSize: "2rem", lineHeight: 1.25 }}>The page did not load</h1>
        <p>Something went wrong on our side. Nothing you wrote is lost.</p>
        <button onClick={reset} style={{ font: "inherit", padding: "0.4rem 1rem", cursor: "pointer" }}>Try again</button>
      </body>
    </html>
  );
}
