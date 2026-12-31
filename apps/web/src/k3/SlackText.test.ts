import { describe, expect, it } from "vite-plus/test";

import { slackBlocks } from "./SlackText";

describe("slackBlocks", () => {
  it("cuts a message into text, code blocks and quotes", () => {
    const blocks = slackBlocks(
      "1. Login:\n\n```gcloud auth login```\n\n2. Set:\n\n```A_B=1\nC_D=2```\n&gt; quoted one\n&gt; quoted two\nafter &amp; done",
    );
    expect(blocks.map(({ kind, text }) => [kind, text])).toEqual([
      ["text", "1. Login:"],
      ["code", "gcloud auth login"],
      ["text", "2. Set:"],
      ["code", "A_B=1\nC_D=2"],
      ["quote", "quoted one\nquoted two"],
      ["text", "after & done"],
    ]);
  });
});
