import type { SupabaseClient } from "@supabase/supabase-js";

/** Returns how many reports were written in the folder. */
export function exportReports(
  client: SupabaseClient,
  folder: string,
  all?: boolean,
): Promise<number>;
