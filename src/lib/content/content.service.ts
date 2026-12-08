import { cache } from "react";

import z from "zod";

import { Locale } from "@/types";
import { SectionKey } from "@/constants";
import { QueryValue } from "@/lib/db/types";
import { logger } from "@/lib/logger/logger";
import { databaseClient } from "@/lib/database/database-client";
import { languageService } from "@/lib/language/language.service";
import { getDefaultContent } from "@/lib/content/content.defaults";

export type ActionResponse<T = void> = { success: true; data?: T } | { success: false; error: string };

/** Parameters for {@link contentService.get}. */
interface GetSafeParams<Schema extends z.ZodType> {
  /** Locale of the content row to read. */
  locale: Locale;
  /** Zod schema the stored (or default) content is validated against. */
  schema: Schema;
  /** Key of the content section to read. */
  section: SectionKey;
}

/** Parameters for {@link contentService.save}. */
interface SaveParams<Schema extends z.ZodType> {
  /** Locale of the content row to write. */
  locale: Locale;
  /** Zod schema the raw content is validated against before it is persisted. */
  schema: Schema;
  /** Unvalidated content, typically straight from a form submission. */
  rawContent: unknown;
  /** Key of the content section to write. */
  sectionKey: SectionKey;
}

/**
 * Parses a JSON string stored in the `content` column (double-encoded content).
 *
 * @param value - JSON string to parse.
 * @returns The parsed value, or `null` if `value` is not valid JSON.
 */
const safeParseContent = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

/**
 * Finds the `site_content` row for a section and locale (cached per request).
 *
 * Rows are looked up regardless of `is_active`, so a deactivated section is not mistaken for a
 * missing one (which would fall back to the default content).
 *
 * @param sectionKey - Key of the content section.
 * @param locale - Locale of the content row.
 * @returns The row (`id`, `content`, `updated_at`, `is_active`) if it exists, `null` if no row
 * exists for the section/locale, or `undefined` if the database lookup failed.
 */
const _findContentRecord = cache(async (sectionKey: SectionKey, locale: Locale) => {
  const languageRow = await languageService.ensure(locale);

  const { data, error } = await databaseClient
    .from("site_content")
    .select("id, content, updated_at, is_active")
    .eq("section_key", sectionKey)
    .eq("language_id", languageRow.id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.error({ sectionKey, locale, error }, "Failed to find content record");

    return undefined;
  }

  return data;
});

const normalizeTimestampToIsoUtc = (value: string | Date): string | null => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  const trimmed = value.trim();
  const withT = trimmed.includes("T") ? trimmed : trimmed.replaceAll(" ", "T");

  const normalized = /(?:[zZ]|[+-]\d{2}:\d{2})$/.test(withT) ? withT : `${withT}Z`;

  const date = new Date(normalized);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
};

export const contentService = {
  async getBatchWithLatestTimestamps({
    locale,
    sections,
  }: {
    locale: Locale;
    sections: SectionKey[];
  }): Promise<Record<string, string>> {
    if (!sections.length) {
      return {};
    }

    try {
      const languageRow = await languageService.ensure(locale);

      const { data, error } = await databaseClient
        .from("site_content")
        .select("section_key, updated_at")
        .eq("is_active", true)
        .eq("language_id", languageRow.id)
        .in("section_key", sections)
        .order("updated_at", { ascending: false });

      if (error) {
        logger.error({ locale, sections, error }, "Failed to fetch batch timestamps");

        return {};
      }

      if (!data) {
        return {};
      }

      const timestampMap: Record<string, string> = {};

      for (const record of data) {
        const sectionKey = record.section_key as string;
        const updatedAt = record.updated_at as string;

        if (sectionKey && updatedAt && !timestampMap[sectionKey]) {
          const normalized = normalizeTimestampToIsoUtc(updatedAt);

          if (normalized !== null) {
            timestampMap[sectionKey] = normalized;
          }
        }
      }

      return timestampMap;
    } catch (error) {
      logger.error({ locale, sections, error }, "Unexpected error in getBatchWithLatestTimestamps");

      return {};
    }
  },

  /**
   * Returns the last-update timestamp of an active section for the given `locale` and `section`.
   *
   * @returns The `updated_at` value as an ISO 8601 UTC string, or `null` if the section is missing,
   * deactivated, the lookup failed, or the stored timestamp is invalid.
   */
  async getUpdatedAt({ locale, section }: { locale: Locale; section: SectionKey }): Promise<string | null> {
    const record = await _findContentRecord(section, locale);

    if (!record?.updated_at || record.is_active === false) {
      return null;
    }

    return normalizeTimestampToIsoUtc(record.updated_at as string);
  },

  /**
   * Reads and validates the content of a section.
   *
   * Falls back to the defaults from `getDefaultContent` only when no row exists for the section and
   * locale. A deactivated row, a failed lookup, unparsable content or content that does not match
   * the schema all yield `null`. Arguments are described on {@link GetSafeParams}.
   *
   * @returns The validated content, or `null` if it is unavailable or invalid.
   */
  async get<Schema extends z.ZodType>({
    locale,
    schema,
    section,
  }: GetSafeParams<Schema>): Promise<z.infer<Schema> | null> {
    const record = await _findContentRecord(section, locale);

    if (record === undefined) {
      return null;
    }

    let rawContent: unknown;

    if (record === null) {
      rawContent = getDefaultContent(section, locale);
    } else if (record.is_active === false || !record.content) {
      return null;
    } else {
      rawContent = typeof record.content === "string" ? safeParseContent(record.content) : record.content;
    }

    if (!rawContent) {
      return null;
    }

    const parsed = schema.safeParse(rawContent);

    if (!parsed.success) {
      logger.error({ section, error: z.flattenError(parsed.error) }, "Invalid section content");

      return null;
    }

    return parsed.data;
  },

  /**
   * Validates content and inserts or updates the section row for the given locale.
   * Arguments are described on {@link SaveParams}.
   *
   * @returns `{ success: true, data }` with the validated content, or `{ success: false, error }`
   * if validation, the lookup, or the database write fails.
   */
  async save<Schema extends z.ZodType>({
    locale,
    schema,
    sectionKey,
    rawContent,
  }: SaveParams<Schema>): Promise<ActionResponse<z.infer<Schema>>> {
    try {
      const parsed = schema.safeParse(rawContent);

      if (!parsed.success) {
        logger.error({ sectionKey, error: z.flattenError(parsed.error) }, "Invalid form data before save");

        return { success: false, error: "Invalid form data" };
      }

      const content = parsed.data;

      const record = await _findContentRecord(sectionKey, locale);

      if (record === undefined) {
        return { success: false, error: `Error finding section ${sectionKey}` };
      }

      if (record?.id) {
        const { error } = await databaseClient
          .from("site_content")
          .update({ content: content as QueryValue, is_active: true, updated_at: new Date().toISOString() })
          .eq("id", record?.id);

        if (error) {
          logger.error({ sectionKey, error }, "Failed to update section content");

          return { success: false, error: `Error saving section ${sectionKey}` };
        }
      } else {
        const languageRow = await languageService.ensure(locale);

        const { error } = await databaseClient.from("site_content").insert({
          section_key: sectionKey,
          content: content as QueryValue,
          is_active: true,
          language_id: languageRow.id,
        });

        if (error) {
          logger.error({ sectionKey, error }, "Failed to insert section content");

          return { success: false, error: `Error saving section ${sectionKey}` };
        }
      }

      return { success: true, data: content };
    } catch (error) {
      logger.error({ sectionKey, error }, "Error saving section");

      return { success: false, error: `Error saving section ${sectionKey}` };
    }
  },
};
