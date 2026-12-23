import { z } from 'zod'

/** A fact that stays null until someone confirms it. */
const unconfirmed = z.string().trim().min(1).nullable()
const httpUrl = z.url({ protocol: /^https?$/ }).nullable()

const reuseTarget = z
  .string()
  .regex(/^room-\d{2}-[a-z0-9-]+\/[^/\\\s]+$/, 'must look like room-01-name/file.jpg')

/** Facts a spread can show. They are read from the item, so a spread never holds its own copy of one. */
export const SpreadFieldSchema = z.enum([
  'title', 'artist', 'date', 'medium', 'dimensions', 'accessionNumber', 'exhibition',
])

/** One opening of a booklet: words on the first page, the image or a detail of it on the second. */
export const CatalogueSpreadSchema = z.strictObject({
  title: z.string().trim().min(1),
  /** What the image shows, or what is still missing. Never an unsourced claim about the work. */
  notes: z.array(z.string().trim().min(1)),
  fields: z.array(SpreadFieldSchema).min(1).optional(),
  /** The part of the image to show, in image pixels. The whole image if left out. */
  region: z
    .strictObject({
      x: z.int().nonnegative(),
      y: z.int().nonnegative(),
      width: z.int().positive(),
      height: z.int().positive(),
    })
    .optional(),
})

/** wall: the drawer only. loupe: the drawer and close looking. booklet: both, plus the work's spreads. */
export const InspectionModeSchema = z.enum(['wall', 'loupe', 'booklet'])

export const RoomItemSchema = z.strictObject({
  id: z.string().min(1),
  order: z.int().positive(),
  /** File name only, relative to the room folder. */
  file: z.string().regex(/^[^/\\\s]+\.(jpe?g|png|webp)$/, 'must be an image file name without spaces or folders'),
  width: z.int().positive(),
  height: z.int().positive(),
  bytes: z.int().positive(),
  format: z.enum(['jpeg', 'png', 'webp']),
  title: unconfirmed,
  artist: unconfirmed,
  /** Nationality and life dates, as a source page gives them. */
  artistInfo: z.string().trim().min(1).optional(),
  date: unconfirmed,
  medium: unconfirmed,
  dimensions: unconfirmed,
  accessionNumber: unconfirmed,
  exhibition: unconfirmed,
  description: z.string(),
  altText: z.string(),
  /** draft: written from the image alone. reviewed: the project's owner has approved it. Required with any alt text. */
  altTextStatus: z.enum(['draft', 'reviewed']).optional(),
  sourceUrl: httpUrl,
  sourcePageUrl: httpUrl,
  /** Wording copied from the caption on sourcePageUrl, for display only. */
  captionCredit: z.string().trim().min(1).optional(),
  captionCopyright: z.string().trim().min(1).optional(),
  /** Set when this image intentionally repeats another room's, as "room-id/file". */
  reuseOf: reuseTarget.optional(),
  /** Taken from the original when a repeat leaves it out. Works without one get the loupe. */
  inspectionMode: InspectionModeSchema.optional(),
  catalogueSpreads: z.array(CatalogueSpreadSchema).min(1).optional(),
  todo: z.array(z.string()),
}).superRefine((item, ctx) => {
  if (Boolean(item.altText.trim()) !== Boolean(item.altTextStatus)) {
    ctx.addIssue({ code: 'custom', path: ['altTextStatus'], message: 'must be set when there is altText, and only then' })
  }
  if (item.inspectionMode === 'booklet' && !item.catalogueSpreads) {
    ctx.addIssue({ code: 'custom', path: ['catalogueSpreads'], message: 'required when inspectionMode is booklet' })
  }
  if (item.catalogueSpreads && item.inspectionMode !== 'booklet') {
    ctx.addIssue({ code: 'custom', path: ['inspectionMode'], message: 'must be booklet when there are catalogueSpreads' })
  }
  item.catalogueSpreads?.forEach(({ region }, index) => {
    if (region && (region.x + region.width > item.width || region.y + region.height > item.height)) {
      ctx.addIssue({ code: 'custom', path: ['catalogueSpreads', index, 'region'], message: 'goes outside the image' })
    }
  })
})

export const RoomMetaSchema = z
  .strictObject({
    id: z.string().regex(/^room-\d{2}-[a-z0-9-]+$/, 'must look like room-01-name'),
    order: z.int().positive(),
    title: unconfirmed,
    description: z.string(),
    /** Path relative to public/. */
    doorImage: z.string().regex(/^assets\/lobby\/[^/\\\s]+$/, 'must be a file in assets/lobby/'),
    todo: z.array(z.string()),
    items: z.array(RoomItemSchema).min(1),
  })
  .superRefine((room, ctx) => {
    for (const key of ['id', 'order', 'file'] as const) {
      const seen = new Set<string | number>()
      room.items.forEach((item, index) => {
        if (seen.has(item[key])) {
          ctx.addIssue({ code: 'custom', path: ['items', index, key], message: `duplicate ${key}: ${item[key]}` })
        }
        seen.add(item[key])
      })
    }
  })

export type CatalogueSpread = z.infer<typeof CatalogueSpreadSchema>
export type SpreadField = z.infer<typeof SpreadFieldSchema>
export type RoomItem = z.infer<typeof RoomItemSchema>
export type RoomMeta = z.infer<typeof RoomMetaSchema>

function parseWith<T>(schema: z.ZodType<T>, data: unknown, source: string): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    throw new Error(`Invalid data in ${source}:\n${z.prettifyError(result.error)}`, { cause: result.error })
  }
  return result.data
}

/** Validates raw meta.json data. Throws an error that names the source and every bad field. */
export function parseRoomMeta(data: unknown, source = 'meta.json'): RoomMeta {
  return parseWith(RoomMetaSchema, data, source)
}
