export interface ReportCampaign {
  active: boolean;
  start_date: string | null;
  end_date: string | null;
}

/** Eligibility at dispatch time, using the campaign's São Paulo calendar date. */
export function isActiveReportCampaign(media: ReportCampaign, now = new Date()): boolean {
  const today = new Date(now.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  return media.active && (!media.start_date || media.start_date <= today)
    && (!media.end_date || media.end_date >= today);
}

export function canSendExhibitionReport(media: ReportCampaign, validPlays: number, now = new Date()): boolean {
  return isActiveReportCampaign(media, now) && validPlays > 0;
}