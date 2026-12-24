/* Optional DOM integration test. Uses real Python dispatch, no network or storage.
   JS DOM has no layout engine, native dialog controls or object URLs. */
"use strict";
const {readFileSync} = require("node:fs");
const {spawnSync} = require("node:child_process");
const {Script} = require("node:vm");
const assert = require("node:assert/strict");
const {JSDOM} = require("jsdom");
const portable = process.argv.includes("--portable");
const build = portable && spawnSync("python3",["-B","-S","portable.py"], {encoding:"utf8"});
if (portable) assert.equal(build.status,0,build.stderr);
const dom = new JSDOM(portable ? build.stdout : readFileSync("web/index.html","utf8"), {
  runScripts:"outside-only", url:"http://127.0.0.1:8713/"
});
const w = dom.window;
const $ = id => w.document.getElementById(id);
w.ResizeObserver = class {observe() {}};
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event("close")); };
let download, filename, printed;
w.Blob = Blob;
w.URL.createObjectURL = file => { download = file; return "blob:test"; };
w.URL.revokeObjectURL = () => {};
w.HTMLAnchorElement.prototype.click = function () { filename = this.download; };
w.print = () => {
  w.dispatchEvent(new w.Event("beforeprint"));
  printed = $("printOnly").textContent;
  w.dispatchEvent(new w.Event("afterprint"));
};
w.fetch = async (path, options) => {
  assert.ok(!portable,"Portable edition must not call the server");
  assert.equal(options.method, "POST");
  assert.equal(options.headers["X-Local"], "1");
  assert.match(path,/^\/api\/(replay|search)$/);
  const cmd = "import json,sys; from app import dispatch; " +
    "print(json.dumps(dispatch(sys.argv[1],json.load(sys.stdin),'test')))";
  const run = spawnSync("python3",["-B","-c",cmd,path],{input:options.body, encoding:"utf8"});
  if (run.status !== 0) throw Error(run.stderr);
  return {ok:true,json: async () => JSON.parse(run.stdout)};
};
const source = portable ? w.document.querySelector("script:not([type])").textContent : readFileSync("web/desk.js","utf8");
new Script(source).runInContext(dom.getInternalVMContext());
const settle = () => new Promise(resolve => setImmediate(resolve));
async function click(id) {
  (typeof id==="string" ? $(id) : id).click();
  await settle();
  assert.equal($("problem").hidden,true,$("error").textContent);
}
async function checkBrief({hasDecision = false, memo, edits} = {}) {
  await click("briefOpen");
  assert.equal($("briefDialog").open, true);
  if (process.env.DOM_AXE && !portable && !memo)
    await require("./accessibility.cjs")(dom,__dirname,"redacted brief");
  await click("briefSave");
  assert.match(filename,/-brief[.]txt$/);
  const text = await download.text();
  await click("briefPrint");
  assert.equal($("printOnly").children.length,0);
  for (const line of text.trim().split("\n")) assert.ok(printed.includes(line), line);
  await click("briefCopy");
  assert.equal($("briefText").value,text);
  assert.equal($("briefText").hidden,false);
  assert.match($("copyStatus").textContent,/Clipboard unavailable/);
  $("briefDialog").close();
  assert.equal($("briefText").value,"");
  await click("export");
  assert.match(filename,/[.]json$/);
  const raw = await download.text();
  const run = spawnSync("python3",["-B","-S","-c",
    "import json,sys; from verify_report import verify; " +
    "data=json.load(sys.stdin); print(json.dumps(verify(data['raw'].encode(),memo=data.get('memo'),edits=data.get('edits'))))"],
    {input:JSON.stringify({raw,memo,edits}),encoding:"utf8"});
  assert.equal(run.status,0,run.stderr);
  const verified = JSON.parse(run.stdout);
  assert.ok(text.includes(verified.replay));
  assert.equal(verified.decision_view_checked,hasDecision);
  return text;
}
(async () => {
  await settle();
  assert.equal($("figure").textContent,"+147,000");
  assert.equal(w.document.querySelectorAll(".graph path").length,5);
  if(process.env.DOM_AXE && !portable) await require("./accessibility.cjs")(dom,__dirname,"evidence screen 1");
  const initial = await checkBrief();
  assert.match(initial,/5 citations · 1 origin/);
  assert.match(initial,/USDL-25-1089/);
  assert.doesNotMatch(initial,/14,000|13,000|USDL-25-1202/);
  await click("inspect");
  assert.match($("record").textContent,/USDL-25-1089/);
  assert.doesNotMatch($("record").textContent,/14,000/);
  $("detail").close();
  await click("sign");
  await click("next");
  assert.equal($("figure").textContent,"+14,000");
  assert.match($("verdict").textContent,/line 1/);
  const august = await checkBrief({hasDecision:true});
  assert.match(august,/Status changed since that decision on line 1/);
  assert.match(august,/USDL-25-1202/);
  assert.doesNotMatch(august,/13,000|USDL-25-1344/);
  await click("next");
  assert.equal($("figure").textContent,"−13,000");
  assert.equal(w.document.querySelectorAll(".superseded").length,2);
  await click("pull");
  assert.match($("impact").textContent,/lines 1, 2/);
  assert.equal($("figure").textContent,"No evidence");
  const removed=await checkBrief({hasDecision:true});
  assert.match(removed,/2 statuses changed/);
  assert.match(removed,/Line 2 · Revised → No support/);
  assert.doesNotMatch(removed,/USDL-|13,000/);
  await click("briefOpen");
  await click($("briefBody").querySelectorAll("button")[2]);
  assert.equal($("briefDialog").open,false);
  assert.equal($("lines").lastChild.getAttribute("aria-pressed"),"true");
  await click("pull");
  assert.equal($("figure").textContent,"−13,000");
  await click($("lines").lastChild);
  assert.match($("annotate").textContent,/2 origins/);
  await click("pull");
  assert.match(await checkBrief({hasDecision:true}),/Line 3 · Supported unchanged · 2 → 1 origin/);
  await click("pull");
  await click("merge");
  assert.match($("annotate").textContent,/1 origin/);
  await click("pull");
  assert.match($("lines").lastChild.textContent,/No support/);
  await click("rail");
  assert.equal($("figure").textContent,"Closure planned");
  await click("next");
  assert.equal($("figure").textContent,"Alternative proposed");
  await click("next");
  await click("next");
  assert.equal($("figure").textContent,"Reduced service");
  await click("strict");
  assert.equal($("ledger").children.length,0);
  const strict = await checkBrief();
  assert.match(strict,/Verified editions only/);
  assert.doesNotMatch(strict,/Reduced service|amNewYork|DOT|Barone/);
  if (portable) {
    console.log("Portable Hindsight passed offline briefs and independent JSON replay.");
    dom.window.close();
    return;
  }
  await click("jobs");
  await click("open");
  await click("sample");
  $("content").value += "\n<img src=x onerror=alert(1)>";
  const memo = $("content").value;
  await click("submit");
  assert.equal(w.document.querySelectorAll("#lines img").length,0);
  assert.equal($("lines").children.length,4);
  await click("next");
  await click($("why").querySelector("button"));
  $("replacement").value = "US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]";
  await click("correct");
  assert.match($("written").textContent,/1 edit/);
  if(process.env.DOM_AXE && !portable) await require("./accessibility.cjs")(dom,__dirname,"evidence screen 2");
  assert.match($("lines").firstChild.textContent,/Supported/);
  const edits = [{line:1,reason:"amount",replacement:"US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]"}];
  const revised = await checkBrief({memo, edits});
  assert.match(revised,/Aug 1, 2025 · Line 1 · amount/);
  assert.doesNotMatch(revised,/chatbot|onerror|147,000|US nonfarm payrolls rose/);
  $("query").value = "revision";
  await click("search");
  assert.match($("ledger").textContent,/first revision/);
  await click("prev");
  assert.doesNotMatch($("ledger").textContent,/first revision/);
  assert.match($("lines").firstChild.textContent,/147,000/);
  assert.doesNotMatch($("lines").textContent,/14,000/);
  assert.match($("written").textContent,/0 edits/);
  assert.doesNotMatch(await checkBrief({memo}),/Human corrections|Aug 1|14,000|chatbot|onerror/);
  await click($("why").querySelector("button"));
  $("replacement").value = "US nonfarm payrolls rose by 14,000 jobs in June 2025. [august]";
  await click("correct");
  await click("next");
  assert.match($("written").textContent,/1 edit$/);
  assert.match($("lines").firstChild.textContent,/Supported/);
  console.log("Hindsight DOM flow passed using real Python dispatch.");
  dom.window.close();
})().catch(err => { console.error(err); process.exitCode = 1; dom.window.close(); });
