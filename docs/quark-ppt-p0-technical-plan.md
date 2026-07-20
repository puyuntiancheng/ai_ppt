# Quark PPT P0 Technical Plan

## Goal

Deliver a resumable four-step workflow: create from a topic or document, edit a
structured outline, generate with a selected template, then refine individual
slides with AI before exporting PPTX or PDF.

The existing Deck JSON remains the rendering and editing source of truth.
`GenerationPlan` is persisted beside it so AI operations can work from structured
content without reverse-engineering rendered elements on every request.

## Architecture

```text
Project input -> Outline -> GenerationPlan(PageSpec[]) -> Deck JSON
                                              |              |
                                              +-- slide AI ---+
```

- `Project.templateId` and `Project.outlineJson` make the creation flow resumable.
- `Deck.pageSpecsJson` and `DeckVersion.pageSpecsJson` preserve generation context.
- `GENERATE_SLIDE` jobs use the existing AI queue, rate limits and status polling.
- Initial generation and single-slide regeneration share the same slide builder.
- Template artwork and user uploads are the only P0 image sources.

## Public Contracts

- `PageSpec` replaces `SlideContent` as the public name; the old type remains an alias.
- `GenerationPlan`: `{ templateId, outline, pageSpecs }`.
- `PUT /api/projects/:id/outline`: `{ outline, templateId }`.
- `POST /api/ai/slide`:
  `{ deckId, slideId, baseRevision, operation, instruction?, targetLayout? }`.
- Slide operations are `rewrite`, `shorten`, `expand`, and `relayout`.
- A successful slide job returns `{ deckId, slideId, revision }`.

## Persistence And Concurrency

- Existing projects default to `business-report`; new JSON columns are nullable.
- Outline generation persists its result on the project before completing the job.
- Deck generation persists the PageSpec list with the generated Deck and version.
- Slide jobs re-check `baseRevision` immediately before saving. A mismatch fails with
  `REVISION_CONFLICT` and never overwrites newer edits.
- Slide replacement preserves slide id/index, comments, speaker notes, and reusable
  non-template images.
- A historical Deck without PageSpecs is lazily converted with `slideToPageSpec`.

## Delivery Order

1. Add schemas, migration, repository fields, and memory-store parity.
2. Persist template and outline; rebuild creation and outline workspaces.
3. Refactor the layout engine around a reusable single-slide builder.
4. Add slide generation processor, queue handling, API route, and editor controls.
5. Run unit, integration, export and end-to-end regression plus visual checks at
   1600x1000, 1024x768 and 390x844.

## Acceptance

- Template choice is preserved from project creation through Deck generation.
- A valid 4-20 page outline survives refresh and supports add/copy/delete/reorder.
- Single-slide AI changes only the target slide and preserves notes/comments.
- Revision conflicts are reported without data loss.
- Generated content has no hidden overflow in the existing acceptance samples.
- PPTX/PDF export remains compatible with WPS and PowerPoint.

