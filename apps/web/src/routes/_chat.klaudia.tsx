import { createFileRoute } from "@tanstack/react-router";

import { KlaudiaPage } from "../k3/KlaudiaPage";

export const Route = createFileRoute("/_chat/klaudia")({
  component: KlaudiaPage,
});
