import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render } from "../../test/render";
import { K3BrandMark } from "./K3BrandMark";

describe("K3BrandMark", () => {
  it("shows Klaudia's portrait and her name, painted with the banner's gradient", async () => {
    await using screen = await render(<K3BrandMark onBackdrop={false} />);
    const name = screen.getByText("klaudia");
    await expect.element(name).toBeVisible();
    expect(getComputedStyle(name.element()).backgroundImage).toContain("linear-gradient");
    const portrait = screen.container.querySelector("img");
    await expect.poll(() => portrait?.naturalWidth).toBe(96);
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
