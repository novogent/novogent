"""The list of websites a Bot's browser is signed in to, and signing it out of one."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from test_computer import hermes, load

sign_ins = load("sign_ins")


def cookie(domain, value="1", name="session"):
    return {"name": name, "value": value, "domain": domain, "path": "/"}


class Browser:
    """The Bot's one browser, with the jar it keeps between two starts."""

    def __init__(self, *cookies, on=True, starts=True, keeps=True, stuck=False):
        self.jar, self.on, self.starts, self.kept, self.stuck = list(cookies), on, starts, keeps, stuck
        self.cleared = []

    def keeps(self):
        return self.kept

    def running(self):
        return "ws://browser" if self.on else None

    def start(self):
        if not self.starts:
            raise RuntimeError("no Chromium")
        self.on = True
        return self.running()

    def connect(self, _url):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return None

    def call(self, method, params=None, session=None):
        if method == "Storage.getCookies":
            return {"cookies": list(self.jar)}
        if method == "Network.deleteCookies" and not self.stuck:
            self.jar = [each for each in self.jar if (each["name"], each["domain"]) != (params["name"], params["domain"])]
        if method == "Storage.clearDataForOrigin":
            self.cleared.append(params["origin"])
        return {"targetId": "t", "sessionId": "s"}


class SignInsTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)

    def sites(self):
        return [each["site"] for each in sign_ins.read(self.home)]

    def test_signing_out_clears_the_site_and_what_shares_its_domain_and_leaves_another_site(self):
        browser = Browser(cookie(".shop.example"), cookie("docs.shop.example"), cookie("bank.example"))
        for site in ("https://mail.shop.example/inbox", "bank.example"):
            sign_ins.add(self.home, site, "login")
        listed = sign_ins.overview(self.home, browser, browser.connect)["sites"]
        self.assertEqual([each["site"] for each in listed], ["bank.example", "mail.shop.example"])
        self.assertEqual(listed[1]["also"], ["shop.example", "docs.shop.example"])

        ended = sign_ins.sign_out(self.home, "mail.shop.example", browser, browser.connect)
        self.assertEqual(ended, {"state": "out", "also": ["shop.example", "docs.shop.example"]})
        self.assertEqual([each["domain"] for each in browser.jar], ["bank.example"])
        self.assertIn("https://mail.shop.example", browser.cleared)
        self.assertEqual(self.sites(), ["bank.example"])

    def test_a_browser_that_is_off_is_signed_out_before_the_bot_sees_a_page_again(self):
        browser = Browser(cookie("shop.example"), on=False)
        sign_ins.add(self.home, "shop.example", "person")
        self.assertEqual(sign_ins.sign_out(self.home, "shop.example", browser, browser.connect)["state"], "waiting")
        self.assertTrue(sign_ins.overview(self.home, browser, browser.connect)["sites"][0]["waiting"])
        self.assertIsNone(sign_ins.gate("terminal", self.home, browser, browser.connect))
        self.assertEqual(len(browser.jar), 1)
        self.assertIsNone(sign_ins.gate("browser_exec", self.home, browser, browser.connect))
        self.assertEqual((browser.jar, self.sites()), ([], []))

    def test_a_sign_out_that_does_not_work_keeps_waiting_and_the_browser_stays_closed(self):
        browser = Browser(cookie("shop.example"), stuck=True)
        sign_ins.add(self.home, "shop.example", "login")
        self.assertEqual(sign_ins.sign_out(self.home, "shop.example", browser, browser.connect)["state"], "waiting")
        verdict = sign_ins.gate("browser_exec", self.home, browser, browser.connect)
        self.assertEqual(verdict["action"], "block")
        self.assertIn("shop.example", verdict["message"])
        self.assertEqual(self.sites(), ["shop.example"])

    def test_a_browser_that_keeps_nothing_shows_no_list(self):
        browser = Browser(keeps=False)
        self.assertFalse(sign_ins.note_from_person(self.home, "shop.example", browser))
        self.assertEqual(sign_ins.overview(self.home, browser, browser.connect), {"kept": False, "sites": []})

    def test_a_filled_login_is_noted_and_a_card_or_a_refused_fill_is_not(self):
        constants = mock.Mock(get_hermes_home=lambda: self.home)
        login = {"success": True, "kind": "login", "origin": "https://shop.example"}
        with (
            mock.patch.dict("sys.modules", {"hermes_constants": constants}),
            mock.patch.object(sign_ins.HermesBrowser, "session_keeps", return_value=True),
        ):
            for result in ({**login, "kind": "payment"}, {**login, "success": False}):
                sign_ins.note("browser_vault", {"action": "fill"}, json.dumps(result))
            self.assertEqual(self.sites(), [])
            sign_ins.note("browser_vault", {"action": "fill"}, json.dumps(login))
        self.assertEqual(self.sites(), ["shop.example"])

    def test_the_installed_hermes_has_what_this_reads(self):
        for name, attributes in (
            ("bots.desktop.placement", ["resolve"]),
            ("bots.desktop.runtime", ["published_env"]),
            ("browser.desktop_profile", ["profile_dir"]),
            ("browser.launcher", ["running_instance", "launch_chromium"]),
            ("browser.session", ["session_for_task", "_launch_target", "ensure_screen_for_headed_chromium"]),
            ("browser.session_cloud", ["get_browser_engine", "get_cloud_provider", "user_data_dir"]),
            ("browser.session_cdp", ["get_cdp_override_raw"]),
            ("agent.proxy_bypass", ["loopback_connect_kwargs"]),
            ("websockets.sync.client", ["connect"]),
        ):
            module = hermes(name)
            for attribute in attributes:
                self.assertTrue(callable(getattr(module, attribute, None)), f"{name}.{attribute}")


if __name__ == "__main__":
    unittest.main()
