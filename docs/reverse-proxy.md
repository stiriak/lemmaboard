# Running Lemmaboard behind a reverse proxy (HTTPS)

Lemmaboard itself speaks plain HTTP. For access from outside your home network, put a reverse proxy in front of it
that handles HTTPS certificates. This page uses [Caddy](https://caddyserver.com), which gets certificates from
Let's Encrypt automatically; Traefik, nginx and others work the same way.

```text
browser ──HTTPS──▶ reverse proxy (Caddy) ──HTTP──▶ lemmaboard-app:8100
```

## Settings in `.env`

| Setting | Value | Why |
| --- | --- | --- |
| `PUBLIC_BASE_URL` | `https://notes.example.org` | The exact address people use. Login cookies get the `Secure` flag, the browser is told to use HTTPS only, and requests from any other address are refused. |
| `TRUST_PROXY` | `true` | Lemmaboard then reads the visitor's real IP address from the proxy's `X-Forwarded-For` header (used for the limit of 10 login attempts per minute per IP). |
| `LEMMABOARD_BIND` | `127.0.0.1` (default) | Only the proxy on the same computer can reach Lemmaboard. |

**Only set `TRUST_PROXY=true` when Lemmaboard can be reached through the proxy only.** Otherwise anybody could send
a made-up `X-Forwarded-For` header and get around the login attempt limit. With `LEMMABOARD_BIND=127.0.0.1`, this
is the case.

After changing `.env`: `docker compose up -d`.

## Caddy on the same computer

`/etc/caddy/Caddyfile`:

```caddyfile
notes.example.org {
	reverse_proxy 127.0.0.1:8100
}
```

That is all. Caddy gets a certificate, redirects HTTP to HTTPS and sends the `X-Forwarded-For` and
`X-Forwarded-Proto` headers by itself. Reload with `sudo systemctl reload caddy`.

## Caddy in Docker

If Caddy runs as a container, `127.0.0.1` means the Caddy container itself, not your computer. Put Caddy and
Lemmaboard in one Docker network instead and use the service name. For example, in Caddy's own compose file:

```yaml
services:
  caddy:
    # ... your existing Caddy settings ...
    networks: [default, lemmaboard]

networks:
  lemmaboard:
    external: true
    name: lemmaboard_default # Lemmaboard's network; `teacher-net` in the combined setup
```

```caddyfile
notes.example.org {
	reverse_proxy lemmaboard-app:8100
}
```

Lemmaboard's port does not need to be published at all then; keeping `LEMMABOARD_BIND=127.0.0.1` is fine.

## Checking it

- Open `https://notes.example.org` and log in.
- "This request came from …, but Lemmaboard is set up for …": `PUBLIC_BASE_URL` does not match the address in the
  browser (check `https://`, `www.` and the port).
- Logged in, but logged out again after every reload: the browser received the session cookie over plain HTTP
  while `PUBLIC_BASE_URL` starts with `https://`. Open Lemmaboard through the proxy's HTTPS address.
