#!/usr/bin/env python3
"""Loopback release checks: no customer login, SMS, orders or payment actions.

The existing admin helper authenticates the token and reads the console APIs;
normal authentication session/audit/counter housekeeping may be recorded.
Run through deploy/run-with-env.py so secrets remain in the environment.
"""
import argparse
import html
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

BASE = "http://127.0.0.1:3000"
EXPECTED_ORIGIN = "https://azdast.ir"
EXPECTED_COMMIT = "1df8c994a1d2fba6ccd7da08614d6ce4023e3fa9"


class LoopbackRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if target.scheme != "http" or target.hostname != "127.0.0.1" or target.port != 3000:
            raise RuntimeError("Unexpected redirect outside the loopback application")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(client, path):
    request = urllib.request.Request(BASE + path, headers={"User-Agent": "IriceReleaseSmoke/1.0"})
    with client.open(request, timeout=15) as response:
        if response.status != 200:
            raise RuntimeError("Unexpected HTTP response")
        content = response.read(8 * 1024 * 1024 + 1)
        if len(content) > 8 * 1024 * 1024:
            raise RuntimeError("Unexpectedly large response")
        return response.headers.get_content_type(), content


def page(client, path, required, *, storefront=True):
    mime, content = fetch(client, path)
    if mime != "text/html":
        raise RuntimeError("Expected an HTML page")
    text = content.decode("utf-8")
    visible = html.unescape(re.sub(r"<[^>]*>", " ", text))
    if not all(value in visible for value in required):
        raise RuntimeError("Expected release content is missing")
    # Catalog/review text can legitimately mention an older name. Verify the
    # release's own copy without rejecting customer-managed content.
    if storefront and "از دست بخرید" not in visible:
        raise RuntimeError("Unexpected storefront branding")
    return text


def run(app, helper):
    if os.environ.get("SITE_URL", "").rstrip("/") != EXPECTED_ORIGIN:
        raise RuntimeError("The existing service origin must be https://azdast.ir")
    head = subprocess.check_output(
        ["git", "-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", f"safe.directory={app}", "-C", str(app), "rev-parse", "HEAD"],
        text=True, stderr=subprocess.DEVNULL,
    ).strip()
    if head != EXPECTED_COMMIT:
        raise RuntimeError("Unexpected deployed commit")
    # Bypass ambient outbound proxies only for the fixed loopback target.
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}), LoopbackRedirects())
    for attempt in range(30):
        try:
            page(client, "/", ["برنج ایرانی، با شناسنامه", "راهنما", "پشتیبانی"])
            break
        except (OSError, urllib.error.URLError, RuntimeError):
            if attempt == 29:
                raise RuntimeError("Application did not become ready")
            time.sleep(1)

    page(client, "/guides", ["از انتخاب برنج تا پیگیری سفارش", "چطور برنج مناسب انتخاب کنیم؟"])
    page(client, "/guides/login-and-account", ["ورود با موبایل و استفاده از حساب", "پروفایل من"])
    page(client, "/support", ["پشتیبانی و ارتباط با ما", "پرسش‌های متداول"])
    page(client, "/admin/console", [], storefront=False)
    mime, image = fetch(client, "/images/rice-pattern.webp")
    if mime != "image/webp" or image[:4] != b"RIFF" or image[8:12] != b"WEBP":
        raise RuntimeError("Background image is not a valid WebP response")
    _, sitemap = fetch(client, "/sitemap.xml")
    root = ET.fromstring(sitemap)
    urls = {node.text for node in root.findall("{http://www.sitemaps.org/schemas/sitemap/0.9}url/{http://www.sitemaps.org/schemas/sitemap/0.9}loc")}
    if not {EXPECTED_ORIGIN + "/guides", EXPECTED_ORIGIN + "/support", EXPECTED_ORIGIN + "/guides/login-and-account"}.issubset(urls):
        raise RuntimeError("Expected public routes are missing from the sitemap")

    if not helper.is_file() or helper.is_symlink() or helper.stat().st_uid != 0 or helper.stat().st_mode & 0o022:
        raise RuntimeError("Expected admin helper is missing")
    env = dict(os.environ)
    env.update({"ADMIN_SMOKE_BASE_URL": BASE, "NO_PROXY": "127.0.0.1,localhost", "no_proxy": "127.0.0.1,localhost"})
    result = subprocess.run([sys.executable, str(helper)], env=env, capture_output=True, timeout=180, check=False)
    if result.returncode:
        raise RuntimeError("Admin authentication/read checks failed")
    print("PASS: public pages, guides/profile copy, support, sitemap, background image and admin authentication/read APIs.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app-dir", type=Path, default=Path("/opt/irice/app"))
    parser.add_argument("--admin-helper", type=Path, required=True, help="Root-owned snapshot of the verified release admin helper")
    args = parser.parse_args()
    try:
        run(args.app_dir, args.admin_helper)
    except Exception:
        sys.exit("Release smoke checks failed. Review root-only diagnostics; do not share tokens, cookies or raw service logs.")


if __name__ == "__main__":
    main()
