import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { archiveQuery, validIsoDay, summariseFeedStates } from "../lib/maintenance-search.ts";
const source = path => readFileSync(new URL(path, import.meta.url), "utf8");
function fixture(legacy = false) {
 const db = new DatabaseSync(":memory:");
 db.exec(`CREATE TABLE ev_articles (url TEXT PRIMARY KEY, title TEXT, published_iso TEXT,${legacy ? "" : "published_at TEXT,"} excerpt TEXT,category TEXT,source TEXT,thumbnail_url TEXT,author_name TEXT)`);
 const add = db.prepare(`INSERT INTO ev_articles (url,title,published_iso,${legacy ? "" : "published_at,"} excerpt,category,source,thumbnail_url,author_name) VALUES (${Array(legacy ? 8 : 9).fill("?").join(",")})`);
 function item(id, title, day, author, category, url = "https://www.energyvoice.com/oilandgas/" + id + "/") {
   add.run(url, title, day, ...(legacy ? [] : [day + "T12:00:00Z"]), "", category, "Energy Voice", null, author);
 }
 function run(q, tokens, limit, filters = {}) { const p=archiveQuery(q,tokens,limit,filters,legacy); return db.prepare(p.sql).all(...p.bindings); }
 return { db, item, run };
}
test("search reaches older indexed items instead of the former 1500-row window", () => {
 const {db,item,run}=fixture(); db.exec("BEGIN");
 for(let i=0;i<1550;i++) item(i,"Other story","2026-12-22","Writer","North Sea");
 item(1551,"Harbour Energy unique target","2023-02-01","Erikka","North Sea");
 db.exec("COMMIT");
 assert.equal(run("harbour",["harbour"],40)[0].title,"Harbour Energy unique target");
 assert.equal(run("",[],999).length,40); db.close();
});
test("author, category, and before filter are applied before cap", () => {
 const {db,item,run}=fixture();
 item(1,"North Sea report","2026-12-23","Ryan","North Sea");
 item(2,"North Sea report","2024-02-01","Erikka","North Sea");
 item(3,"Offshore wind report","2023-02-01","Erikka","Policy & Regulation");
 assert.deepEqual(run("report",["report"],1,{author:"erikka",category:"North Sea",before:"2025-01-01"}).map(x=>x.url),["https://www.energyvoice.com/oilandgas/2/"]);
 assert.equal(run("report",["report"],40,{category:"Energy Transition"})[0].title,"Offshore wind report");
 db.close();
});
test("SQL injection and literal wildcard are safely bound",()=>{
 const {db,item,run}=fixture();
 item(1,"Project 50% completed","2024-03-01","Writer","North Sea"); item(2,"Project regular completed","2024-03-01","Writer","North Sea");
 assert.equal(run("50%",["50%"],40).length,1);
 assert.equal(run("' OR 1=1 --",["' OR 1=1 --"],40).length,0); db.close();
});
test("legacy schema without published_at queries correctly",()=>{
 const {db,item,run}=fixture(true); item(1,"Older legacy story","2024-03-01","Writer","North Sea");
 const rows=run("legacy",["legacy"],40); assert.equal(rows.length,1); assert.equal(rows[0].published_at,null); db.close();
});
test("date filters validate real calendar days",()=>{assert.equal(validIsoDay("2024-02-29"),true);assert.equal(validIsoDay("2026-02-29"),false);assert.equal(validIsoDay("2026-12-32"),false);});
test("health states separate errors, delays, missing telemetry and recent results without raw errors",()=>{
 const now=Date.parse("2026-12-23T10:00:00Z");
 const rows=[{feed_key:"ev_articles",last_synced_at:"2026-12-23 09:00:00",status:"error: WP REST access denied (403) private details"},
 {feed_key:"radar_events",last_synced_at:"2026-12-23 06:00:00",status:"ok"},
 {feed_key:"policy_reports",last_synced_at:"2026-12-23 09:30:00",status:"no-new-items"}];
 const states=summariseFeedStates(rows,now);
 assert.deepEqual(states.map(s=>s.state),["error","stale","recent"]);
 assert.doesNotMatch(JSON.stringify(states),/private details|403/);
 assert.equal(summariseFeedStates([],now)[0].state,"unknown");
});
test("search route has no WordPress fetch fallback; homepage uses native search form",()=>{
 const route=source("../app/api/search/route.ts");
 assert.doesNotMatch(route,/wp-json|searchEnergyVoiceOlderArchive/);
 assert.match(route,/readEvArticlesFromD1/); assert.match(route,/sourceWarnings/);
 assert.match(source("../app/page.tsx"),/action="\/search" method="get"/);
});
test("confirmed radar read excludes known synthetic V1 IDs and feed API has no seed fallback",()=>{
 const d1=source("../lib/d1-store.ts");
 assert.match(d1,/id NOT GLOB 'scot-fmq-/); assert.match(d1,/id NOT GLOB 'uk-pmq-/);
 for(const p of ["radar-feed","reports-feed"]) assert.doesNotMatch(source(`../app/api/${p}/route.ts`),/INITIAL_.*ITEMS/);
});
