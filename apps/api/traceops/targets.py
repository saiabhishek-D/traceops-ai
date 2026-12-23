import asyncio
import ipaddress
import socket
from dataclasses import dataclass
from urllib.parse import urlsplit

import httpx

from .config import DEMO_ENDPOINT, Settings


class BlockedTarget(ValueError):
    pass


def public_target(raw: str, config: Settings) -> httpx.URL:
    if raw == DEMO_ENDPOINT and config.demo_probe_url:
        return httpx.URL(config.demo_probe_url)
    if any(ord(char) <= 32 or ord(char) == 127 for char in raw) or "#" in raw or "\\" in raw:
        raise BlockedTarget("The endpoint URL contains an unsupported character")
    try:
        parsed = urlsplit(raw)
        url = httpx.URL(raw)
        hostname = url.raw_host.decode("ascii")
        if parsed.scheme != "https" or parsed.username is not None or parsed.password is not None or parsed.port not in {None, 443}:
            raise BlockedTarget("Use HTTPS on port 443 without URL credentials")
        if not hostname or hostname.endswith(".") or hostname not in config.allowed_hosts:
            raise BlockedTarget("This hostname is not approved for monitoring")
        try:
            ipaddress.ip_address(hostname)
        except ValueError:
            return url
    except (ValueError, UnicodeError, httpx.InvalidURL) as exc:
        if isinstance(exc, BlockedTarget):
            raise
        raise BlockedTarget("Enter a valid HTTPS endpoint") from exc
    raise BlockedTarget("Use an approved DNS hostname")


@dataclass(frozen=True)
class Destination:
    url: httpx.URL
    hostname: str | None


async def resolve_target(raw: str, config: Settings) -> Destination:
    url = public_target(raw, config)
    if raw == DEMO_ENDPOINT:
        # This fixed endpoint is supplied by trusted deployment configuration.
        return Destination(url, None)
    host = url.raw_host.decode("ascii")
    pairs = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    addresses = tuple(dict.fromkeys(ipaddress.ip_address(item[4][0]) for item in pairs))
    if not addresses or any(
        not ip.is_global or ip.is_multicast or ip.is_reserved or getattr(ip, "ipv4_mapped", None) is not None
        or getattr(ip, "scope_id", None) is not None or (
            isinstance(ip, ipaddress.IPv6Address) and any(
                ip in network for network in (ipaddress.ip_network("64:ff9b::/96"), ipaddress.ip_network("64:ff9b:1::/48"), ipaddress.ip_network("2002::/16"), ipaddress.ip_network("2001::/32"))
            )
        )
        for ip in addresses
    ):
        raise BlockedTarget("The approved hostname resolved outside public address space")
    return Destination(url.copy_with(host=str(addresses[0])), host)
