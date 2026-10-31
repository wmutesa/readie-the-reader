# WRIDER — design system

Live design canvas (owner access): https://claude.ai/artifact/W9q24RHLtejdXzHcD3xXXe
Static references: `design/screens/*.png` (1440 wide). Exact markup and values:
`design/source/*.dc.html` (reference only; template holes like `{{t.text}}` map to the tokens below).

## Feel
Calm, minimal, academic. Warm grays, white paper, serif for reading/writing content and titles,
sans for UI. Color is used for meaning (feedback, tools, moods), never decoration.

## Tokens (light)
| Token | Value | Use |
|---|---|---|
| bg / desk | `#F4F4F3` | app background, menu bars, footers |
| lane | `#FAFAF9` | writing lane behind the page |
| paper | `#FFFFFF` | pages, cards, panels |
| ink / text | `#232322` | text, primary buttons |
| muted | `#5E5E5B` | secondary text |
| faint | `#8A8A86` | labels, captions |
| line | `rgba(35,35,34,0.10)` | borders, dividers |
| card | `rgba(35,35,34,0.06)` | chips, segmented backgrounds |
| grammar | `#E0612A` | feedback underline/tag |
| spelling | `#7B61E8` | feedback; also purple accent |
| clarity / success | `#0F8A74` | feedback; saved state |
| citation / warning | `#C98A0C` | feedback; "didn't land" |
| danger | `#D9534F` | contradicts, end call, unsaved |
| highlights | `#FCE9A6` `#CFE3F7` `#F7D4DE` `#D2EDDF` | Reader colors (no meanings) |

Dark mode: desk `#1E1E1D`, lane `#232322`, paper `#2A2A29`, text `#ECE7DD`, muted `#ADA9A0`,
line `rgba(236,231,221,0.13)`.

Tool colors (chips, timeline): Writer `#3A3A38`, Board `#0F8A74`, Reader `#3D8BD9`,
Journal `#7C5CE0`, Teach `#E0612A`.

Journal mood palettes (accent / tint / page bg): none `#3A3A38/#ECECEA/#F6F6F5`,
calm `#3D8BD9/#E3F0FC/#F3F8FE`, happy `#D98A1F/#FDF1DC/#FFF9EF`, focused `#7C5CE0/#EEE8FF/#F6F2FF`,
tired `#4F8A72/#E4F1EB/#F3F9F6`, low `#5B6B8C/#E7EAF2/#F4F5F9`.

## Type
- UI: Inter 400/500/600; 12–13px UI text, 11px labels (600, letter-spacing .08em, uppercase).
- Content and titles: Source Serif 4; page body 15–17px / 1.7–2.0; titles 22–42px weight 400.
- Handwriting on the Board: Caveat (only for pen-to-text display).

## Shape and spacing
Radii: chips 999px, buttons 8–12px, cards 12–18px, panels/tiles 18–26px.
Shadows: soft (`0 1px 3px rgba(0,0,0,.08)`, overlays `0 30px 80px rgba(0,0,0,.35)`).
Spacing scale 4/6/8/10/12/14/18/22/28px.

## Components (see screens)
- Collapsed tool switcher (current icon + chevron; expands on hover).
- Learning pill: cap icon + label, full radius, dim fill when on; per tool ("Learning · Gentle").
- Save status: single cloud icon; color = state.
- Floating feedback tooltip: dark `#2B2B2A`, 12px text, colored dot, "Why? · N papers",
  "Hint ›", arrow pointing at the word. Never pushes text.
- Overlays: dim backdrop `rgba(20,20,19,.55)`, panel fills the screen minus **100px on every side**,
  close button, click outside (in the 50px margin) closes. Used for Summary, Replay, Transcript.
- Selection bar (Reader): dark bar with color dots, Note, Define, Copy + white writing card.
- Comments (margin): white card, avatar "You", time, resolve ✓, Reply.
- Segmented controls, toggles (34×20), chips, filter pills: see Settings screen.
- Icons: Lucide only, 13–18px, stroke 1.8–2.

## Avatars (study group, classes)
3D avatars and reaction icons from Microsoft Fluent Emoji (MIT), bundled in `design/avatars/`.
Shown in circles with a soft tint per person; reaction badge bottom-right at half size;
speaking = colored ring. Labeled cursors on shared tools use the person's color and mini avatar.

## Website motion
Animated with plain SVG (no libraries): the hero pendulum swings on a 2.6 s ease loop; the sign-in
background has four blurred orbs drifting over 14–19 s and a faint pendulum. Respect
`prefers-reduced-motion` (stop all of it).

## Motion
Drag: lift (soft shadow, slight tilt) → targets show dashed drop zones that say what the item
becomes → snap in ~200ms → 5-second Undo toast. Saving: cloud pulses amber; check draws in on
success. Overlays fade/scale in 150–200ms. Respect `prefers-reduced-motion`.

## Screen index
| File | Screen |
|---|---|
| 00-how-wrider-works.png | Ecosystem map, scenario, drag rules, learning boundaries, navigation |
| 01-home.png | Home |
| 02-writer.png | Writer (research paper, outline open) |
| 03-board.png / 04-board-formula.png | Board whiteboard / formula-finding tools |
| 05-journal.png | Journal |
| 06-settings.png | Settings |
| 07-reader.png / 08-reader-summary-overlay.png | Reader / summary overlay |
| 09-split-view.png | Split view + pop-out |
| 10-teach-study-group.png | Teach: study group (priority), 3D avatars, shared Board |
| 11–15 teach-*.png | Teach: new class, live (polls, cold call, parking lot…), report, replay overlay, transcript overlay |
| 16-files.png | File manager |
| website/w1–w3 | Public website: one-page home, animated sign in, privacy & terms |

Note: screenshots were rendered offline, so web fonts fell back to system fonts. Use the fonts above.
