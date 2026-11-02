import type { PageText, PdfPage, PdfTextItem } from "@readie/pdf";

/** A PDF page with its text read out, ready to draw and to select in. */
export interface LoadedPage {
  page: PdfPage;
  text: PageText & { items: PdfTextItem[] };
}

/** A part of the selection on one page, with the text it covers. */
export interface SelectionPiece {
  page: number;
  start: number;
  end: number;
  quote: string;
}

/** The current text selection and where it sits on screen (viewport pixels). */
export interface PendingSelection {
  pieces: SelectionPiece[];
  /** Horizontal centre of the selection. */
  left: number;
  top: number;
  bottom: number;
}
