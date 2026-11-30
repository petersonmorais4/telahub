import { describe, test as it } from "node:test";
import assert from "node:assert/strict";
import { parseMoviecom } from "./live-content-source";

const html = `<div class="coluna-filme"><div class="programcao-filme-img"><a href="#"><img src="https://moviecom.com.br/site/wp-content/uploads/2026/09/16921_medio-1-204x300.jpg"/></a></div>
<div class="programcao-filme-info"><a href="#"><div class="tit">Enfeitiçadas: Bem-vindos a Hexe </a><span class="classificacao c-10">10</span></div>
<div class="duracao f-canaro">103 minutos  ·  Animação</div></div>`;

describe("parseMoviecom", () => {
  it("extracts title, full-size poster, rating and details", () => {
    assert.deepEqual(parseMoviecom(html), [{
      title: "Enfeitiçadas: Bem-vindos a Hexe",
      poster: "https://moviecom.com.br/site/wp-content/uploads/2026/09/16921_medio-1.jpg",
      rating: "10",
      details: "103 minutos · Animação",
    }]);
  });
});
