/** Design only. Nothing here calls Graph or writes a database. */

export const HISTORICAL_PAGE_SIZE = 25;

export type HistoricalEstimate = {
  importedPosts: number;
  importedPages: number;
  /** At least one more page exists. The exact remainder is unknown without another call. */
  additionalPagesMinimum: number;
  additionalPagesExact: null;
  mediaCallsForKnownPages: number;
  tokenChecksPerRun: number;
  /** One resumed run that continues from the saved cursor: one token check plus one page. */
  callsToFetchOneMorePage: number;
};

export function estimateHistoricalImport(input: {
  importedPosts: number;
  morePagesKnown: boolean;
  pageSize?: number;
}): HistoricalEstimate {
  const pageSize = input.pageSize ?? HISTORICAL_PAGE_SIZE;
  const importedPages = input.importedPosts === 0 ? 0 : Math.ceil(input.importedPosts / pageSize);
  return {
    importedPosts: input.importedPosts,
    importedPages,
    additionalPagesMinimum: input.morePagesKnown ? 1 : 0,
    additionalPagesExact: null,
    mediaCallsForKnownPages: importedPages,
    tokenChecksPerRun: 1,
    callsToFetchOneMorePage: 2,
  };
}
