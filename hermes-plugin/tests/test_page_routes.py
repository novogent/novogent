"""Whether a page says something, as a chat that waits for it asks."""

import unittest
from unittest import mock

from registrations import module

pages = module("dashboard.page_routes")

PAGE = "<html><script>var state = 'Sold out'</script><p>Back in\n <b>st</b>ock &amp; ready</p></html>"


class PageTest(unittest.TestCase):
    def test_the_words_a_reader_sees_are_found_and_a_script_is_not_read(self):
        self.assertTrue(pages.says(PAGE, "back in stock & ready"))
        self.assertFalse(pages.says(PAGE, "sold out"))

    def test_a_page_that_is_down_says_neither_yes_nor_no(self):
        asked = pages.Asked(url="https://example.test/", text="Sold out")
        with mock.patch("cron.monitor._fetch_monitor_url", return_value=(False, "refused")):
            self.assertIsNone(pages._has(asked))


if __name__ == "__main__":
    unittest.main()
