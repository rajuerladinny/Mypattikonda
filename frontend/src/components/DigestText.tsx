import { Fragment } from "react";

/** A WhatsApp-style message as the page shows it: *bold* in bold, links as links, lines kept. */
export function DigestText({ text, lang }: { text: string; lang?: string }) {
  return (
    <div lang={lang} style={{ whiteSpace: "pre-wrap", lineHeight: 1.6, overflowWrap: "anywhere" }}>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {line.split(/(\*[^*\n]+\*|https?:\/\/\S+)/g).map((part, j) =>
            /^\*[^*]+\*$/.test(part) ? <strong key={j}>{part.slice(1, -1)}</strong>
              : /^https?:\/\//.test(part) ? <a key={j} href={part}>{part}</a> : part)}
          {"\n"}
        </Fragment>
      ))}
    </div>
  );
}

export const waLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
