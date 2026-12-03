import { studyConfigSchema } from "../../../shared/study.ts";
import { createSupabaseStudyStore } from "../../../server/study-supabase.ts";
import { createStudyEdgeHandler } from "./handler.ts";

export function serveStudy({
  origin,
  publishableKey,
  contact,
  deleteBy,
}: {
  origin: string;
  publishableKey: string;
  contact: string;
  deleteBy: string;
}) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !supabaseKey)
    throw new Error("Missing hosted Supabase environment.");
  if (new URL(origin).origin !== origin || !origin.startsWith("https://")) {
    throw new Error("The study origin must be an exact HTTPS origin.");
  }
  if (!publishableKey.startsWith("sb_publishable_")) {
    throw new Error("A Supabase publishable key is required.");
  }

  const config = studyConfigSchema.parse({ open: true, contact, deleteBy });
  const store = createSupabaseStudyStore(supabaseUrl, supabaseKey);
  Deno.serve(createStudyEdgeHandler({ origin, publishableKey, config, store }));
}
