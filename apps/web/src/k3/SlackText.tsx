// K3: a Slack message shown the way Slack shows it: bold, italic, struck text, code, code
// blocks, quotes and links. Slack's own markers are read, nothing else is interpreted.
import type { ReactNode } from "react";

export type SlackBlock = { kind: "text" | "quote" | "code"; text: string; at: number };

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">" };
const decode = (text: string) => text.replace(/&(?:amp|lt|gt);/g, (found) => ENTITIES[found]!);

/** The message cut into paragraphs, quotes (lines starting with ">") and code blocks. */
export function slackBlocks(raw: string): SlackBlock[] {
  const blocks: SlackBlock[] = [];
  let at = 0;
  for (const [index, part] of raw.split("```").entries()) {
    const start = at;
    at += part.length + 3;
    if (index % 2 === 1) {
      const code = decode(part).replace(/^\n+|\n+$/g, "");
      if (code) blocks.push({ kind: "code", text: code, at: start });
      continue;
    }
    let offset = start;
    for (const line of part.split("\n")) {
      const lineAt = offset;
      offset += line.length + 1;
      const quoted = /^\s*(?:&gt;|>) ?/.exec(line);
      const kind = quoted ? "quote" : "text";
      const text = decode(quoted ? line.slice(quoted[0].length) : line);
      const last = blocks.at(-1);
      if (last && last.kind === kind && last.at >= start) last.text += `\n${text}`;
      else blocks.push({ kind, text, at: lineAt });
    }
  }
  return blocks
    .map((block) =>
      block.kind === "code" ? block : { ...block, text: block.text.replace(/^\n+|\n+$/g, "") },
    )
    .filter((block) => block.text.trim() !== "");
}

const INLINE =
  /(https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]])|`([^`\n]+)`|(?<![\w*])\*(\S(?:[^*\n]*\S)?)\*(?![\w*])|(?<![\w_])_(\S(?:[^_\n]*\S)?)_(?![\w_])|(?<![\w~])~(\S(?:[^~\n]*\S)?)~(?![\w~])/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let from = 0;
  for (const found of text.matchAll(INLINE)) {
    const [whole, link, code, bold, italic, struck] = found;
    if (found.index > from) out.push(text.slice(from, found.index));
    const key = `${found.index}`;
    if (link)
      out.push(
        <a key={key} href={link} target="_blank" rel="noreferrer noopener">
          {link}
        </a>,
      );
    else if (code) out.push(<code key={key}>{code}</code>);
    else if (bold) out.push(<strong key={key}>{inline(bold)}</strong>);
    else if (italic) out.push(<em key={key}>{inline(italic)}</em>);
    else if (struck) out.push(<s key={key}>{inline(struck)}</s>);
    from = found.index + whole.length;
  }
  if (from < text.length) out.push(text.slice(from));
  return out;
}

export function SlackText({ text }: { text: string }) {
  return (
    <div data-k3-slack-said>
      {slackBlocks(text).map((block) =>
        block.kind === "code" ? (
          <pre key={block.at}>{block.text}</pre>
        ) : block.kind === "quote" ? (
          <blockquote key={block.at}>{inline(block.text)}</blockquote>
        ) : (
          <p key={block.at}>{inline(block.text)}</p>
        ),
      )}
    </div>
  );
}
