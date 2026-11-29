// Tests der reinen Seitenleisten-Logik: Auswahl, Baum, Namen, Status, Laufzeit.
//   node --test mods/fabric-sidebar/test/

import test from "node:test";
import assert from "node:assert/strict";

import {
  activeAlarms, alarmButtons,
  busyLabel, costOf, costText, fabricAddresses, fabricEntry, fabricList, fabricRows, freeAgentCards,
  freeCornerIcon, freeSpriteKey, freeStatusWord, hiddenAgentAddresses, inboxCount, machineLabel,
  pinCommand, roleLabel, runtimeText, statusWord, ticketFromName, tickDue, truncateTask,
} from "../model.js";
import { visibleAgents } from "../../agents-filtered/model.js";

const NOW = 1_800_000_000_000;
const MIN = 60_000;

const term = (address, name, labels, extra = {}) => ({
  address, name, state: "live", labels, parent: null, status: "idle",
  created_ms: NOW - 10 * MIN, ...extra,
});

const orchestrator = term("t8k", "heddle-orchestrator", {
  "heddle.role": "orchestrator", "herdr.space": "sp1", "herdr.tab": "tb1",
});
const zap = term("t8x", "heddle-zap-t-12", {
  "heddle.agent": "zap", "heddle.ticket": "T-12", "herdr.space": "sp1", "herdr.tab": "tb2",
}, { created_ms: NOW - 5 * MIN });
const ada = term("t8y", "heddle-ada-t-3", {
  "heddle.agent": "ada", "heddle.ticket": "T-3", "herdr.space": "sp1", "herdr.tab": "tb3",
}, { created_ms: NOW - 2 * 60 * MIN });
const other = term("t7q", "orchestrator", {}, { status: "working" });

test("nur Fabric-Terminals werden ausgewählt, der Orchestrator über Label oder Namen", () => {
  assert.equal(fabricEntry(orchestrator).orchestrator, true);
  assert.equal(fabricEntry(term("t1", "heddle-orchestrator", {})), null, "globaler Name allein zählt nicht");
  assert.equal(fabricEntry(term("t1b", "heddle-zed-orchestrator", {})).orchestrator, true);
  assert.equal(fabricEntry(term("t1c", "heddle-zed-zap-t-1", { "heddle.agent": "zap" })).orchestrator, false);
  assert.deepEqual(fabricEntry(zap), {
    address: "t8x", name: "heddle-zap-t-12", agent: "zap", ticket: "T-12", orchestrator: false,
  });
  assert.equal(fabricEntry(other), null);
  assert.equal(fabricEntry(term("t2", "t2", { "herdr.space": "sp1" })), null);
});

test("Ticket fällt ohne Label aus dem Terminalnamen", () => {
  assert.equal(ticketFromName("heddle-zap-t-12"), "T-12");
  assert.equal(ticketFromName("heddle-ada-t-3"), "T-3");
  assert.equal(ticketFromName("heddle-orchestrator"), null);
  assert.equal(ticketFromName("zap"), null);
  assert.equal(fabricEntry(term("t3", "heddle-zap-t-4", { "heddle.agent": "zap" })).ticket, "T-4");
});

test("echte Subagenten ohne heddle-Labels stehen unter ihrem Elternagenten", () => {
  // `hc run` ohne --no-parent: nur parent, keine heddle.*-Labels.
  const sub = term("t8z", "t4-sub", {}, { parent: "t8y", status: "working" });
  const grand = term("t8g", "t4-grand", {}, { parent: "t8z", status: "idle" });
  const helper = term("t8h", "helper", {}, { parent: "t8k", status: "idle" });
  const stray = term("t9q", "stray", {}, { status: "idle" });
  const stranger = term("t8w", "heddle-zap-t-7", {
    "heddle.agent": "zap", "heddle.ticket": "T-7",
  }, { parent: "t-unknown" });

  const { orchestrator: top, rows } = fabricRows(
    [orchestrator, zap, ada, sub, grand, helper, stray, stranger, other],
    [{ address: "t8z", status: "blocked" }],
    [
      { id: "T-12", title: "Eigener Fabric-Abschnitt" },
      { id: "T-3", title: "Zeitverlauf" },
      { id: "T-7", title: "Ohne bekannten Elternagenten" },
    ],
    [{ name: "zap", role: "umsetzer" }, { name: "ada", role: "pruefer" }],
    NOW,
  );

  assert.equal(top.address, "t8k");
  assert.deepEqual(rows.map((row) => [row.address, row.depth]), [
    ["t8k", 0],
    ["t8y", 1],
    ["t8z", 2],
    ["t8g", 3],
    ["t8w", 1],
    ["t8x", 1],
    ["t8h", 1],
  ]);
  assert.deepEqual(rows.map((row) => row.title), [
    "Orchestrator",
    "ada · T-3 Zeitverlauf",
    "t4-sub · T-3 Zeitverlauf",
    "t4-grand · T-3 Zeitverlauf",
    "zap · T-7 Ohne bekannten Elternagenten",
    "zap · T-12 Eigener Fabric-Abschnitt",
    "helper",
  ]);
  assert.equal(rows.find((row) => row.address === "t8z").status, "blocked");
  assert.equal(rows.some((row) => row.address === "t9q"), false);
});

test("ohne Orchestrator stehen Agenten als Wurzeln", () => {
  const { orchestrator: top, rows } = fabricRows([zap, ada], [], [], [], NOW);
  assert.equal(top, null);
  assert.deepEqual(rows.map((row) => [row.address, row.depth]), [["t8y", 0], ["t8x", 0]]);
});

test("Status kommt aus agents(), sonst vom Terminal", () => {
  const { rows } = fabricRows(
    [orchestrator, zap, ada],
    [{ address: "t8x", status: "working" }, { address: "t8y", status: "blocked" }],
    [{ id: "T-12", title: "A" }, { id: "T-3", title: "B" }],
    [],
    NOW,
  );
  assert.deepEqual(rows.map((row) => model_wrap(row)), [
    ["t8k", "idle", "bereit"],
    ["t8y", "blocked", "wartet"],
    ["t8x", "working", "arbeitet"],
  ]);
  assert.deepEqual(
    ["working", "blocked", "done", "idle", "error", "weg"].map(statusWord),
    ["arbeitet", "wartet", "fertig", "bereit", "Fehler", "weg"],
  );
});

// Kleine Hilfe: [Adresse, roher Status, deutsches Wort].
function model_wrap(row) {
  return [row.address, row.status, statusWord(row.status)];
}

test("Rolle, Laufzeit und Kosten stehen nur da, wenn es sie gibt", () => {
  const { rows } = fabricRows(
    [orchestrator, zap, ada],
    [],
    [{ id: "T-12", title: "A" }, { id: "T-3", title: "B" }],
    [{ name: "zap", role: "umsetzer" }, { name: "ada", role: "pruefer" }],
    NOW,
  );
  const byAddress = new Map(rows.map((row) => [row.address, row]));
  assert.equal(byAddress.get("t8x").role, "Umsetzer");
  assert.equal(byAddress.get("t8y").role, "Prüferin / Prüfer");
  assert.equal(byAddress.get("t8x").meta, "Umsetzer · bereit · 5 min");
  assert.equal(byAddress.get("t8y").meta, "Prüferin / Prüfer · bereit · 2 h");
  assert.equal(byAddress.get("t8k").meta, "bereit · 10 min");
  assert.equal(byAddress.get("t8x").costText, "");
});

test("Kosten erscheinen, wenn Herdr sie meldet", () => {
  const paid = term("t9", "heddle-zap-t-1", { "heddle.agent": "zap", "heddle.ticket": "T-1" }, { cost_usd: 1.234 });
  assert.equal(costOf(paid), 1.234);
  assert.equal(costText(1.234), "$1.23");
  assert.equal(costText(null), "");
  const { rows } = fabricRows([paid], [], [{ id: "T-1", title: "A" }], [], NOW);
  assert.equal(rows[0].meta, "bereit · 10 min · $1.23");
});

test("Laufzeit formatiert Minuten, Stunden, Tage; ohne Start leer", () => {
  assert.equal(runtimeText(NOW - 30_000, NOW), "< 1 min");
  assert.equal(runtimeText(NOW - 5 * MIN, NOW), "5 min");
  assert.equal(runtimeText(NOW - 125 * MIN, NOW), "2 h");
  assert.equal(runtimeText(NOW - 3 * 24 * 60 * MIN, NOW), "3 T");
  assert.equal(runtimeText(undefined, NOW), "");
  assert.equal(runtimeText(NOW + MIN, NOW), "");
});

test("Bezeichnungen folgen der Begriffstabelle", () => {
  const statuses = ["working", "blocked", "done", "idle", "error"];
  assert.deepEqual(statuses.map(statusWord), [
    "arbeitet", "wartet", "fertig", "bereit", "Fehler",
  ]);
  assert.deepEqual(statuses.map(freeStatusWord), [
    "arbeitet", "wartet", "fertig", "bereit", "Fehler",
  ]);
  assert.equal(busyLabel(0), "0 aktiv");
  assert.equal(busyLabel(2), "2 aktiv");
  assert.equal(machineLabel(null), "Dieser Rechner");
  assert.equal(machineLabel("remote"), "remote");
  assert.equal(roleLabel("umsetzer"), "Umsetzer");
  assert.equal(roleLabel("pruefer"), "Prüferin / Prüfer");
  assert.equal(runtimeText(NOW - 30_000, NOW), "< 1 min");
  assert.equal(runtimeText(NOW - 5 * MIN, NOW), "5 min");
  assert.equal(runtimeText(NOW - 125 * MIN, NOW), "2 h");
  assert.equal(runtimeText(NOW - 3 * 24 * 60 * MIN, NOW), "3 T");
});

test("zwei Teams mit eigenem Orchestrator: Team oben, Agenten eingerückt, Subagent erbt", () => {
  const alphaOrch = term("a1", "heddle-alpha-orchestrator", {
    "heddle.role": "orchestrator", "heddle.team": "alpha",
  });
  const betaOrch = term("b1", "heddle-beta-orchestrator", {
    "heddle.role": "orchestrator", "heddle.team": "beta",
  });
  // Kein `heddle.team`: das Team kommt aus dem Terminalnamen.
  const alphaZap = term("a2", "heddle-alpha-zap-t-1", {
    "heddle.agent": "zap", "heddle.ticket": "T-1",
  }, { created_ms: NOW - 5 * MIN });
  const betaAda = term("b2", "heddle-beta-ada-t-2", {
    "heddle.agent": "ada", "heddle.ticket": "T-2",
  });
  const betaSub = term("b3", "sub", {}, { parent: "b2" });

  const { orchestrator: top, rows, teams } = fabricRows(
    [betaAda, betaSub, alphaZap, betaOrch, alphaOrch],
    [],
    [{ id: "T-1", title: "Eins" }, { id: "T-2", title: "Zwei" }],
    [
      { name: "zap", role: "umsetzer", teams: ["alpha"] },
      { name: "ada", role: "pruefer", teams: ["beta"] },
    ],
    NOW,
    [{ name: "alpha" }, { name: "beta" }],
  );

  assert.equal(top.address, "a1");
  assert.deepEqual(teams.map((team) => team.name), ["alpha", "beta"]);
  assert.deepEqual(teams.map((team) => team.orchestrator.address), ["a1", "b1"]);
  assert.deepEqual(teams[0].rows.map((row) => [row.address, row.depth, row.team]), [
    ["a1", 0, "alpha"],
    ["a2", 1, "alpha"],
  ]);
  assert.deepEqual(teams[1].rows.map((row) => [row.address, row.depth, row.team]), [
    ["b1", 0, "beta"],
    ["b2", 1, "beta"],
    ["b3", 2, "beta"],
  ]);
  assert.deepEqual(rows.map((row) => row.address), ["a1", "a2", "b1", "b2", "b3"]);
  assert.equal(teams[0].count, 2);
  assert.equal(teams[1].count, 3);
});

test("ohne Team-Label entscheidet der Name, der längste Teamname gewinnt; Orchestrator ohne Team ins erste Team", () => {
  const legacy = term("o1", "heddle-orchestrator", { "heddle.role": "orchestrator" });
  const web = term("w1", "heddle-acme-web-ada-t-3", { "heddle.agent": "ada", "heddle.ticket": "T-3" });
  const core = term("c1", "heddle-acme-zap-t-4", { "heddle.agent": "zap", "heddle.ticket": "T-4" });

  const { rows, teams } = fabricRows(
    [legacy, web, core], [], [], [], NOW,
    [{ name: "acme" }, { name: "acme-web" }],
  );

  assert.deepEqual(teams.map((team) => team.name), ["acme", "acme-web"]);
  // Ohne Team-Label gehört der Orchestrator zum ersten (Legacy-)Team.
  assert.equal(teams[0].orchestrator.address, "o1");
  assert.deepEqual(teams[0].rows.map((row) => [row.address, row.depth]), [
    ["o1", 0],
    ["c1", 1],
  ]);
  // Gruppe ohne Orchestrator: Agenten beginnen bei depth 0.
  assert.equal(teams[1].orchestrator, null);
  assert.deepEqual(teams[1].rows.map((row) => [row.address, row.depth]), [["w1", 0]]);
  assert.equal(teams[1].rows[0].team, "acme-web");
  assert.deepEqual(rows.map((row) => row.address), ["o1", "c1", "w1"]);
});

test("Gruppen folgen der Team-Reihenfolge, Unbekannte alphabetisch", () => {
  const zulu = term("z1", "heddle-zulu-orchestrator", {
    "heddle.role": "orchestrator", "heddle.team": "zulu",
  });
  const alpha = term("a1", "heddle-alpha-orchestrator", {
    "heddle.role": "orchestrator", "heddle.team": "alpha",
  });
  const gamma = term("g1", "heddle-gamma-x-t-1", {
    "heddle.agent": "x", "heddle.ticket": "T-1", "heddle.team": "gamma",
  });

  const { teams } = fabricRows(
    [gamma, alpha, zulu], [], [], [], NOW,
    [{ name: "zulu" }, { name: "alpha" }],
  );

  assert.deepEqual(teams.map((team) => team.name), ["zulu", "alpha", "gamma"]);
  assert.deepEqual(teams.map((team) => team.orchestrator?.address ?? null), ["z1", "a1", null]);
});

// --- Freie Agenten ohne Fabric-Team (Agenten-Abschnitt) --------------------

test("freie Agenten: Space-Orchestrator ja, Fabric-Terminals und ihre Kinder nein", () => {
  const space = term("t7q", "orchestrator", { "hub.role": "orchestrator" }, {
    status: "done", title: "orchestrator",
  });
  const teamOrch = term("t118", "heddle-herdr-app-orchestrator", {
    "heddle.role": "orchestrator",
  }, { status: "done" });
  const zapAgent = term("t119", "heddle-herdr-app-zap-t-43", {
    "heddle.agent": "zap", "heddle.ticket": "T-43",
  }, { status: "working" });
  const free = term("t10b", "autopilot", {}, { status: "working", title: "autopilot" });
  const child = term("t8z", "kind", {}, { parent: "t119", status: "idle" });
  const shell = term("t1", "zsh", {}, { status: null });

  const { cards } = freeAgentCards([space, teamOrch, zapAgent, free, child, shell], [], []);
  assert.deepEqual(cards.map((card) => card.address), ["t7q", "t10b"]);
  assert.equal(cards[0].orchestrator, true);
  assert.equal(cards[1].orchestrator, false);
  // Der Orchestrator bleibt im Fabric-Abschnitt, der freie Agent nicht.
  assert.equal(fabricEntry(teamOrch).orchestrator, true);
  assert.equal(fabricEntry(space), null);
});

test("freie Karten: alle fünf Status, Badge, Eck-Icon, Motiv, Klickziel", () => {
  const statuses = ["blocked", "error", "done", "working", "idle"];
  const { cards } = freeAgentCards(
    statuses.map((status, index) => term(`f${index}`, `frei-${index}`, {}, {
      status, title: `Agent ${index}`,
    })),
    [],
    [],
  );
  assert.deepEqual(cards.map((card) => card.badge), [
    "wartet", "Fehler", "fertig", "arbeitet", "bereit",
  ]);
  assert.deepEqual(cards.map((card) => card.icon), ["clock", "alert", "note", "play", "zzz"]);
  for (const [index, card] of cards.entries()) {
    assert.equal(card.sprite, ["agent-a", "agent-b"][index % 2]);
    assert.deepEqual(card.click, { kind: "terminal", terminal: card.address });
  }
  assert.deepEqual(statuses.map(freeStatusWord), ["wartet", "Fehler", "fertig", "arbeitet", "bereit"]);
  assert.equal(freeCornerIcon("weg"), "dot");
});

test("Orchestrator-Motiv unterscheidet sich von Agenten-Motiven", () => {
  const [orchestrator] = freeAgentCards(
    [term("o1", "orchestrator", { "hub.role": "orchestrator" }, { status: "idle" })],
    [], [],
  ).cards;
  assert.equal(orchestrator.sprite, "orchestrator");
  assert.equal(freeSpriteKey({ name: "zap" }), freeSpriteKey({ name: "zap" }));
  assert.notEqual(freeSpriteKey({}, 0), freeSpriteKey({}, 1));
  assert.notEqual(orchestrator.sprite, freeSpriteKey({ name: "zap" }));
});

test("Kürzung langer Aufgaben, Gruppenzähler 0/3 und N aktiv", () => {
  const long = "Ein sehr langer Ticket-Titel, der in der schmalen Seitenleiste nicht vollständig Platz hat";
  assert.equal(truncateTask("kurz"), "kurz");
  assert.ok(truncateTask(long).length <= 42);
  assert.ok(truncateTask(long).endsWith("…"));
  assert.equal(truncateTask("a\nb   c"), "a b c");

  const idle = [0, 1, 2].map((index) => term(`i${index}`, `ruhig-${index}`, {}, {
    status: "idle", title: long,
  }));
  const quiet = freeAgentCards(idle, [], []);
  assert.deepEqual(quiet.groups.map((group) => [group.name, group.busy, group.total]), [
    ["Dieser Rechner", 0, 3],
  ]);
  assert.equal(busyLabel(quiet.busy), "0 aktiv");
  assert.equal(quiet.groups[0].cards[0].task.endsWith("…"), true);

  const mixed = freeAgentCards([
    ...idle,
    term("w1", "arbeit-1", {}, { status: "working" }),
    term("remote/w2", "arbeit-2", {}, { status: "working" }),
  ], [], []);
  assert.equal(busyLabel(mixed.busy), "2 aktiv");
  assert.deepEqual(mixed.groups.map((group) => [group.name, group.busy, group.total]), [
    ["Dieser Rechner", 1, 4],
    ["remote", 1, 1],
  ]);
  assert.deepEqual(mixed.groups[1].cards[0].click, { kind: "terminal", terminal: "remote/w2" });
});

// --- Veröffentlichter Snapshot für andere Mods ------------------------------

test("hiddenAgentAddresses: Fabric samt Nachfahren und freie Karten, reine Shells nicht", () => {
  const orch = term("t8k", "heddle-orchestrator", { "heddle.role": "orchestrator" });
  const agent = term("t8x", "heddle-zap-t-12", { "heddle.agent": "zap", "heddle.ticket": "T-12" });
  const sub = term("t8z", "kind", {}, { parent: "t8x" });
  const grand = term("t8g", "enkel", {}, { parent: "t8z" });
  const space = term("t7q", "orchestrator", { "hub.role": "orchestrator" }, { status: "done" });
  const reported = term("t7r", "autopilot", {}, { status: "working" });
  const shell = term("shell", "zsh", {}, { status: null });

  const snapshot = hiddenAgentAddresses(
    [orch, agent, sub, grand, space, reported, shell],
    [{ address: "t7r", status: "working" }],
  );

  assert.deepEqual(snapshot.fabric.sort(), ["t8g", "t8k", "t8x", "t8z"]);
  // Dieselbe Auswahl wie die freien Karten; die Shell bleibt sichtbar.
  assert.deepEqual(snapshot.free.sort(), ["t7q", "t7r"]);
  assert.equal(snapshot.fabric.some((address) => snapshot.free.includes(address)), false);
  assert.equal(snapshot.fabric.includes("shell"), false);
  assert.equal(snapshot.free.includes("shell"), false);
  assert.deepEqual(
    freeAgentCards([orch, agent, sub, grand, space, reported, shell], [], []).cards.map((card) => card.address).sort(),
    ["t7q", "t7r"],
  );
  assert.deepEqual(hiddenAgentAddresses(), { fabric: [], free: [] });
});

// --- Kartenname und Aufgabenzeile -------------------------------------------

test("Kartenname kommt vom Label, die Aufgabe aus dem bereinigten Titel", () => {
  const [card] = freeAgentCards([
    term("o1", "orchestrator", { "hub.role": "orchestrator" }, {
      status: "working", title: "π > FABRIC: Build heddle tick ✨",
    }),
  ], [], []).cards;
  assert.equal(card.name, "orchestrator");
  assert.equal(card.task, "FABRIC: Build heddle tick");
});

test("Label vor Terminalname; Programmpräfix vor Statusglyphe und Emoji fallen weg", () => {
  const byLabel = freeAgentCards(
    [term("t77", "t-77", { "hub.role": "orchestrator" }, { status: "idle" })], [], [],
  ).cards;
  assert.equal(byLabel[0].name, "orchestrator");

  const [cost] = freeAgentCards([
    term("t78", "t-78", {}, { status: "working", title: "π ⠼ 💰 COST: Add per-ticket costs" }),
  ], [], []).cards;
  assert.equal(cost.name, "t-78");
  assert.equal(cost.task, "COST: Add per-ticket costs");
});

test("ein Titel, der nur den Namen wiederholt, lässt die Aufgabe leer", () => {
  const [card] = freeAgentCards([
    term("t79", "orchestrator", { "hub.role": "orchestrator" }, {
      status: "idle", title: "orchestrator",
    }),
  ], [], []).cards;
  assert.equal(card.name, "orchestrator");
  assert.equal(card.task, "");
});

// --- Abgrenzung der Fabric-Terminals ---------------------------------------

test("fabricAddresses: Labels, heddle-Name, Nachfahrenkette, fremde Eltern, Zyklus", () => {
  const byAgent = term("a1", "x", { "heddle.agent": "zap" });
  const byRole = term("a2", "x", { "heddle.role": "orchestrator" });
  const byName = term("a3", "heddle-ada-t-9", {});
  const child = term("a4", "kind", {}, { parent: "a1" });
  const grand = term("a5", "enkel", {}, { parent: "a4" });
  const foreignParent = term("b0", "orchestrator", {});
  const foreignChild = term("b1", "kind", {}, { parent: "b0" });
  const cyc1 = term("c1", "c1", {}, { parent: "c2" });
  const cyc2 = term("c2", "c2", {}, { parent: "c1" });

  const hidden = fabricAddresses([
    byAgent, byRole, byName, child, grand, foreignParent, foreignChild, cyc1, cyc2,
  ]);
  assert.deepEqual([...hidden].sort(), ["a1", "a2", "a3", "a4", "a5"]);
  assert.deepEqual([...fabricAddresses()], []);
});

// --- Übernahme der bisherigen Agents-Liste ----------------------------------

test("jeder Agent der bisherigen Liste erscheint im Fabric-Abschnitt", () => {
  // (a) claude ohne heddle, (b) omp ohne heddle, (c) Subagent eines freien Agenten,
  // (d) Subagent eines heddle-Agenten, (e) gepinnter freier Agent.
  const orch = term("t8k", "heddle-orchestrator", { "heddle.role": "orchestrator" });
  const fabAgent = term("t8x", "heddle-zap-t-12", { "heddle.agent": "zap", "heddle.ticket": "T-12" });
  const fabSub = term("t8z", "heddle-kind", {}, { parent: "t8x", status: "working" });
  const claude = term("c1", "claude", {}, { status: "working", title: "claude" });
  const omp = term("o1", "omp", {}, { status: null, report: "omp", title: "omp" });
  const free = term("f1", "frei", {}, { status: "blocked", title: "frei" });
  const freeSub = term("f2", "frei-kind", {}, { parent: "f1", status: "working" });
  const pinned = term("p1", "angepinnt", {}, {
    status: "idle", labels: { "herdr.pinned": "1" }, title: "angepinnt",
  });
  const shell = term("s1", "zsh", {}, { status: null });
  const terms = [orch, fabAgent, fabSub, claude, omp, free, freeSub, pinned, shell];
  const listed = [
    { address: "t8k", status: "idle", pinned: false },
    { address: "t8x", status: "idle", pinned: false },
    { address: "t8z", status: "working", pinned: false },
    { address: "c1", status: "working", pinned: false },
    { address: "o1", status: "idle", pinned: false },
    { address: "f1", status: "blocked", pinned: false },
    { address: "f2", status: "working", pinned: false },
    { address: "p1", status: "idle", pinned: true },
  ];

  const visible = visibleAgents(listed, null);
  const shown = new Set([
    ...fabricRows(terms, listed, [], [], NOW).rows.map((row) => row.address),
    ...freeAgentCards(terms, listed, []).cards.map((card) => card.address),
  ]);

  // Die Anforderung im Wortlaut: jede Adresse der bisherigen Liste ist da.
  // Ungefiltert vergleichen; gefiltert prüfte die Schleife nichts.
  assert.ok(visible.length > 0);
  for (const agent of visible) assert.ok(shown.has(agent.address), `${agent.address} fehlt`);
  // Und die fünf Fälle selbst, damit der Test nicht leer besteht.
  for (const address of ["c1", "o1", "f2", "t8z", "p1"]) {
    assert.ok(shown.has(address), `${address} fehlt im Fabric-Abschnitt`);
  }
  // Die reine Shell gehört weiterhin nicht dazu.
  assert.equal(shown.has("s1"), false);
});

test("Reihenfolge: gepinnt zuerst, dann wartend, arbeitend, untätig", () => {
  const pinned = term("p1", "pin", {}, {
    status: "idle", labels: { "herdr.pinned": "1" },
  });
  const blocked = term("b1", "a-wartend", {}, { status: "blocked" });
  const error = term("e1", "b-fehler", {}, { status: "error" });
  const done = term("d1", "fertig", {}, { status: "done" });
  const working = term("w1", "arbeit", {}, { status: "working" });
  const idle = term("i1", "ruhe", {}, { status: "idle" });

  const { cards } = freeAgentCards([working, idle, blocked, pinned, done, error], [], []);
  assert.deepEqual(cards.map((card) => card.address), ["p1", "b1", "e1", "d1", "w1", "i1"]);
  assert.deepEqual(cards.map((card) => card.status), [
    "idle", "blocked", "error", "done", "working", "idle",
  ]);
});

test("Pin-Befehl setzt und entfernt herdr.pinned über terminal.pin", () => {
  assert.deepEqual(pinCommand({ address: "f1", pinned: false }), {
    command: "terminal.pin", args: { terminal: "f1", pinned: true },
  });
  assert.deepEqual(pinCommand({ address: "f1", pinned: true }), {
    command: "terminal.pin", args: { terminal: "f1", pinned: false },
  });

  const [byLabel] = freeAgentCards([
    term("f1", "frei", {}, { status: "idle", labels: { "herdr.pinned": "1" } }),
  ], [], []).cards;
  assert.equal(byLabel.pinned, true);
  assert.deepEqual(pinCommand(byLabel).args, { terminal: "f1", pinned: false });

  // `agents()` ist die frischeste Quelle, auch ohne Label am Terminal.
  const [byAgent] = freeAgentCards(
    [term("f2", "frei", {})], [{ address: "f2", status: "idle", pinned: true }], [],
  ).cards;
  assert.equal(byAgent.pinned, true);
});

test("agents.sort 'grouped' hält Angeheftete vorn und sortiert nach Maschine", () => {
  const remote = term("remote/r1", "zeta", {}, { status: "blocked" });
  const local = term("l1", "alpha", {}, { status: "idle" });
  const pinnedRemote = term("remote/p1", "pin", {}, {
    status: "idle", labels: { "herdr.pinned": "1" },
  });

  const { cards } = freeAgentCards([remote, local, pinnedRemote], [], [], "grouped");
  // Reihenfolge hängt am Maschinen-Schlüssel, nicht am übersetzten Label:
  // die lokale Maschine sortiert unter „THIS MACHINE“ zwischen „remote“ und „vps“.
  assert.deepEqual(cards.map((card) => card.address), ["remote/p1", "remote/r1", "l1"]);
  assert.deepEqual(cards.map((card) => card.name), ["pin", "zeta", "alpha"]);
  assert.deepEqual(cards.map((card) => card.group), ["remote", "remote", "Dieser Rechner"]);
});

test("agents.sort 'grouped' sortiert die lokale Maschine wie vor T-117 ein", () => {
  const remote = term("remote/a", "a-remote", {}, { status: "idle" });
  const vps = term("vps/b", "b-vps", {}, { status: "idle" });
  const workstation = term("workstation/c", "c-workstation", {}, { status: "idle" });
  const local = term("l1", "d-lokal", {}, { status: "idle" });

  // Absichtlich unsortiert hinein; „THIS MACHINE“ steht zwischen „remote“ und „vps“.
  const { cards } = freeAgentCards([workstation, local, vps, remote], [], [], "grouped");
  assert.deepEqual(
    cards.map((card) => card.address),
    ["remote/a", "l1", "vps/b", "workstation/c"],
  );
});

test("agents.sort 'grouped' bleibt bei zwei injizierten Anzeige-Labels gleich", () => {
  const remote = term("remote/a", "a-remote", {}, { status: "idle" });
  const vps = term("vps/b", "b-vps", {}, { status: "idle" });
  const workstation = term("workstation/c", "c-workstation", {}, { status: "idle" });
  const local = term("l1", "d-lokal", {}, { status: "idle" });
  const terms = [workstation, local, vps, remote];

  // Beide Labels widersprechen der Soll-Reihenfolge: einmal steht „ZZZ“ für die
  // lokale Maschine, einmal für alle entfernten. Die Karten bleiben gleich.
  const order = (localText, remoteText) => freeAgentCards(
    terms, [], [], "grouped", (machine) => (machine == null ? localText : remoteText),
  ).cards.map((card) => card.address);
  const expected = ["remote/a", "l1", "vps/b", "workstation/c"];
  assert.deepEqual(order("Dieser Rechner", "remote"), expected);
  assert.deepEqual(order("ZZZ", "AAA"), expected);

  // Die Injektion wirkt wirklich aufs Anzeige-Label, wird also nicht ignoriert.
  const { groups } = freeAgentCards(terms, [], [], "grouped", (machine) => machine ?? "ZZZ");
  assert.equal(groups.find((group) => group.machine === null).name, "ZZZ");
});

// --- Alarme (Banner in der Seitenleiste) -----------------------------------

test("Alarme: nur aktive Einträge, leere oder fehlende Liste zeigt nichts", () => {
  const alarm = {
    active: true,
    count: 2,
    alarms: [
      { id: "main:42", kind: "main", text: "main rot", actions: ["run", "ack"] },
      { id: "main:43", kind: "main", text: "zweiter", actions: ["ack"] },
    ],
  };
  assert.deepEqual(activeAlarms(alarm).map((entry) => entry.id), ["main:42", "main:43"]);
  assert.deepEqual(activeAlarms({ ...alarm, active: false }), []);
  assert.deepEqual(activeAlarms({ active: true, alarms: [] }), []);
  assert.deepEqual(activeAlarms({ active: true }), []);
  assert.deepEqual(activeAlarms(null), []);
  // Müll in der Liste wird übersprungen, nicht der ganze Banner.
  assert.deepEqual(activeAlarms({ active: true, alarms: [null, "x"] }), []);
});

test("Alarm-Knöpfe: Reihenfolge des Alarms, ack zuletzt, Unbekanntes fällt weg", () => {
  assert.deepEqual(alarmButtons({ actions: ["run", "ticket", "resume", "ack"] }), [
    { action: "run", label: "Lauf ansehen" },
    { action: "ticket", label: "Ticket öffnen" },
    { action: "resume", label: "Pause aufheben" },
    { action: "ack", label: "Quittieren" },
  ]);
  // `ack` rückt ans Ende, auch wenn der Index es vorne nennt.
  assert.deepEqual(alarmButtons({ actions: ["ack", "ticket"] }).map((b) => b.action), ["ticket", "ack"]);
  assert.deepEqual(alarmButtons({ actions: ["close", "run", "run", "open"] }).map((b) => b.action), ["run"]);
  assert.deepEqual(alarmButtons({ actions: ["close"] }), []);
  assert.deepEqual(alarmButtons(null), []);
});

test("fabricSections: jede Fabric mit ihren Teams; Teams ohne Fabric unter standard", async () => {
  const { fabricSections } = await import("../model.js");
  const group = (name) => ({ name, rows: [{}], count: 1 });
  const list = [{ name: "standard", open: 1 }, { name: "privat", open: 0 }];
  const sections = fabricSections(
    [group("p"), group("a"), group("x"), { name: "leer", rows: [], count: 0 }],
    [{ name: "p", fabric: "privat" }, { name: "a" }, { name: "leer", fabric: "privat" }],
    list,
  );
  assert.deepEqual(sections.map((section) => [section.fabric, section.groups.map((g) => g.name)]),
    [["standard", ["a", "x"]], ["privat", ["p"]]]);
  assert.equal(sections[0].open, 1, "Zähler aus der Liste bleiben erhalten");
  assert.deepEqual(fabricSections([], [], []).map((section) => section.fabric), ["standard"]);
});

test("fabricList: Fabrics mit Teams, offenen Tickets und Agenten; standard vorn", async () => {
  const { fabricList } = await import("../model.js");
  const index = {
    fabrics: ["privat", "standard"],
    teams: [{ name: "a" }, { name: "p", fabric: "privat" }],
    tickets: [{ fabric: "privat", status: "doing" }, { fabric: "privat", status: "done" }, { fabric: "standard", status: "draft" }],
  };
  assert.deepEqual(fabricList(index, [{ team: "p" }, { team: "p" }]), [
    { name: "standard", teams: 1, open: 1, agents: 0 },
    { name: "privat", teams: 1, open: 1, agents: 2 },
  ]);
  assert.deepEqual(fabricList({}, []).map((row) => row.name), ["standard"]);
});

test("Posteingangs-Zähler kommt aus dem Index", () => {
  assert.equal(inboxCount({ inbox: [{}, {}] }), 2);
  assert.equal(inboxCount({ inbox: [] }), 0);
  assert.equal(inboxCount({}), 0);
  assert.equal(inboxCount(null), 0);
});

test("Tick ist ohne Versuch sofort fällig, sonst nach einer Minute", () => {
  assert.equal(tickDue(undefined, NOW), true);
  assert.equal(tickDue(0, NOW), true);
  assert.equal(tickDue(NOW - 59_000, NOW), false);
  assert.equal(tickDue(NOW - 60_000, NOW), true);
  assert.equal(tickDue("keine Zahl", NOW), true);
});

test("Eingeklappte Fabrics: umschalten, aufräumen, Zusammenfassung, Farbe", async () => {
  const { collapsedNames, toggleCollapsed, fabricSummary, fabricTintIndex } = await import("../model.js");
  assert.deepEqual(collapsedNames(null), []);
  assert.deepEqual(collapsedNames(["a", "a", 3, ""]), ["a"]);
  assert.deepEqual(toggleCollapsed(["a"], "b"), ["a", "b"]);
  assert.deepEqual(toggleCollapsed(["a", "b"], "a"), ["b"]);
  assert.equal(fabricSummary({ teams: 1, agents: 0, open: 0 }), "1 Team · ruhig");
  assert.equal(fabricSummary({ teams: 2, agents: 3, open: 4 }), "2 Teams · 3 aktiv · 4 offen");
  assert.equal(fabricTintIndex("standard"), 0);
  const index = fabricTintIndex("elric_dev");
  assert.ok(index >= 1 && index <= 5);
  assert.equal(fabricTintIndex("elric_dev"), index);
});
