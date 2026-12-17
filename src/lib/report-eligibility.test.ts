import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canSendExhibitionReport, isActiveReportCampaign } from "./report-eligibility";

const now = new Date("2026-12-17T18:04:00Z");
const campaign = { active: true, start_date: null, end_date: null };

describe("exhibition report eligibility", () => {
  it("never sends for a paused campaign even with historical plays", () => {
    assert.equal(canSendExhibitionReport({ ...campaign, active: false }, 200, now), false);
  });
  it("does not send for an expired campaign", () => {
    assert.equal(canSendExhibitionReport({ ...campaign, end_date: "2026-12-16" }, 200, now), false);
  });
  it("does not send for a campaign that has not started", () => {
    assert.equal(canSendExhibitionReport({ ...campaign, start_date: "2026-12-18" }, 200, now), false);
  });
  it("does not send an empty report", () => {
    assert.equal(canSendExhibitionReport(campaign, 0, now), false);
  });
  it("sends for an active campaign with valid plays", () => {
    assert.equal(canSendExhibitionReport(campaign, 1, now), true);
  });
  it("includes the first and last campaign dates", () => {
    assert.equal(canSendExhibitionReport({ ...campaign, start_date: "2026-12-17", end_date: "2026-12-17" }, 1, now), true);
  });
  it("uses São Paulo's date across UTC midnight", () => {
    assert.equal(isActiveReportCampaign({ ...campaign, end_date: "2026-12-17" }, new Date("2026-12-18T02:59:00Z")), true);
    assert.equal(isActiveReportCampaign({ ...campaign, end_date: "2026-12-17" }, new Date("2026-12-18T03:00:00Z")), false);
  });
});