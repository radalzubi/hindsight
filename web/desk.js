"use strict";
const $ = id => document.getElementById(id);
function el(tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.className = cls;
  if (text !== "") n.textContent = text;
  return n;
}
function button(title, cls, onClick) {
  const node = el("button", title, cls);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}
function dateLabel(day, year = true) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {
    year: year ? "numeric" : undefined, month: "short", day: "numeric", timeZone: "UTC"
  });
}
function signed(n) {
  return (n < 0 ? "−" : "+") + Math.abs(n).toLocaleString("en-US");
}
function animate(node) {
  node.classList.remove("animate");
  void node.offsetWidth;
  node.classList.add("animate");
}
const dates = {jobs: ["2025-07-09", "2025-08-01", "2025-09-05"],
               rail: ["2018-02-22", "2019-01-04", "2019-01-17", "2019-04-28"]};
const questions = {jobs: "Did US nonfarm payrolls rise in June 2025?",
                   rail: "Was the L train tunnel going to close?"};
const state = {case: "jobs", day: dates.jobs[0], mode: "strict", remove: "", merged: false};
let snapshot, line = 0, sequence = 0, searchSeq = 0, decision = null, retry = null;
const sample = [
  "US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]",
  "US nonfarm payrolls rose by more than 100,000 jobs in June 2025. [july]",
  "A chatbot says growth will continue."
].join("\n");
const signLabels = {approved: "Signed off", returned: "Changes requested"};
const badges = {supported: "Supported", superseded: "Revised", conflict: "Conflict",
                contested: "Contested", abstain: "Review", unsupported: "No support"};
const railLabels = {plan: "Plan", proposal: "Proposal", decision: "Statement", service: "Service"};
const local = () => Object.hasOwn(state, "content");
const rail = () => state.case === "rail";
const rowFor = key => snapshot.evidence.find(r => r.key === key);
const target = () => snapshot.rows[line];
function effectiveEdits(payload) {
  if (!payload.corrections) return [];
  const lines = payload.content.split(/\r\n|[\n\r\u0085\u2028\u2029]/).map(s => s.trim()).filter(Boolean);
  return payload.corrections.filter(edit => edit.day <= payload.day)
    .sort((a,b) => a.day.localeCompare(b.day)).filter(edit => {
      const k = edit.line - 1;
      if (lines[k] === edit.replacement.trim()) return false;
      lines[k] = edit.replacement.trim();
      return true;
    });
}
function admittedDraft(payload) {
  if (!payload.corrections) return payload;
  const corrections = effectiveEdits(payload).map(({day, ...edit}) => edit);
  return {...payload, corrections};
}
async function post(path, payload) {
  const res = await fetch("/api/" + path, {
    method: "POST", headers: {"Content-Type": "application/json", "X-Local": "1"},
    body: JSON.stringify(admittedDraft(payload)), cache: "no-store"
  });
  if (res.status === 401) throw Error("Your local session expired. Reload to start a fresh session.");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "The local review failed.");
  return result;
}
function problem(err, again) {
  $("problem").hidden = false;
  $("error").textContent = err instanceof TypeError ? "Could not reach the local server." : err.message;
  retry = again;
  $("retry").hidden = !again;
}
$("retry").onclick = () => retry?.();
$("reload").onclick = () => location.reload();

async function read(changes = {}, {fresh = false, focus = false, dialog = ""} = {}) {
  const id = ++sequence;
  ++searchSeq;
  setReviewReady(false);
  resetBrief();
  const next = {...(fresh ? {} : state), ...changes};
  $("problem").hidden = true;
  $("pending").textContent = "Checking eligible evidence…";
  document.querySelector("main").setAttribute("aria-busy", "true");
  try {
    const result = await post("replay", next);
    if (id !== sequence) return;
    if (fresh || dialog || changes.mode !== undefined) {
      decision = null;
    }
    if (fresh) line = 0;
    for (const key in state) delete state[key];
    Object.assign(state, next);
    snapshot = result;
    if (dialog) $(dialog).close();
    if (line >= result.rows.length) line = 0;
    render();
    if (focus) $("dates").querySelector('[aria-pressed="true"]').focus({preventScroll: true});
  } catch (err) {
    if (id !== sequence) return;
    if (dialog) $(dialog === "importer" ? "importerror" : "editerror").textContent = err.message;
    else {
      problem(err, () => read(changes, {fresh, focus}));
      $("strict").checked = state.mode === "strict";
      $("merge").checked = state.merged;
    }
  } finally {
    if (id === sequence) {
      setReviewReady(Boolean(snapshot));
      $("pending").textContent = "";
      document.querySelector("main").removeAttribute("aria-busy");
    }
  }
}
function switchCase(name) {
  read({case:name, day:dates[name][0], mode:name === "rail" ? "reconstruct" : "strict",
        remove:"", merged:false}, {fresh:true});
}
$("jobs").onclick = () => switchCase("jobs");
$("rail").onclick = () => switchCase("rail");
$("strict").onchange = () => read({mode:$("strict").checked ? "strict" : "reconstruct", remove:""});
$("merge").onchange = () => read({merged:$("merge").checked, remove:""});
function step(delta) {
  const days = dates[state.case];
  const day = days[days.indexOf(state.day) + delta];
  if (day) go(day);
}
function go(day) {
  // A source available only in a later period must not be sent to an earlier review.
  read({day, remove:rail() ? "" : state.remove}, {focus:true});
}
$("prev").onclick = () => step(-1);
$("next").onclick = () => step(1);
$("dates").onkeydown = e => {
  if (["ArrowLeft","ArrowRight"].includes(e.key)) {
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
  }
};
function timeline() {
  const days = dates[state.case];
  $("dates").classList.toggle("four", rail());
  $("dates").replaceChildren(...days.map(d => {
    const node = button(dateLabel(d, false), "day", () => go(d));
    if (rail()) node.append(el("span", " " + d.slice(0,4)));
    node.setAttribute("aria-label", "As of " + dateLabel(d).replace(",", ""));
    node.setAttribute("aria-pressed", d === state.day);
    return node;
  }));
  $("prev").disabled = state.day === days[0];
  $("next").disabled = state.day === days.at(-1);
}
function render() {
  $("question").textContent = questions[state.case];
  $("jobs").setAttribute("aria-pressed", !rail() && !local());
  $("rail").setAttribute("aria-pressed", rail());
  $("open").classList.toggle("primary", local());
  $("open").classList.toggle("secondary", !local());
  $("kicker").textContent = rail() ? "Transit  /  Canarsie Tube" : "Labor market  /  June 2025";
  $("context").textContent = rail() ? "Latest account" : "June change · jobs";
  $("figure").textContent = snapshot.title;
  $("figure").classList.toggle("smallFigure", rail() || snapshot.value === null);
  $("figure").classList.toggle("negative", typeof snapshot.value === "number" && snapshot.value < 0);
  animate($("figure"));
  const vintage = rowFor(snapshot.latest[0]);
  $("caption").textContent = vintage ? vintage.title + " · " + dateLabel(vintage.date) :
    (state.remove ? "Origin withdrawn" : "No eligible edition here");
  $("railnote").hidden = !rail();
  $("strict").checked = state.mode === "strict";
  $("confidence").textContent = state.mode === "strict" ?
    "No contemporaneous copies in this case. Select reconstruction to see dated reports." :
    "Reconstruction from reports read later. Original page versions are unverified.";
  $("filetype").textContent = local() ? "Local memo" : rail() ? "Review checklist" : "Fictional memo";
  const edits = snapshot.report.edits.length;
  $("written").textContent = local() ? edits + (edits === 1 ? " edit" : " edits") :
    rail() ? "Event history" : dateLabel(dates[state.case][0]);
  $("memo").textContent = local() ? "Imported claims" : rail() ? "Tunnel outlook" : "Hiring outlook";
  $("edit").hidden = !local();
  timeline();
  renderLines();
  chooseLine(line);
  verdict();
  clearSearch();
}
function renderLines() {
  const nodes = snapshot.rows.map((r,i) => {
    const node = button("", "line", () => chooseLine(i));
    node.append(el("span",String(i+1).padStart(2,"0"),"num"), el("span", r.text, "lineText"),
                el("span", badges[r.status], "stamp " + r.status));
    node.setAttribute("aria-controls","network why");
    return node;
  });
  $("lines").replaceChildren(...nodes);
}
function verdict() {
  const available = decision && decision.day <= state.day;
  $("verdict").replaceChildren();
  $("sign").textContent = available && decision.kind === "approved" ? "Signed off ✓" : "Sign off";
  $("return").textContent = available && decision.kind === "returned" ? "Changes requested ✓" : "Request changes";
  if (!available) return;
  const changed = snapshot.rows.flatMap((r,i) => r.status !== decision.at[i] ? [i+1] : []);
  const text = signLabels[decision.kind] + " on " + dateLabel(decision.day) + ". " +
      (changed.length ? "Status changed for " + (changed.length > 1 ? "lines " : "line ") + changed.join(", ") + "." :
        decision.evidence !== snapshot.report.replay ?
          "The evidence changed. Sentence statuses are unchanged." : "Recorded in this tab.");
  $("verdict").textContent = text;
  if (dates[state.case].at(-1) !== state.day)
    $("verdict").append(button("Advance date →","link",() => step(1)));
}
function decide(kind) {
  if (!snapshot) return;
  decision = {kind, day: state.day, at: snapshot.rows.map(r => r.status),
              evidence:snapshot.report.replay, removed:state.remove, merged:state.merged};
  verdict();
}
$("sign").onclick = () => decide("approved");
$("return").onclick = () => decide("returned");

function chooseLine(i) {
  line = i;
  [...$("lines").children].forEach((n,k) => n.setAttribute("aria-pressed", k === line));
  const r = target(), n = r.origins.length, m = r.cites.length;
  $("focus").textContent = "Sentence " + String(i+1).padStart(2,"0") + "  /  " + badges[r.status];
  $("annotate").textContent = m + (m === 1 ? " citation" : " citations") + " · " +
      n + (n === 1 ? " origin" : " origins");
  const direct = rowFor(r.checked[0]);
  $("inspect").hidden = !direct;
  $("inspect").onclick = () => direct && inspect(direct);
  $("why").textContent = r.reason;
  if (local()) {
    if (r.parsed) $("why").append(el("p",r.parsed.scope + " · " + r.parsed.period + " · " +
      signed(r.parsed.amount) + " " + r.parsed.unit, "annotation"));
    $("why").append(button("Correct line", "link", editLine));
  }
  graph(r);
  origins(r);
}
function graphNode(key, title, subtitle, style = "") {
  const record = rowFor(key);
  const node = button(title, "node " + style, () => inspect(record));
  node.dataset.key = key;
  node.title = record.title + " · inspect record";
  node.append(el("span"," " + subtitle,"tiny"));
  return node;
}
function graph(r) {
  const place = $("network");
  place.replaceChildren();
  if (rail()) {
    const railpath = el("div","","railpath");
    for (const rec of snapshot.evidence) {
      railpath.append(graphNode(rec.key, railLabels[rec.key], dateLabel(rec.date,false), r.checked.includes(rec.key) ? "source" : ""));
    }
    place.append(railpath.children.length ? railpath : el("div","No eligible source at this cutoff.","empty"));
    return;
  }
  if (r.series === "intent" || local()) {
    const visible = [...new Set([...r.cites, ...r.checked])];
    const fork = el("div","","fork");
    for (const k of visible) {
      const rec = rowFor(k);
      fork.append(graphNode(k, rec.title, dateLabel(rec.date), r.checked.includes(k) ? "cited" : ""));
    }
    place.append(visible.length ? fork : el("div", "No eligible citation. Inspect a release in the ledger below.", "empty"));
    if (r.series === "intent" && visible.length === 2)
      place.append(el("div","These fictional reports use identical wording. A possible copy is a lead for review, never proof of a shared origin.","legend"));
    return;
  }
  if (!rowFor("july")) {
    place.append(el("div","Only the unattributed clipping remains. Its origin is unresolved, so it cannot confirm this claim.", "empty"));
    if (rowFor("clipping")) place.append(button("Open clipping ↗","link",() => inspect(rowFor("clipping"))));
    return;
  }
  const box = el("div","","graph");
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("aria-hidden","true");
  box.append(svg);
  const layers = [
    [["july","BLS · CES","Origin","source"]],
    [["july","Release","03 Jul","cited"],["highlights","Highlights","03 Jul","cited"]],
    [["brief","Brief","04 Jul"],["newsletter","Letter","07 Jul","cited"]],
    [["deck","Deck","06 Jul","cited"],["clipping","Clipping","Unknown","unknown"]]
  ];
  for (const [k,layer] of layers.entries()) {
    const cluster = el("div","","cluster");
    for (const args of layer) {
      if (!rowFor(args[0])) continue;
      const node = graphNode(...args);
      if (k === 0) {
        node.dataset.key = "ces";
        node.title = "Establishment survey · inspect original release";
      }
      cluster.append(node);
    }
    box.append(cluster);
  }
  place.append(box);
  if (snapshot.suspected.some(pair => pair.includes("clipping")))
    place.append(el("div","The clipping repeats the brief. Its source is unverified.","legend"));
  if (r.checked[0] && r.checked[0] !== "july")
    place.append(button("Checked against " + rowFor(r.checked[0]).title + " ↗","link",() => inspect(rowFor(r.checked[0]))));
  paint();
}
function paint() {
  const box = document.querySelector(".graph");
  if (!box || !snapshot) return;
  const svg = box.querySelector("svg");
  const outer = box.getBoundingClientRect();
  const nodes = new Map([...box.querySelectorAll(".node")].map(node => [node.dataset.key,node.getBoundingClientRect()]));
  svg.replaceChildren();
  for (const [key,end] of nodes) {
    const rec = rowFor(key);
    if (!rec) continue;
    for (const parent of rec.parents.length ? rec.parents : rec.groups) {
      const start = nodes.get(parent);
      if (!start) continue;
      const x = start.right - outer.left, y = start.top + start.height/2 - outer.top;
      const u = end.left - outer.left, v = end.top + end.height/2 - outer.top;
      const center = (x+u)/2;
      const curve = document.createElementNS(svg.namespaceURI,"path");
      curve.setAttribute("d","M"+x+" "+y+" C"+center+" "+y+" "+center+" "+v+" "+u+" "+v);
      if (parent === "ces") curve.setAttribute("class","strong");
      svg.append(curve);
    }
  }
}
new ResizeObserver(paint).observe($("network"));

function origins(r) {
  $("grouping").hidden = r.series !== "intent";
  $("merge").checked = state.merged;
  $("origin").replaceChildren(...snapshot.sources.map(o => {
    const option = el("option",o.label); option.value = o.key; return option;
  }));
  $("withdrawal").hidden = !snapshot.sources.length;
  const current = state.remove || r.origins[0] || snapshot.sources[0]?.key || "";
  $("origin").value = current;
  $("origin").disabled = Boolean(state.remove);
  $("pull").className = "button " + (state.remove ? "primary" : "warn");
  $("pull").textContent = state.remove ? "Restore origin" : "Withdraw origin";
  $("impact").replaceChildren();
  if (state.remove) {
    const {changes, excluded} = snapshot.report;
    const changed = changes.filter(c => c.before !== c.after).map(c => c.line);
    const effect = changed.length ? "Status changed on " + (changed.length > 1 ? "lines " : "line ") + changed.join(", ") + "." :
      changes.length ? "A citation path was lost. Other support survives." : "No sentence status changed.";
    $("impact").textContent = excluded.length + (excluded.length === 1 ? " record withdrawn. " : " records withdrawn. ") +
      effect + " Losing support does not prove a claim false.";
  }
}
$("pull").onclick = () => read({remove:state.remove ? "" : $("origin").value});

function inspect(r) {
  const box = $("record");
  const title = el("h2",r.title);
  title.id = "recordtitle";
  const where = r.kind === "fixture" ? "Fictional note" : r.kind === "reconstruction" ?
    "Retrospective summary · page history uncertain" : r.key === "highlights" ?
    "Dated public edition · summary" : "Archived BLS release · exact excerpt";
  box.replaceChildren(title, el("p",where,"small"),el("blockquote",r.passage));
  const list = el("dl");
  const published = r.kind === "reconstruction" || r.key === "highlights" ? dateLabel(r.date) + " · day precision" :
      dateLabel(r.date) + " · " + r.published.slice(11,16) + " ET";
  const fields = [["Citation","[" + r.key + "]"],["Location",r.locator],["Observation",r.observed],
    ["Published",published],["Transcribed",dateLabel(r.captured.slice(0,10))],["Origins",r.groups.join(", ") || "Unresolved"]];
  if (r.series === "ces") fields.push(["Estimate",signed(r.value) + " jobs · seasonally adjusted"]);
  if (r.parents.length) fields.push(["Cites",r.parents.join(", ")]);
  for (const [name,value] of fields) list.append(el("dt",name), el("dd",value));
  box.append(list);
  const hash = el("details");
  hash.append(el("summary","Version fingerprint · SHA-256"),el("p",r.hash,"tiny"));
  box.append(hash);
  if (r.url) {
    const link = el("a","Open source ↗");
    link.href = r.url; link.target = "_blank"; link.rel = "noopener noreferrer";
    box.append(el("p","The external page may include later information.","small"),link);
  }
  $("detail").showModal();
}
function ledger(records, message) {
  $("count").textContent = message;
  $("ledger").replaceChildren(...records.map(r => {
    const row = button("", "row", () => inspect(r));
    row.append(el("span",dateLabel(r.date),"indexKey"),el("span",r.title + (r.kind==="fixture"?" · Fictional":"")),
        el("span",r.passage,"summary"), el("span","↗","arrow"));
    return row;
  }));
}
function clearSearch() {
  ++searchSeq;
  $("query").value = "";
  ledger(snapshot.evidence.slice().reverse(), snapshot.evidence.length + " eligible records · " +
    dateLabel(state.day) + " · end of day in New York");
}
$("clear").onclick = clearSearch;
async function search() {
  const query = $("query").value.trim(), method = $("method").value;
  if (!query) return clearSearch();
  const id = ++searchSeq;
  try {
    const result = await post("search", {...state, query, method});
    if (id !== searchSeq || result.replay !== snapshot.report.replay) return;
    ledger(result.hits.map(h => rowFor(h.key)), result.hits.length ?
      "Top " + result.hits.length + " matches · relevance order" : "No matching record here. Try different terms.");
  } catch (err) { if (id === searchSeq) problem(err, search); }
}
$("search").onclick = search;
$("query").onkeydown = e => {if (e.key === "Enter") search();};
$("query").oninput = () => {if (!$("query").value) clearSearch();};
$("method").onchange = () => {if ($("query").value) search();};

function openMemo() {
  $("content").value = local() ? snapshot.rows.map(r=>r.text).join("\n") : "";
  $("file").value = "";
  const keys = (snapshot?.evidence || []).filter(r => r.series === "ces").map(r => "["+r.key+"]");
  $("hints").textContent = "Direct release keys · " + (keys.join("  ") || "[july]");
  $("importerror").textContent = "";
  $("importer").showModal();
}
$("open").onclick = $("edit").onclick = openMemo;
$("sample").onclick = () => { $("content").value = sample; };
$("file").onchange = async () => {
  const file = $("file").files[0];
  if (!file) return;
  try {
    if (!/\.txt$/i.test(file.name) || file.size > 24000) throw Error("Choose a UTF-8 .txt file up to 24 KB.");
    const value = new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
    if (value.length > 6000 || /[\x00-\x08\x0e-\x1f]/.test(value)) throw Error("Use up to 6,000 printable characters.");
    if ($("importer").open && $("file").files[0] === file) {
      $("content").value = value; $("importerror").textContent = "";
    }
  } catch (err) { $("importerror").textContent = err.message; }
};
$("submit").onclick = () => {
  const value = $("content").value.trim();
  if (!value) { $("importerror").textContent = "Paste a statement or choose the example."; return; }
  read({case:"jobs", day:rail() ? dates.jobs[0] : state.day, mode:"strict", remove:"", merged:false,
        content:value, corrections:[]}, {fresh:true,dialog:"importer"});
};
function editLine() {
  $("replacement").value = target().text;
  $("editerror").textContent = "";
  $("correction").showModal();
}
$("correct").onclick = () => {
  if ($("replacement").value.trim() === target().text) {
    $("editerror").textContent = "Make a change before recording this line."; return;
  }
  if (state.corrections.length >= 20) {
    $("editerror").textContent = "Export this review and start a new draft to make more than 20 edits."; return;
  }
  const correction = {day:state.day, line:line+1, replacement:$("replacement").value, reason:$("reason").value};
  read({corrections:[...state.corrections,correction]}, {dialog:"correction"});
};
document.querySelectorAll(".close").forEach(b => b.onclick = () => b.closest("dialog").close());
$("importer").onclose = () => { $("content").value = ""; $("file").value = ""; };
$("correction").onclose = () => { $("replacement").value = ""; };
function setReviewReady(ready) {
  for (const id of ["briefOpen","export","sign","return"]) $(id).disabled = !ready;
}
function currentReport() {
  // Only the visible view can contribute evidence, corrections or an earlier decision.
  const reviewed = decision && decision.day <= state.day ? decision : null;
  return {...snapshot.report, decision:reviewed,
    correctionDates:effectiveEdits(state).map(e => e.day)};
}
function saveReview(text, type, suffix) {
  const anchor = el("a");
  anchor.download = "hindsight-" + state.day + "-" + snapshot.report.replay.slice(0,8) + suffix;
  anchor.href = URL.createObjectURL(new Blob([text], {type}));
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
}
$("export").onclick = () => {
  if (snapshot) saveReview(JSON.stringify(currentReport(), null, 2) + "\n", "application/json", ".json");
};

// The text, print and copy views share one deliberately restricted field list.
// Never copy imported statements, search terms, edit text or arbitrary HTML.
function briefLines() {
  const r = currentReport();
  const out = [];
  const add = (text, style = "", jump = 0) => out.push({text,style,jump});
  const section = title => add(title, "briefLabel");
  const originName = key => snapshot.sources.find(o => o.key === key)?.label || "Unknown";
  const open = r.claims.filter(c => c.status !== "supported");
  const changed = r.changes.filter(c => c.before !== c.after);
  const refs = new Set();
  add(r.basis + " · " + dateLabel(r.day) + " · end of day in New York", "briefNote");
  add(open.length ? "Recheck " + open.length + (open.length === 1 ? " line" : " lines") + " before delivery." :
      "All " + r.claims.length + " lines have support in this view.", "briefHead");
  add(questions[r.case] + "  " + snapshot.title +
      (!rail() && typeof snapshot.value === "number" ? " jobs" : "") + ".");
  if (rail()) add(r.mode === "strict" ? "Verified editions only. No eligible records in this case." :
    "Reconstruction from later copies. Their historical page versions remain unverified.", "briefNote");
  else add("The BLS estimates refer to June 2025. Surveys of hiring intentions are fictional.", "briefNote");
  if (r.decision) {
    const signed = r.decision;
    const changes = r.claims.filter(c => signed.at[c.line - 1] !== c.status);
    add(signLabels[signed.kind] + " on " + dateLabel(signed.day) + ". " +
      (changes.length ? "Status changed since that decision on " +
        (changes.length === 1 ? "line " : "lines ") + changes.map(c => c.line).join(", ") + "." :
       signed.evidence === r.replay ? "Same evidence view." : "Evidence changed. Statuses are unchanged."));
  } else add("No decision recorded by this date.");
  if (r.merged) add("The two fictional surveys count as one origin.");
  if (r.removed) {
    section("Withdrawing " + originName(r.removed));
    add(r.excluded.length + (r.excluded.length === 1 ? " record withdrawn. " : " records withdrawn. ") + changed.length +
      (changed.length === 1 ? " status changed." : " statuses changed."));
    for (const c of r.changes) {
      const n = c.origins_after.length;
      const result = c.before !== c.after ? badges[c.before] + " → " + badges[c.after] :
        badges[c.after] + " unchanged";
      add("Line " + c.line + " · " + result + " · " + c.origins_before.length +
        " → " + n + (n === 1 ? " origin" : " origins"));
    }
    add("Loss of support does not establish falsity.", "briefNote");
  }
  section("Line checks");
  for (const c of r.claims) {
    const ids = c.checked.filter(key => Object.hasOwn(r.references,key));
    ids.forEach(key => refs.add(key));
    const counts = c.citations.length + (c.citations.length === 1 ? " citation" : " citations") +
      " · " + c.origins.length + (c.origins.length === 1 ? " origin" : " origins");
    // Only the public checklist and fictional memo may quote a sentence here.
    const text = r.basis === "User memo" ? "" : snapshot.rows[c.line - 1].text + " ";
    add("Line " + c.line + " · " + badges[c.status] + " · " + text + counts +
      (ids.length ? " · " + ids.map(k => "[" + k + "]").join(" ") : ""), "", c.line);
  }
  if (refs.size) {
    section("Checked editions");
    for (const key of refs) {
      const ref = r.references[key];
      add("[" + key + "] " + dateLabel(ref.published.slice(0,10)) + " · " + ref.edition);
    }
  }
  if (r.edits.length) {
    section("Human corrections");
    r.edits.forEach((edit,i) => add(dateLabel(r.correctionDates[i]) + " · Line " + edit.line + " · " + edit.reason));
  }
  if (r.basis === "User memo") add("Imported text and replacements are withheld. Use line numbers to check the original.", "briefNote");
  section("Evidence replay");
  add(r.replay, "briefID");
  add("Match this ID to the JSON review. It checks the evidence. Reviewer identity remains unverified.", "briefNote");
  return out;
}

function briefText() {
  return ["Hindsight · Review brief", ...briefLines().map(item => item.text)].join("\n") + "\n";
}
function renderBrief(root, print = false) {
  root.replaceChildren();
  if (print) root.append(el("h2","Hindsight · Review brief"));
  for (const {text,style,jump} of briefLines()) {
    if (!print && jump) {
      const link = button(text,"link", () => {
        $("briefDialog").close();
        chooseLine(jump - 1);
        $("lines").children[jump - 1].focus();
      });
      root.append(link);
    } else root.append(el(style === "briefLabel" ? "h3" : "p",text,style));
  }
}
function resetBrief() {
  $("briefBody").replaceChildren();
  $("printOnly").replaceChildren();
  $("copyStatus").textContent = "";
  $("briefText").hidden = true;
  $("briefText").value = "";
}
$("briefOpen").onclick = () => {
  resetBrief();
  renderBrief($("briefBody"));
  $("briefDialog").showModal();
};
$("briefDialog").onclose = resetBrief;
$("briefSave").onclick = () => saveReview(briefText(), "text/plain;charset=utf-8", "-brief.txt");
$("briefCopy").onclick = async () => {
  const text = briefText(), id = sequence;
  const active = () => id === sequence && $("briefDialog").open;
  try {
    await navigator.clipboard.writeText(text);
    if (active()) $("copyStatus").textContent = "Copied the redacted brief.";
  } catch {
    if (!active()) return;
    $("briefText").value = text;
    $("briefText").hidden = false;
    $("briefText").select();
    $("copyStatus").textContent = "Clipboard unavailable. Copy the selected text or save a file.";
  }
};
function preparePrint() {
  const root = $("printOnly");
  if (!$("briefOpen").disabled && snapshot) renderBrief(root, true);
  else root.replaceChildren(el("p", "Finish loading this review before printing."));
}
window.addEventListener("beforeprint", preparePrint);
window.addEventListener("afterprint", () => $("printOnly").replaceChildren());
$("briefPrint").onclick = () => { preparePrint(); window.print(); };
$("forget").onclick = async () => {
  try { await post("revoke", {}); location.replace("/"); }
  catch (err) { problem(err, null); }
};
read();
