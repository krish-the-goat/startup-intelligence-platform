from __future__ import annotations

import ipaddress
import logging
import socket
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

DEFAULT_PATHS = ["/", "/about", "/products", "/team", "/careers", "/blog"]
USER_AGENT = "StartupResearchBot/1.0 (+https://github.com/startup-research)"


def is_safe_url(url: str) -> bool:
    """Validate that a URL does not resolve to a private/internal IP."""
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False
        host = parsed.hostname
        if not host:
            return False
        ip = socket.gethostbyname(host)
        ip_obj = ipaddress.ip_address(ip)
        return not (ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_reserved)
    except Exception:
        return False


def _extract_text(html: str) -> str:
    """Extract clean text from HTML."""
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "iframe"]):
        tag.decompose()
    text = soup.get_text(separator="\n", strip=True)
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    return "\n".join(lines)


async def _fetch_with_httpx(url: str) -> str | None:
    """Attempt to fetch a page with httpx."""
    if not is_safe_url(url):
        logger.warning("SSRF Blocked: Unsafe URL %s", url)
        return None
    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15.0, headers={"User-Agent": USER_AGENT}) as client:
            resp = await client.get(url)
            if not is_safe_url(str(resp.url)):  # Check after redirect
                return None
            if resp.status_code == 200 and "text/html" in resp.headers.get("content-type", ""):
                return resp.text
    except Exception as exc:
        logger.debug("httpx fetch failed for %s: %s", url, exc)
    return None


async def _fetch_with_playwright(url: str) -> str | None:
    """Fallback to Playwright for JS-rendered pages."""
    if not is_safe_url(url):
        logger.warning("SSRF Blocked: Unsafe URL %s", url)
        return None
    try:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page(user_agent=USER_AGENT)

            def route_interceptor(route):
                if route.request.resource_type in ["image", "stylesheet", "media", "font", "script"] or not is_safe_url(
                    route.request.url
                ):
                    route.abort()
                else:
                    route.continue_()

            await page.route("**/*", route_interceptor)

            await page.goto(url, wait_until="domcontentloaded", timeout=20000)
            await page.wait_for_timeout(2000)
            content = await page.content()
            await browser.close()
            return content
    except Exception as exc:
        logger.debug("Playwright fetch failed for %s: %s", url, exc)
    return None


async def fetch(company_name: str, domain: str | None) -> list[dict]:
    """Scrape company website pages, falling back to Playwright for JS-heavy sites."""
    if not domain:
        return []

    base_url = domain if domain.startswith("http") else f"https://{domain}"
    results: list[dict] = []

    for path in DEFAULT_PATHS:
        url = f"{base_url.rstrip('/')}{path}"
        html = await _fetch_with_httpx(url)
        if not html:
            html = await _fetch_with_playwright(url)
        if not html:
            continue

        text = _extract_text(html)
        if len(text) < 50:
            continue

        results.append(
            {
                "title": f"{company_name} - {path.strip('/') or 'home'}",
                "url": url,
                "content": text,
                "source": "website",
            }
        )

    return results
