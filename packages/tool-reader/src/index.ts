export const PACKAGE_NAME = "@readie/tool-reader";

export { ReaderView, type ReaderViewProps } from "./ReaderView";
export { HIGHLIGHT_COLORS } from "./colors";
export { selectionToPieces, rectsForRange, TEXT_LAYER_CLASS, type SelectedPiece } from "./selection";
export { findMatches, stepMatch, type Match } from "./search";
export { notesPdf, notesDocx, notebookBlocks } from "./notesDoc";
