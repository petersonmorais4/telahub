import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { groupClients, clientActivity, clientToday, type ClientMedia, type ClientRevenue } from "./clients";
const m = (id: string, client_name: string | null, client_email: string | null = null, title = id) => ({ id, title, type: "image", active: true, start_date: null, end_date: null, client_name, client_email, send_report: true });
const r = (id: string, client_name: string, amount: number, payment_date: string, media_id: string | null = null) => ({ id, client_name, amount, payment_date, payment_method: "pix", recurring: true, recurrence_days: 30, media_id, description: null });
describe("groupClients", () => {
  it("merges ads and revenues of the same client ignoring case/accents", () => {
    const g = groupClients([m("a", "Luarts", "x@y.com"), m("b", "LUARTS ")], [r("1", "luarts", 100, "2026-10-01"), r("2", "Luarts", 50, "2026-11-01")]);
    assert.equal(g.length, 1);
    assert.equal(g[0]!.total, 150);
    assert.equal(g[0]!.nextDue, "2026-12-01");
  });
  it("same e-mail is one client", () => {
    const g = groupClients([m("a", "Bruna Ramos", "b@x.com", "Belu Kids"), m("b", "Bruna", "B@x.com", "Felisberto")], []);
    assert.equal(g.length, 1);
    assert.equal(g[0]!.arts.length, 2);
  });
  it("revenue under company name joins the ad's client via media_id", () => {
    const g = groupClients([m("a", "Igor Mescole", "i@x.com", "Salus Design")], [r("1", "Salus Design", 200, "2026-11-01", "a")]);
    assert.equal(g.length, 1);
    assert.equal(g[0]!.total, 200);
  });
  it("vertical and horizontal versions without contact form one folder and one art", () => {
    const g = groupClients([m("a", null, null, "Optica SJ"), m("b", null, null, "Optica SJ Vertical")], []);
    assert.equal(g.length, 1);
    assert.equal(g[0]!.arts.length, 1);
    assert.equal(g[0]!.arts[0]!.versions.length, 2);
    assert.equal(g[0]!.hasContact, false);
  });
  it("numbered pieces of the same campaign form one folder", () => {
    const g = groupClients([m("a", null, null, "hamburgueria4.png"), m("b", null, null, "hamburgueria 3.png"), m("c", null, null, "hamburgueria 2.png")], []);
    assert.equal(g.length, 1);
    assert.equal(g[0]!.arts.length, 1);
    assert.equal(g[0]!.arts[0]!.versions.length, 3);
  });
  it("type: explicit wins, else pagante with revenue, else none", () => {
    const p = { ...m("a", "Ana", "a@x.com"), client_type: "parceiro" };
    assert.equal(groupClients([p], [r("1", "Ana", 10, "2026-11-01", "a")])[0]!.type, "parceiro");
    assert.equal(groupClients([m("b", "Bia", "b@x.com")], [r("2", "Bia", 10, "2026-11-01", "b")])[0]!.type, "pagante");
    assert.equal(groupClients([m("c", "Cid", "c@x.com")], [])[0]!.type, null);
  });
  it("internal media is ignored", () => {
    assert.equal(groupClients([m("a", null, null, "Notícias G1"), m("b", null, null, "tempo jundiai"), m("c", null, null, "ibovespa hoje"), m("d", null, null, "TelaHUB Anuncie Aqui")], []).length, 0);
  });
  it("the movie showtime board is never a client", () => {
    const movies = { ...m("a", null, null, "Cinema em cartaz – Maxi Shopping"), type: "movies" };
    assert.equal(groupClients([movies, m("b", "Luan Lima", "l@x.com", "Luarts Pintura")], []).length, 1);
    assert.equal(groupClients([movies], [])[0], undefined);
  });
});

describe("automatic client activity", () => {
  const date = "2026-12-30";
  const client = (media: ClientMedia[] = [m("a", "Ana")], revenues: ClientRevenue[] = [r("1", "Ana", 100, "2026-12-01", "a")]) => groupClients(media, revenues)[0]!;
  it("keeps a live, paid client active including the due date", () => {
    assert.equal(clientActivity(client(), "2026-12-31", true).inactive, false);
    assert.equal(clientActivity(client(), "2027-01-01", true).inactive, true);
  });
  it("marks an unrenewed recurring payment inactive even with a live ad", () => {
    const c = client(undefined, [r("1", "Ana", 100, "2026-11-01", "a")]);
    assert.deepEqual(clientActivity(c, date, true), { inactive: true, reasons: ["Sem renovação registrada"], overdueDate: "2026-12-01" });
  });
  it("reactivates after renewal of the overdue obligation", () => {
    const c = client(undefined, [r("1", "Ana", 100, "2026-11-01", "a"), r("2", "Ana", 100, "2026-12-20", "a")]);
    assert.equal(clientActivity(c, date, true).inactive, false);
  });
  it("marks all paused ads inactive and reactivates when an ad returns", () => {
    const c = client([{ ...m("a", "Ana"), active: false }]);
    assert.deepEqual(clientActivity(c, date, true).reasons, ["Sem arte no ar"]);
    c.media[0]!.active = true;
    assert.equal(clientActivity(c, date, true).inactive, false);
  });
  it("keeps campaigns live through their final Sao Paulo day", () => {
    const c = client([{ ...m("a", "Ana"), end_date: date }]);
    assert.equal(clientActivity(c, date, true).inactive, false);
    assert.equal(clientActivity(c, "2026-12-31", true).inactive, true);
    assert.equal(clientToday(new Date("2026-12-31T02:59:59Z")), date);
    assert.equal(clientToday(new Date("2026-12-31T03:00:00Z")), "2026-12-31");
  });
  it("does not require all client ads to be live", () => {
    const c = client([{ ...m("a", "Ana"), end_date: "2026-12-01" }, m("b", "Ana")]);
    assert.equal(clientActivity(c, date, true).inactive, false);
  });
  it("does not infer a missed renewal without recurring payments", () => {
    assert.equal(clientActivity(client(undefined, []), date, true).inactive, false);
    assert.equal(clientActivity(client(undefined, [{ ...r("1", "Ana", 100, "2026-11-01", "a"), recurring: false }]), date, true).inactive, false);
  });
  it("does not use financial data for partners or restricted access", () => {
    const c = client(undefined, [r("1", "Ana", 100, "2026-11-01", "a")]);
    assert.equal(clientActivity(c, date, false).inactive, false);
    assert.equal(clientActivity(c, date, false).overdueDate, null);
    c.type = "parceiro";
    assert.equal(clientActivity(c, date, true).inactive, false);
  });
  it("another ad or nonrecurring payment cannot hide an overdue renewal", () => {
    const c = client([m("a", "Ana"), m("b", "Ana")], [r("1", "Ana", 100, "2026-11-01", "a"), { ...r("2", "Ana", 50, "2026-12-29", "b"), recurring: false }]);
    assert.equal(c.nextDue, "2026-12-01");
    assert.equal(clientActivity(c, date, true).inactive, true);
  });
  it("a renewal on one ad cannot reactivate another overdue ad", () => {
    const c = client([m("a", "Ana"), m("b", "Ana")], [r("1", "Ana", 100, "2026-11-01", "a"), r("2", "Ana", 100, "2026-12-29", "b")]);
    assert.equal(c.nextDue, "2026-12-01");
    assert.equal(clientActivity(c, date, true).overdueDate, "2026-12-01");
  });
});
