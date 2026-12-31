// @ts-nocheck -- throwaway e2e proof, #66019: one unreadable stored row next to healthy limited threads, in the installed app
import * as FS from "node:fs"; import * as P from "node:path"; import { it } from "vite-plus/test";
import { sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as W from "./e2eWs.ts"; import * as M from "./e2eMore.ts"; import * as A from "./e2eApp.ts"; import * as I from "./e2eInst.ts";
const { out } = A, { DatabaseSync } = process.getBuiltinModule("node:sqlite"), RUNS = "orchestration_v2_projection_runs", ITEMS = "orchestration_v2_projection_turn_items", FILES = ["", "-wal", "-shm"];
const T = { healthy: "Sign-in checklist", newerr: "Signup page", run: "Billing page", older: "Pricing page", olderr: "Help page" };
it("unreadable error of the newest run", async () => {
  D.os(); W.dropGitEnv(); const base = D.tmp("limit"), root = P.join(base, "My Work"), keep = P.join(base, "keep"), ids = {}; FS.mkdirSync(root); FS.mkdirSync(keep); let a, ws;
  const shot = (n) => a.page.screenshot().then((b) => D.png(`${D.LABEL}-${process.platform}-${n}`, b)), flat = async () => (await a.page.evaluate(() => document.body.innerText)).replace(/\s*\n+\s*/g, " / ");
  await A.guard("run", async () => {
    if (!process.env.E2E_BUILT) D.build(D.LABEL); if (A.MODE === "packaged" && !process.env.E2E_EXE) process.env.E2E_EXE = await I.install(base);
    const agent = P.join(base, "agent"); FS.mkdirSync(agent); FS.copyFileSync(P.join(import.meta.dirname, "e2eLimit.mjs"), P.join(agent, "agent.mjs"));
    const settings = { autoResumeLimitedThreads: true, automaticGitFetchInterval: 0, defaultModelSelection: { instanceId: "scripted", model: "scripted" }, providerInstances: { scripted: { driver: "acpRegistry", displayName: "Scripted agent", enabled: true, config: { source: "local", commandPath: process.execPath, commandArgs: [P.join(agent, "agent.mjs")] } } } };
    const proj = D.gitRepo(P.join(root, "acme")), boot = async () => { a = await A.start(root, settings); a.page.setDefaultTimeout(12_000); }, st = (id) => M.db(a.home)(`select status s from ${RUNS} where thread_id = ? order by ordinal`, id).map((r) => r.s).join();
    const ud = P.join(root, "home", "userdata"), db = P.join(ud, "statev2.sqlite"), copy = (from, to) => { for (const s of FILES) { FS.rmSync(P.join(to, `statev2.sqlite${s}`), { force: true }); if (FS.existsSync(P.join(from, `statev2.sqlite${s}`))) FS.copyFileSync(P.join(from, `statev2.sqlite${s}`), P.join(to, `statev2.sqlite${s}`)); } };
    await boot(); D.addProject(a.home, proj); for (const k in T) ids[k] = await D.thread(a.home, proj, `LIMIT-7200 Review the ${T[k].toLowerCase()}`, T[k], "scripted", "scripted");
    await D.until(() => Object.values(ids).every((i) => st(i) === "failed"), 60_000, "first limits"); ws = await W.connect(a.home, a.origin);
    for (const k of ["older", "olderr"]) await ws.call("orchestration.dispatchCommand", { commandId: W.uid(), type: "message.dispatch", createdBy: "user", creationSource: "web", threadId: ids[k], messageId: W.uid(), text: "LIMIT-7200 Please try again", attachments: [], dispatchMode: { type: "start_immediately" }, modelSelection: { instanceId: "scripted", model: "scripted" } });
    await D.until(() => ["older", "olderr"].every((k) => st(ids[k]) === "failed,failed"), 60_000, "second limits"); await sleep(1500);
    const listed = async (ms) => { await D.until(async () => { const t = await flat(); return Object.values(T).every((x) => t.includes(x)); }, ms); const t = await flat(); return Object.values(T).filter((x) => t.includes(x)).length; };
    out(`app up, ${A.MODE}, page ${new URL(a.page.url()).protocol}, before any damage threads listed ${await listed(20_000)} of 5`); ws.close(); ws = null; await a.close(); await sleep(1500); copy(ud, keep);
    const hurt = {
      newerr: (d) => d.prepare(`update ${ITEMS} set payload_json='{' where type='error' and run_id=(select run_id from ${RUNS} where thread_id=? order by ordinal desc limit 1)`).run(ids.newerr).changes,
      run: (d) => d.prepare(`update ${RUNS} set payload_json='{' where thread_id=?`).run(ids.run).changes,
      older: (d) => chain(d, ids.older, (first) => d.prepare(`update ${RUNS} set payload_json='{' where run_id=?`).run(first).changes),
      olderr: (d) => chain(d, ids.olderr, (first) => { d.prepare(`update ${RUNS} set payload_json=json_set(payload_json,'$.usageLimitContinuationOfRunId','run:older') where run_id=?`).run(first); return d.prepare(`update ${ITEMS} set payload_json='{' where run_id=? and type='error'`).run(first).changes; }),
    }, chain = (d, id, f) => { const [x, y] = d.prepare(`select run_id r from ${RUNS} where thread_id=? order by ordinal`).all(id).map((q) => q.r); d.prepare(`update ${RUNS} set payload_json=json_set(payload_json,'$.usageLimitContinuationOfRunId',?) where run_id=?`).run(x, y); return f(x); };
    for (const [c, keys] of [["newest-error", ["newerr"]], ["rows-put-back", []], ...(D.LABEL === "main" ? [] : [["all-four", Object.keys(hurt)]])]) await A.guard(c, async () => {
      copy(keep, ud); const d = new DatabaseSync(db), n = keys.map((k) => `${T[k]} ${hurt[k](d)} row`); d.close(); FS.rmSync(P.join(ud, "logs"), { recursive: true, force: true });
      const t0 = Date.now(); await boot(); const up = Date.now() - t0; await a.go("#/"); const got = await listed(25_000); out(`RESULT ${c} | damaged: ${n.join(", ") || "nothing"} | app and server up after ${Math.round(up / 1000)} s | threads listed ${got} of 5 | ${(await flat()).slice(0, 220)}`); await shot(`${c}-list`);
      const open = async (k) => { await a.go(`#/${a.environmentId}/${encodeURIComponent(ids[k])}`); await sleep(2500); return await flat(); };
      let t = await open("healthy"); out(`RESULT ${c} healthy thread: limit shown ${/usage limit|used all of this plan/i.test(t)}, resume time ${/Resumes [^/]*/.exec(t)?.[0] ?? "none"}`);
      const e = a.page.locator('[contenteditable="true"]').filter({ visible: true }).last(); let typed = "typed in the app"; try { await e.click(); await a.page.keyboard.insertText("What is left?"); await sleep(400); await a.page.keyboard.press("Enter"); } catch (x) { typed = `could not type: ${String(x).slice(0, 160)}`; }
      const ok = !!(await D.until(() => /completed$/.test(st(ids.healthy)), 25_000)); await sleep(1200); t = await flat(); out(`RESULT ${c} healthy thread, new message ${typed}: answered ${ok}, answer on screen ${t.includes("3 open items")}, runs ${st(ids.healthy)}`); await shot(`${c}-healthy`);
      for (const k of keys.length ? keys : ["newerr"]) { t = await open(k); out(`${c} opened "${T[k]}"${keys.length ? " (damaged)" : ""}: ${/could not load/i.test(t) ? "could not load" : "opens"} | ${t.slice(-240)}`); } if (keys.length) await shot(`${c}-damaged`);
      const r = new DatabaseSync(db, { readOnly: true }), left = [RUNS, ITEMS].reduce((s, x) => s + r.prepare(`select count(*) n from ${x} where payload_json='{'`).get().n, 0); r.close();
      const logs = P.join(ud, "logs"), txt = a.log() + (FS.existsSync(logs) ? FS.readdirSync(logs, { recursive: true }).map((f) => { try { return FS.readFileSync(P.join(logs, String(f)), "utf8"); } catch { return ""; } }).join("\n") : ""), count = (re) => (txt.match(re) ?? []).length;
      out(`RESULT ${c} afterwards: damaged rows still stored ${left}, log: thread list errors ${count(/GetShellSnapshotError/g)}, malformed JSON ${count(/malformed JSON/g)}, skipped damaged history ${count(/Skipped usage-limit recovery/g)}`); await a.close(); a = null;
    }).finally(async () => { if (a) { await shot(`${c}-stopped`).catch(() => {}); await a.close(); a = null; } });
  });
  ws?.close(); if (a) await a.close(); out("done");
}, 2_100_000);
