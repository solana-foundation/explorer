import { trackEvent } from './track-event';

export enum SearchEvent {
    Performed = 'srch_performed',
    ResultSelected = 'srch_result_selected',
}

export const searchAnalytics = {
    trackPerformed(queryLength: number, resultsCount: number): void {
        trackEvent(SearchEvent.Performed, { query_length: queryLength, results_count: resultsCount });
    },

    trackResultSelected(resultType: string, resultVerified: boolean | undefined): void {
        trackEvent(SearchEvent.ResultSelected, { result_type: resultType, result_verified: resultVerified });
    },
};
