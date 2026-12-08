/** The most value columns a report prints on an upright page. */
const MAXIMUM_PORTRAIT_COLUMNS = 5;

/** The most it prints on a landscape page: 12 months and *Total*. */
export const MAXIMUM_PRINTED_COLUMNS = 13;

/** Whether a report of so many value columns prints landscape. */
export function printsLandscape(columnCount: number): boolean {
  return columnCount > MAXIMUM_PORTRAIT_COLUMNS && columnCount <= MAXIMUM_PRINTED_COLUMNS;
}
