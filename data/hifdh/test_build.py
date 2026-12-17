"""Run after fetching the chapter once. No external requests in these tests."""
import json
from pathlib import Path
import unittest
from tempfile import TemporaryDirectory

import build
import corpus
from audit import check_positions, compare


class Pipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cache = Path.home()/".cache/mquran-hifdh"
        cls.rows = json.loads((cache/"hk-33.json").read_text())["result"]
        cls.words, cls.spans = build.qsu((cache/"qsu.zip").read_bytes(), 33)
        cls.folder = build.HERE/"33"
        cls.version = json.loads((cls.folder/"sources.json").read_text())["version"]

    def setUp(self):
        self.pins, self.idx, self.entries = build.compare(33, self.version, self.rows, self.words)

    def compile(self):
        return build.compile_chapter(self.folder, self.pins, self.idx, self.spans, self.entries)

    def test_coverage(self):
        data = self.compile()
        self.assertEqual(len(self.entries), 73)
        self.assertEqual(sum(len(a["links"]) for a in self.entries.values()), 1287)
        self.assertEqual(sum(len(a["chunks"]) for a in self.entries.values()), 304)
        self.assertEqual(sum(len(p["joins"]) for p in self.pins["ayahs"].values()), 16)
        self.assertEqual(sum(bool(a["prefix"]) for a in self.entries.values()), 4)
        self.assertEqual(len(data["meaningUnits"]), 117)
        self.assertEqual([c["end"] for c in self.entries["33:40"]["chunks"]], [7,10,12,17])
        for entry, source in zip(self.entries.values(), self.rows):
            words, translation = [], []
            for chunk in entry["chunks"]:
                words.extend(entry["words"][chunk["start"]-1:chunk["end"]])
                translation.extend(entry["translation"].split()[chunk["enStart"]-1:chunk["enEnd"]])
            self.assertEqual(entry["prefix"]+" ".join(words), source["arabic_text"].replace("\xa0"," "))
            self.assertEqual(" ".join(translation), source["translation"])
            self.assertEqual(len(entry["links"]), len(words))

    def test_context(self):
        self.compile()
        meaning = self.entries["33:56"]["links"][3]
        self.assertIn(2, meaning["tokens"])
        self.assertIn(24, meaning["tokens"])
        self.assertEqual(meaning["expression"], [1,27])
        self.assertEqual(self.entries["33:13"]["links"][17]["expression"], [44,50])
        self.assertTrue(self.entries["33:56"]["links"][0]["indirect"])

    def test_fail_on_text_change(self):
        rows = [dict(self.rows[0], arabic_text="changed")]+self.rows[1:]
        with self.assertRaisesRegex(ValueError, "Arabic mismatch"):
            build.compare(33, self.version, rows, self.words)
        self.pins["ayahs"]["33:40"]["english"] = "changed"
        with self.assertRaisesRegex(ValueError, "Source version"):
            self.compile()

    def test_gaps_overlaps_and_unknown_indices(self):
        for line in ["1", "2 / 1", "1 3", "1 / 1", "1-2 / 2", "1 0", "1 1,1", "1 / / 2"]:
            with self.subTest(line=line), self.assertRaises(ValueError):
                build.align("test", {"translation": "one two", "words":["a","b"]}, line)

    def test_reject_separating_exception(self):
        with TemporaryDirectory() as tmp:
            for file in ["sources.json", "review.json", "en.align"]:
                text = (self.folder/file).read_text()
                if file == "en.align":
                    text = text.replace("11,13 12 13 14 15 / 16-18", "11,13 12 13 / 14 15 / 16-18")
                (Path(tmp)/file).write_text(text)
            self.folder = Path(tmp)
            with self.assertRaisesRegex(ValueError, "33:39 protected phrase"):
                self.compile()

    def test_against_ahzab_draft(self):
        from collections import Counter
        data = self.compile()
        source = corpus.prepare(33, Path.home()/".cache/mquran-hifdh",
                                json.loads(build.EDITION.read_text())["ayahs"], {})[0]
        counts = Counter()
        for ref, entry in data["ayahs"].items():
            counts.update(compare(entry,source[ref]["glosses"]))
        self.assertEqual(counts["after","disjoint"],0)
        self.assertGreater(counts["after","exact"],counts["before","exact"])
        self.assertLess(counts["after","wider"],counts["before","wider"])

    def test_shared_and_ambiguous_matches(self):
        # An identical adjacent source cue may cover two Arabic words.
        links = corpus.link_phrase({"words":["مِن","قَبْلُ","س"],"glosses":["before","before","unmatched"],
                                    "translation":"before another word"},0,0,3,3)
        self.assertEqual(links[0],links[1])
        self.assertEqual(links[0]["tokens"],[1])
        self.assertTrue(links[0]["context"])
        self.assertIn("passage",links[2])
        self.assertFalse(corpus.refine(["a","b"],["not","not"],["not"],{}))
        self.assertFalse(corpus.refine(["a"],["word"],["(word)"],{}))

    def test_reordered_and_shared_positions(self):
        rows = [(3, ["8","5-6","5-6","7"])]
        fixed = corpus.anchors_for_phrase(rows,"2:25",3,6,5,8)
        self.assertEqual(fixed,{0:(3,),1:(0,1),2:(0,1),3:(2,)})
        view = {"translation":"a b c d under which rivers flow",
                "words":["a","b","تجري","من","تحتها","الأنهار"],"glosses":[""]*6}
        view["links"] = [{},{}]+corpus.link_phrase(view,2,4,6,8,fixed=fixed)
        self.assertEqual(view["links"][3],view["links"][4])
        self.assertTrue(view["links"][3]["context"])
        view["chunks"] = [dict(start=3,end=6,enStart=5,enEnd=8)]
        self.assertEqual(check_positions("test",view,rows),4)
        view["links"][2]["tokens"] = [7]
        with self.assertRaisesRegex(ValueError,"alignment drift"):
            check_positions("test",view,rows)

    def test_glosses_follow_the_source_positions(self):
        entry = dict(words=["من","قبل","س","س","ص"],glosses=["before","before","x","x","y"],
                     chunks=[dict(start=1,end=5)],links=[dict(passage=[1,5]) for _ in range(4)]+[{}])
        corpus.add_word_glosses("test",entry)
        links = entry["links"]
        self.assertEqual(links[0]["quranCom"], {"text":"before","range":[1,2]})
        self.assertEqual(links[0],links[1])
        self.assertEqual(links[2]["quranCom"], {"text":"x"})
        self.assertNotIn("quranCom",links[4])
        entry["chunks"] = [dict(start=1,end=1),dict(start=2,end=5)]
        with self.assertRaisesRegex(ValueError,"split word gloss"):
            corpus.add_word_glosses("test",entry)

    def test_reject_expression_collisions(self):
        for rows in [[(3,["5","6"])], [(2,["3"])], [(2,["7"])],
                     [(2,["5"]),(2,["6"])], [(2,["5"]),(3,["5"])]]:
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                corpus.anchors_for_phrase(rows,"test",2,3,4,6)
        with self.assertRaisesRegex(ValueError,"overlaps"):
            corpus.link_phrase({"translation":"first second","words":["a","b"],
                                "glosses":["first","second"]},0,0,2,2,fixed={1:(0,)})

    def test_memory_requires_exact_cues_and_source(self):
        from collections import defaultdict
        memory = defaultdict(set)
        memory[(("a","b"),("first","second"))].add((("one","two"),((0,),(1,))))
        for en,gl,expected in [
            (["one","two"],["first","second"],{0:(0,),1:(1,)}),
            (["one","two"],["first","other"],{}),
            (["one","three"],["first","second"],{}),
            (["one","two","one","two"],["first","second"],{}),
        ]:
            matches = {}
            corpus.apply_examples(memory,["a","b"],gl,en,matches,set())
            self.assertEqual(matches,expected)

    def test_missing_semantic_boundary(self):
        self.spans = []
        with self.assertRaisesRegex(ValueError, "No full QSU path"):
            self.compile()


if __name__ == "__main__":
    unittest.main()
