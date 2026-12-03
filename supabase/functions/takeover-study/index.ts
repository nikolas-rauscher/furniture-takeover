import { serveStudy } from "./bootstrap.ts";

serveStudy({
  origin: Deno.env.get("STUDY_ORIGIN") ?? "",
  publishableKey: Deno.env.get("STUDY_PUBLISHABLE_KEY") ?? "",
  contact: Deno.env.get("STUDY_CONTACT") ?? "",
  deleteBy: Deno.env.get("STUDY_DELETE_BY") ?? "",
});
