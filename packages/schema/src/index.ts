// Everything other packages may use from @lemmaboard/schema.
export { idSchema, newId, type Id } from './ids.ts';
export {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  changePasswordRequestSchema,
  currentUserSchema,
  emailSchema,
  loginRequestSchema,
  newPasswordSchema,
  userRoleSchema,
  type ChangePasswordRequest,
  type CurrentUser,
  type LoginRequest,
  type UserRole,
} from './auth.ts';
export {
  PAGE_CONTENT_VERSION,
  PageContentError,
  emptyPageContent,
  migratePageContent,
  pageContentSchema,
  type PageContent,
} from './page-content.ts';
export {
  PALETTE_COLOURS,
  PALETTE_LABELS,
  paletteColourSchema,
  paletteCssName,
  type PaletteColour,
} from './palette.ts';
export {
  DEFAULT_PAPER_SIZE,
  DEFAULT_PAPER_TEMPLATE,
  MAX_PAPER_MM,
  MIN_PAPER_MM,
  PAPER_PRESETS,
  PAPER_TEMPLATES,
  PAPER_TEMPLATE_LABELS,
  paperSizeSchema,
  paperTemplateSchema,
  presetSize,
  type Orientation,
  type PaperPreset,
  type PaperSize,
  type PaperTemplate,
} from './paper.ts';
export { MAX_RAIL_LABEL_LENGTH, makeRailLabel, railLabelSchema } from './rail-label.ts';
export {
  compareSortKeys,
  sortKeyBetween,
  sortKeySchema,
  sortKeysBetween,
  type SortKey,
} from './sort-keys.ts';
