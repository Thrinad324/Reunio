import unittest
import narrate as n


class Timing(unittest.TestCase):
    def test_markers_are_not_spoken(self):
        self.assertEqual(n.parse_beat("The [key]right key [lift] lifts."), ("The right key lifts.", {"key": 4, "lift": 14}))

    def test_duplicate_cue_is_refused(self):
        with self.assertRaises(SystemExit):
            n.parse_beat("[a]one [a]two")

    def test_edge_style_words_without_punctuation(self):
        text = "Don't stop, now."
        ev = n.locate(text, [("Don't", 0, .2), ("stop", .3, .5), ("now", .6, .9)])
        self.assertEqual([(w["text"], w["start"]) for w in n.words_from_offsets(text, ev)], [("Don't", 0), ("stop,", .3), ("now.", .6)])

    def test_repeated_word_matches_in_order(self):
        ev = n.locate("pin by pin", [("pin", 0, 1), ("by", 1, 2), ("pin", 2, 3)])
        self.assertEqual([e[0] for e in ev], [0, 4, 7])

    def test_elevenlabs_characters_become_words(self):
        text = "Hi, పిన్ 3D"
        a = {"characters": list(text), "character_start_times_seconds": [i / 10 for i in range(len(text))],
             "character_end_times_seconds": [(i + 1) / 10 for i in range(len(text))]}
        words = n.words_from_offsets(text, n.elevenlabs_events(a))
        self.assertEqual([w["text"] for w in words], ["Hi,", "పిన్", "3D"])
        self.assertAlmostEqual(words[1]["start"], .4)

    def test_words_run_together_share_the_time_and_are_marked(self):
        words = n.words_from_offsets("in the lock", [(0, 0, 1), (7, 1, 2)])
        self.assertEqual([(w["start"], w.get("estimated")) for w in words], [(0, True), (.4, True), (1, None)])

    def test_no_timing_at_all_is_an_error(self):
        with self.assertRaises(SystemExit):
            n.words_from_offsets("one two", [])


if __name__ == "__main__":
    unittest.main()
