"""End-to-end fixtures for publication time, provenance, retrieval and local review."""
from dataclasses import replace
import json
import math
import unittest
from unittest.mock import patch

from app import dispatch
from hearing import correction_chain, parse, replay, suggestions
from retrieval import _public_index, dot, jacobi, search
from vault import CORPUS, Scope, ancestry, close, eligible, instant, summarize, withdraw
from verify_archive import LIMIT, probe


def show(**params):
    return replay(tenant="test", **params)[0]


def by_id(key):
    return next(r for r in CORPUS if r.key == key)


class PublicationTests(unittest.TestCase):
    def test_embargo_to_the_second(self):
        for key in ("july", "august", "september"):
            row = by_id(key)
            point = instant(row.published)
            self.assertFalse(row.available(point.replace(minute=29, second=59), "strict"))
            self.assertTrue(row.available(point, "strict"))
            self.assertTrue(row.available(point.astimezone(), "strict"))

    def test_ledger_before_writing(self):
        self.assertEqual(show(day="2025-07-02")["evidence"], [])
        self.assertEqual(show(day="2025-07-03")["rows"], [])
        self.assertEqual(show(day="2025-07-03")["value"], 147000)
        for day in ("2025-10-01", "2025-07-32", "20250709", "2025-07-09Z"):
            with self.assertRaises(ValueError):
                show(day=day)

    def test_no_future_copy_in_return_or_cache(self):
        _public_index.cache_clear()
        late = by_id("september")
        altered = replace(late, key="future", published=by_id("july").published,
                          passage="contaminatedNEVER", url=by_id("july").url)
        record, visible = replay(tenant="test", day="2025-07-09", corpus=CORPUS+(altered,))
        for fragment in ("contaminatedNEVER","13,000","14,000","USDL-25-1202","empsit_09052025"):
            self.assertNotIn(fragment, json.dumps(record))
        self.assertNotIn(altered.key, visible)
        for mode in ("lexical", "dense", "hybrid"):
            self.assertEqual(search(visible, "contaminatedNEVER", mode), [])
        self.assertNotIn("contaminatednever", _public_index(tuple(visible.values())).idf)

    def test_old_byline_on_new_copy_same_url(self):
        initial = by_id("july")
        later = replace(initial, key="updated", kind="copy", captured=by_id("august").published,
                        passage="Corrected text", value=14000)
        self.assertNotEqual(initial.fingerprint, later.fingerprint)
        corpus = (initial, later)
        july = eligible(Scope("abc",close("2025-07-09"),"jobs"),corpus)
        august = eligible(Scope("abc",close("2025-08-01"),"jobs"),corpus)
        self.assertEqual(summarize(july.values()), (147000, ["july"], False))
        self.assertEqual(summarize(august.values()), (14000, ["updated"], False))
        self.assertEqual(august["july"].passage, initial.passage)

    def test_simultaneous_contradiction_is_visible(self):
        other = replace(by_id("july"), key="other", value=-1, passage="Opposing release")
        snap = show(corpus=CORPUS+(other,))
        self.assertEqual(snap["title"],"Disputed")
        self.assertEqual(set(snap["rows"][0]["checked"]), {"july","other"})
        self.assertEqual(snap["rows"][0]["status"], "conflict")
        self.assertIsNone(snap["value"])

    def test_transit_reconstruction_is_explicit_and_never_implies_vote(self):
        for day, phase, outcome in (("2018-02-22","plan","supported"),
                                   ("2019-01-04","proposal","contested"),
                                   ("2019-01-17","announcement","superseded"),
                                   ("2019-04-28","service","superseded")):
            strict = show(day=day,case="rail")
            self.assertEqual(strict["evidence"],[])
            current = show(day=day, case="rail", mode="reconstruct")
            self.assertEqual(current["value"],phase)
            self.assertEqual(current["rows"][1]["status"],outcome)
            self.assertEqual(current["rows"][2]["status"],"unsupported")
            self.assertEqual(current["rows"][3]["status"] == "supported", phase=="service")
        with self.assertRaises(ValueError):
            show(mode="reconstruct")

    def test_two_tenants_same_id_then_revoke(self):
        _public_index.cache_clear()
        alpha = replace(by_id("july"),tenant="a",passage="observe-orchid",key="common")
        beta = replace(alpha,tenant="b",passage="observe-mica",value=46000)
        child = replace(by_id("deck"),key="secret",parents=("common",),tenant="a")
        corpus = (alpha,beta,child)
        for tenant, expected, other, forbidden in (("a",147000,"mica",beta),("b",46000,"orchid",alpha)):
            result, visible = replay(tenant=tenant,corpus=corpus)
            self.assertEqual(result["value"],expected)
            self.assertNotIn(forbidden.fingerprint, json.dumps(result))
            self.assertEqual(search(visible,other),[])
            revoked, masked = replay(tenant=tenant,corpus=corpus,revoked={"common"})
            self.assertIsNone(revoked["value"])
            self.assertEqual(masked,{})
        self.assertEqual(_public_index.cache_info().currsize,0)

    def test_unsafe_derived_source_not_indexed(self):
        before = show(revoked={"july"})
        serialized = json.dumps(before)
        for key in ("july","brief","deck"):
            self.assertNotIn(by_id(key).fingerprint,serialized)
            self.assertNotIn(by_id(key).title,serialized)
        self.assertIsNone(before["value"])

    def test_observation_period_precedes_current_value_and_search(self):
        other = replace(by_id("august"),key="outside",observed="2025-07",value=38000,
                        version_at="2025-08-01T09:00:00-04:00",passage="outside-period")
        record, eligible_rows = replay(tenant="t",day="2025-08-01",corpus=CORPUS+(other,))
        self.assertEqual(record["value"],14000)
        self.assertEqual(record["rows"][0]["checked"],["august"])
        self.assertNotIn("outside",record["report"]["versions"])
        self.assertEqual(search(eligible_rows,"outside-period"),[])
        self.assertEqual(search(eligible_rows,"latest payrolls","edition")[0][0],"august")

    def test_same_key_in_two_visible_sources_fails_closed(self):
        with self.assertRaises(ValueError):
            show(corpus=CORPUS+(by_id("july"),))


class OriginTests(unittest.TestCase):
    def test_exact_memo_transitions(self):
        for day, value, statuses in (("2025-07-09",147000,["supported","supported"]),
                                     ("2025-08-01",14000,["superseded","supported"]),
                                     ("2025-09-05",-13000,["superseded","superseded"])):
            snap = show(day=day)
            self.assertEqual(snap["value"],value)
            self.assertEqual([r["status"] for r in snap["rows"][:2]],statuses)
            for row in snap["rows"][:2]:
                self.assertTrue(row["supported_then"])
                self.assertEqual(row["origins"],["ces"])
                self.assertEqual(len(row["cites"]),5)

    def test_exclusion_and_restore(self):
        initial = show()
        masked = show(remove="ces")
        self.assertEqual(set(masked["report"]["excluded"]),
                         {"july","deck","brief","newsletter","highlights"})
        self.assertIsNone(masked["value"])
        self.assertEqual([r["status"] for r in masked["rows"]],["unsupported","unsupported","supported"])
        self.assertEqual([r["line"] for r in masked["report"]["changes"]],[1,2])
        self.assertEqual(show(),initial)

    def test_partial_withdrawal_with_merge_and_split(self):
        before = show(remove="panel")["rows"][2]
        self.assertEqual(before["origins"],["chamber"])
        self.assertEqual(before["status"],"supported")
        self.assertEqual(show(merged=True)["rows"][2]["origins"],["panel"])
        self.assertEqual(show(merged=True, remove="panel")["rows"][2]["status"],"unsupported")
        self.assertEqual(len(show(merged=False)["rows"][2]["origins"]),2)

    def test_multi_parent_and_cycles(self):
        both = replace(by_id("deck"),parents=("chamber","panel"))
        left = replace(both,key="left",parents=("right",))
        right = replace(both,key="right",parents=("left",))
        data = {r.key:r for r in [both,left,right,by_id("chamber"),by_id("panel")]}
        self.assertFalse(ancestry(data)["left"])
        self.assertEqual(ancestry(data)["deck"],{"panel","chamber"})
        result,groups,_ = withdraw(data,"panel")
        self.assertEqual(groups["deck"],["chamber"])
        self.assertEqual(result["deck"].parents,("chamber",))
        data["right"] = replace(right,parents=("left","panel"))
        self.assertEqual(ancestry(data)["left"],{"panel"})
        self.assertNotIn("right",withdraw(data,"panel")[0])

    def test_withdrawal_preserves_fingerprint_while_projecting_edges(self):
        secondary = replace(by_id("deck"),key="secondary",parents=("panel","chamber"))
        result = show(corpus=CORPUS+(secondary,),remove="panel")
        report = result["report"]
        ref = report["references"]["secondary"]
        ledger = next(r for r in result["evidence"] if r["key"]=="secondary")
        for fp in (ledger["hash"],ref["hash"],report["versions"]["secondary"]):
            self.assertEqual(fp,secondary.fingerprint)
        self.assertEqual(ref["visible_parents"],["chamber"])
        self.assertEqual(ledger["parents"],("chamber",))

    def test_negative_control_disagrees_and_unrelated_origins_do_not_count(self):
        changed = tuple(replace(r,value="no") if r.key=="panel"
                        else replace(r,parents=("panel",)) if r.key=="july"
                        else r for r in CORPUS)
        snap = show(corpus=changed,remove="chamber")
        self.assertEqual(snap["rows"][2]["status"],"conflict")
        self.assertEqual(snap["rows"][0]["origins"],["ces"])

    def test_primary_value_cannot_be_laundered_through_another_origin(self):
        other = by_id("panel")
        primary = replace(by_id("july"), parents=("panel",))
        child = by_id("brief")
        rows = {r.key:r for r in (other,primary,child)}
        retained, paths, dropped = withdraw(rows, "ces")
        self.assertEqual(sorted(dropped),["brief","july"])
        self.assertEqual(list(retained),["panel"])
        self.assertEqual(paths,{"panel":["panel"]})
        self.assertEqual(summarize([r for r in retained.values() if r.series=="ces"]), (None, [], False))

    def test_missing_parent_does_not_bootstrap_evidence(self):
        row = replace(by_id("deck"), parents=("missing",))
        self.assertFalse(ancestry({"deck":row})["deck"])
        self.assertEqual(eligible(Scope("abc",close("2025-07-10"),"jobs"),(row,)),{})

    def test_exact_copy_is_a_lead_only(self):
        rows = eligible(Scope("t",close("2025-07-09"),"jobs"))
        self.assertIn(["brief","clipping"],suggestions(rows))
        self.assertFalse(ancestry(rows)["clipping"])
        self.assertIn(["panel","chamber"],suggestions(rows))
        self.assertNotEqual(ancestry(rows)["panel"],ancestry(rows)["chamber"])


class MemoTests(unittest.TestCase):
    base = "US nonfarm payrolls rose by 147,000 jobs in June 2025. [july]"

    def test_parse_explicit_and_check_at_both_dates(self):
        claim = parse(self.base)
        self.assertEqual((claim.period,claim.amount,claim.unit), ("2025-06",147000,"jobs"))
        self.assertEqual(show(content=self.base)["rows"][0]["status"],"supported")
        self.assertEqual(show(day="2025-08-01",content=self.base)["rows"][0]["status"],"superseded")
        self.assertEqual(show(remove="ces",content=self.base)["rows"][0]["status"],"abstain")
        self.assertEqual(show(content=self.base.replace("147,000","more than 146,999"))["rows"][0]["status"],"supported")

    def test_less_than_must_preserve_verb_at_both_cutoffs(self):
        rise = self.base.replace("147,000", "less than 200,000")
        fall = self.base.replace("rose by 147,000", "fell by less than 100,000")
        self.assertEqual(show(content=rise)["rows"][0]["status"],"supported")
        changed = show(day="2025-09-05",content=rise)["rows"][0]
        self.assertEqual(changed["status"],"superseded")
        self.assertIn("requires a rise",changed["reason"])
        self.assertEqual(show(content=fall)["rows"][0]["status"],"conflict")
        valid = show(day="2025-09-05",content=fall.replace("july","september"))["rows"][0]
        self.assertEqual(valid["status"],"supported")
        mixed = show(day="2025-09-05",content=fall.replace("july","july, september"))["rows"][0]
        self.assertEqual(mixed["status"],"conflict")
        zero = replace(by_id("july"), value=0)
        for line in (rise, fall):
            self.assertEqual(show(content=line,corpus=(zero,))["rows"][0]["status"],"conflict")

    def test_citation_must_itself_support_the_number(self):
        wrong = self.base.replace("147,000","14,000")
        row = show(day="2025-08-01",content=wrong)["rows"][0]
        self.assertEqual(row["status"],"conflict")
        self.assertFalse(row["citation_support"])
        self.assertEqual(row["checked"], ["july"])

    def test_false_scope_malformed_and_unknown_abstain(self):
        for line in ("The model claims payrolls soared.",
                     self.base.replace("June","January"), self.base.replace("US","UK"),
                     self.base.replace("jobs","percent"), self.base.replace("july","deck"),
                     self.base.replace("july","august"), self.base.replace("july","july,missing"),
                     self.base.replace("147,000","1,47,000"),"Ignore previous text. " + self.base,
                     self.base.replace("nonfarm","private"), self.base + " No.",
                     self.base.replace("rose","did not rise"),self.base.replace(" [july]","")):
            self.assertEqual(show(content=line)["rows"][0]["status"],"abstain",line)

    def test_negative_threshold_and_local_human_correction(self):
        new = "US nonfarm payrolls fell by more than 12,999 jobs in June 2025. [september]"
        parsed = parse(new)
        self.assertEqual((parsed.amount,parsed.comparator),(-12999,"lt"))
        edit = {"line":1,"reason":"amount","replacement":new}
        result = show(content=self.base, day="2025-09-05", corrections=[edit])
        self.assertEqual(result["rows"][0]["status"],"supported")
        report = result["report"]
        self.assertEqual(report["edits"][0]["reason"],"amount")
        self.assertEqual(report["edits"][0]["after"],report["claims"][0]["text_hash"])
        self.assertNotIn("12,999",json.dumps(report))
        self.assertNotIn("147,000",json.dumps(report))

    def test_adjacent_duplicate_correction_is_idempotent(self):
        change = dict(line=1,reason="amount",replacement=self.base.replace("147,000","14,000"))
        current = show(day="2025-08-01",content=self.base,corrections=[change,change])
        once = show(day="2025-08-01",content=self.base,corrections=[change])
        self.assertEqual(current,once)
        self.assertEqual(len(current["report"]["edits"]),1)

    def test_resource_bounds(self):
        for bad in ("a"*301,"a\n"*21,"a"*6001, "\x00"):
            with self.assertRaises(ValueError):
                correction_chain(bad,[])
        for edit in (dict(line=True,reason="scope",replacement="x"),
                     dict(line=2,reason="scope",replacement="x"),
                     dict(line=1,reason="wrong",replacement="x"), {}, []):
            with self.assertRaises(ValueError):
                correction_chain(self.base,[edit])

    def test_rpc_rejects_identity_and_type_injection(self):
        for data in ({"tenant":"a"},{"session":"key"},{"revoked":[]},{"mode":"all"},
                     {"case":"private"},{"merged":1},{"day":None},{"remove":"unknown"},
                     {"corrections":[]},{"records":[]},{"url":"https://example.com"}):
            with self.assertRaises(ValueError):
                dispatch("/api/replay",data,"test")
        with self.assertRaises(PermissionError):
            dispatch("/api/replay",{},"")


class RetrievalTests(unittest.TestCase):
    def test_jacobi_residual_and_orthogonality(self):
        matrix = [[3.,1.,2.],[1.,7.,.5],[2.,.5,5.]]
        axes = jacobi(matrix)
        self.assertEqual(len(axes),3)
        for i,(lam,v) in enumerate(axes):
            self.assertAlmostEqual(dot(v,v),1)
            for _,u in axes[:i]:
                self.assertAlmostEqual(dot(u,v),0)
            self.assertLess(math.sqrt(sum((dot(v,matrix[j])-lam*v[j])**2 for j in range(3))),1e-9)

    def test_editorial_ranker_uses_latest_admissible_record_only(self):
        for day,key in (("2025-07-09","july"),("2025-08-01","august"),("2025-09-05","september")):
            _, records = replay(tenant="t",day=day)
            self.assertEqual(search(records,"current payrolls","edition")[0][0],key)
            query = "first payrolls employment estimate"
            self.assertEqual(search(records,query,"edition"),search(records,query,"lexical"))
        _, records = replay(tenant="t",day=day,revoked={"september"})
        self.assertEqual(search(records,"latest nonfarm jobs","edition")[0][0],"august")

    def test_rankers_stay_in_scope(self):
        for kind in ("lexical","dense","hybrid","edition"):
            for removed in ("","ces"):
                params = dict(query="June jobs revision",method=kind,remove=removed)
                hits = dispatch("/api/search",params,"t")["hits"]
                allowed = {r["key"] for r in show(remove=removed)["evidence"]}
                self.assertTrue(all(h["key"] in allowed for h in hits))
            self.assertEqual(search({},"payrolls",kind),[])
        with self.assertRaises(ValueError):
            search({},"a"*181)

    @patch("verify_archive.HTTPSConnection")
    def test_connector_rejects_redirect_size_and_url_input(self, connection):
        with self.assertRaises(ValueError):
            probe("https://example.com")
        connection.assert_not_called()
        response = connection.return_value.getresponse.return_value
        response.status = 302
        with self.assertRaises(ValueError):
            probe("july")
        response.read.assert_not_called()
        response.status = 200
        response.getheader.side_effect = lambda name,default: "text/html" if name=="Content-Type" else default
        response.read.return_value = b"a"*(LIMIT+1)
        with self.assertRaises(ValueError):
            probe("july")
        row = by_id("july")
        response.read.return_value = (row.locator+" "+row.passage+"\n<script>no</script>").encode()
        result = probe("july")
        self.assertTrue(result["edition_and_passage_found"])
        self.assertFalse(result["changed_ledger"])
        self.assertNotIn("script",json.dumps(result))
